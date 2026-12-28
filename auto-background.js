"use strict";

const WVAutoBackground = (() => {
    const alarmName = 'wv-auto-send';
    const leaseTime = 5 * 60000;
    const origin = 'https://szkopul.edu.pl';

    function enroll(record) {
        if (record.autoSend) return false;
        record.autoSend = {nextAt: Date.now(), entries: null};
        return true;
    }

    const jobs = state => Object.values(state.records).filter(record =>
        record.status === 'finished' && record.autoSend && !record.autoSend.doneAt);
    const workerURL = (record, token) => `${WV.tasksURL(record)}#wv-autosend=${token}`;

    async function schedule(state) {
        const pending = jobs(state);
        const leases = pending.filter(record => record.autoSend.lease);
        const next = leases.length
            ? Math.min(...leases.map(record => record.autoSend.lease.until))
            : state.activeId ? Infinity : Math.min(...pending.map(record =>
                Math.max(WV.endTime(record) + 7000, record.autoSend.nextAt)));
        if (!Number.isFinite(next)) {
            await chrome.alarms.clear(alarmName);
            return;
        }
        const when = Math.max(Date.now() + 1000, next);
        const current = await chrome.alarms.get(alarmName);
        if (!current || Math.abs(current.scheduledTime - when) > 2000) {
            await chrome.alarms.create(alarmName, {when});
        }
    }

    function sealInterrupted(job) {
        for (const entry of job.entries || []) {
            if (entry.status !== 'sending') continue;
            entry.status = 'unknown';
            entry.note = 'Wysyłka została przerwana. Sprawdź historię na Szkopule.';
        }
    }

    function doneIfSettled(job) {
        if (job.entries && !job.entries.some(entry => ['queued', 'sending'].includes(entry.status))) {
            job.doneAt = Date.now();
            delete job.note;
        }
    }

    async function closeWorker(record, lease) {
        try {
            const tab = await chrome.tabs.get(lease.tabId);
            if (tab.active || !tab.url) return;
            const page = new URL(tab.url);
            const back = page.searchParams.get('next');
            const login = page.origin === origin && page.pathname === '/login/' && back &&
                new URL(back, origin).href.split('#')[0] === WV.tasksURL(record);
            if (tab.url === workerURL(record, lease.token) || login) await chrome.tabs.remove(tab.id);
        } catch { /* The tab can already be closed. */ }
    }

    async function tick(state, save) {
        const now = Date.now();
        for (const record of jobs(state)) {
            const job = record.autoSend;
            if (!job.lease || job.lease.until > now) continue;
            sealInterrupted(job);
            const lease = job.lease;
            delete job.lease;
            job.nextAt = now + 15000;
            doneIfSettled(job);
            await save(state);
            await closeWorker(record, lease);
        }
        const pending = jobs(state);
        if (!state.activeId && !pending.some(record => record.autoSend.lease)) {
            const record = pending.filter(r => r.autoSend.nextAt <= now && WV.endTime(r) + 7000 <= now)
                .sort((a,b) => WV.endTime(a) - WV.endTime(b))[0];
            if (record) {
                const job = record.autoSend;
                const token = crypto.randomUUID();
                let tab;
                try {
                    tab = await chrome.tabs.create({url:'about:blank', active:false});
                    job.lease = {tabId:tab.id, token, until:now + leaseTime};
                    await save(state);
                    await chrome.tabs.update(tab.id,{url:workerURL(record,token)});
                } catch {
                    delete job.lease;
                    job.note = 'Czekam na możliwość otwarcia karty Szkopuła.';
                    job.nextAt = now + 60000;
                    await save(state);
                    if (tab) {
                        try {
                            const opened = await chrome.tabs.get(tab.id);
                            if (!opened.active && opened.url==='about:blank') await chrome.tabs.remove(tab.id);
                        } catch { /* The tab can already be closed. */ }
                    }
                }
            }
        }
        await schedule(state);
    }

    function claimedRecord(state, message, sender) {
        const record = jobs(state).find(item => item.autoSend.lease?.token === message.token);
        if (!record || !Number.isInteger(sender?.tab?.id) || record.autoSend.lease.tabId !== sender.tab.id || sender.frameId !== 0) {
            throw Error('Ta karta nie obsługuje automatycznej wysyłki.');
        }
        const address = new URL(sender.url);
        if (address.origin !== origin || address.pathname !== new URL(WV.tasksURL(record)).pathname) {
            throw Error('Nieprawidłowa strona wysyłki.');
        }
        return record;
    }

    async function handle(state, message, sender, save) {
        const record = claimedRecord(state,message,sender);
        const job = record.autoSend;
        const lease = job.lease;
        lease.until = Date.now() + leaseTime;
        const entry = job.entries?.find(item => item.code === message.code);
        switch (message.type) {
            case 'AUTO_LOAD':
            case 'AUTO_TOUCH':
                break;
            case 'AUTO_PLAN': {
                if (state.activeId || message.owner !== record.owner) throw Error('Runda lub zalogowane konto się zmieniły.');
                if (!job.entries) {
                    if (!Array.isArray(message.submissions) || message.submissions.length > 200000) throw Error('Nieprawidłowa historia zgłoszeń.');
                    record.result = WV.score(record,message.submissions,Date.now());
                    if (record.result.final) {
                        job.entries = record.result.tasks.map(task => ({
                            code:task.code, pi:task.pi, bestId:task.bestId,
                            status:task.bestId?'queued':'skipped',
                        }));
                    }
                }
                break;
            }
            case 'AUTO_CLAIM':
                if (state.activeId || message.owner !== record.owner || entry?.status !== 'queued') throw Error('Wysyłka tego zadania jest niedostępna.');
                entry.status = 'sending';
                break;
            case 'AUTO_MARK':
                if (!entry || !['sent','failed','unknown'].includes(message.status) || (entry.status !== 'sending' && !(entry.status === 'queued' && message.status === 'failed'))) {
                    throw Error('Nieprawidłowy stan wysyłki.');
                }
                entry.status = message.status;
                entry.note = String(message.note || '').slice(0,240);
                break;
            case 'AUTO_RELEASE':
                sealInterrupted(job);
                doneIfSettled(job);
                if (!job.doneAt) {
                    job.nextAt = Date.now() + (message.wait === 'account' ? 5 * 60000 : 60000);
                    job.note = String(message.note || '').slice(0,240);
                }
                delete job.lease;
                await save(state);
                await schedule(state);
                // Send the reply first, then close the owned background tab.
                setTimeout(() => closeWorker(record,lease),1000);
                return record;
            default:
                throw Error('Nieznane polecenie wysyłki.');
        }
        await save(state);
        await schedule(state);
        return record;
    }

    return {alarmName,enroll,schedule,tick,handle};
})();
