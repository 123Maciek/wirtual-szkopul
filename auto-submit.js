"use strict";

(() => {
    const token = location.hash.match(/^#wv-autosend=([a-f0-9-]{36})$/)?.[1];
    if (!token || !/^\/c\/[a-z0-9_-]+\/p\/$/.test(location.pathname)) return;

    const timeout = () => AbortSignal.timeout(20000);
    const failed = note => ({status:'failed',note});
    const unknown = note => ({status:'unknown',note});
    class Pause extends Error {
        constructor(message, wait) {super(message);this.wait=wait;}
    }

    async function send(type, fields = {}) {
        const reply = await chrome.runtime.sendMessage({type,token,...fields});
        if (!reply?.ok) throw Error(reply?.error || 'Kontakt z rozszerzeniem został przerwany.');
        return reply.value;
    }

    async function confirmOwner(root, record) {
        let owner;
        try {owner = await WV.owner(root);} catch { /* Treat a signed-out page like another account. */ }
        if (owner !== record.owner) throw new Pause('Zaloguj się na konto użyte do rozpoczęcia wirtuala.', 'account');
        return owner;
    }

    function sourceName(disposition) {
        const extended = disposition.match(/(?:^|;)\s*filename\*=UTF-8'[^']*'([^;]+)/i)?.[1];
        const plain = disposition.match(/(?:^|;)\s*filename=(?:"([^"]+)"|([^;]+))/i);
        const filename = extended ? decodeURIComponent(extended.trim()) : (plain?.[1] || plain?.[2])?.trim();
        if (!filename || /[/\\\x00-\x1f]/.test(filename) || !/\.[a-z0-9_+-]{1,14}$/i.test(filename)) {
            throw Error('Szkopuł nie podał nazwy pliku źródłowego z rozszerzeniem języka.');
        }
        return filename;
    }

    async function source(record, id) {
        if (!/^\d+$/.test(id)) throw Error('Nie rozpoznano numeru zgłoszenia.');
        const response = await fetch(`/c/${record.contest}/s/${id}/download/`, {
            credentials:'same-origin', redirect:'error', cache:'no-store', signal:timeout(),
        });
        if (response.status >= 500) throw new Pause('Szkopuł nie udostępnia teraz kodu. Spróbuję później.');
        if (!response.ok) throw Error('Szkopuł nie udostępnił kodu tego zgłoszenia.');
        const name = sourceName(response.headers.get('content-disposition') || '');
        const blob = await response.blob();
        if (!blob.size) throw Error('Szkopuł zwrócił pusty plik źródłowy.');
        return {name,blob};
    }

    async function submissionForm(root, record, task, file) {
        await confirmOwner(root,record);
        const path = `/c/${record.contest}/submit/${task.pi}/`;
        const picker = root.querySelector('select[name="problem_instance_id"]');
        const form = picker?.closest('form[method="post"]');
        const option = Array.from(picker?.options || []).find(item => item.value === task.pi);
        const endpoint = new URL(form?.getAttribute('action') || path, new URL(path,location.origin));
        if (!form || !option || option.disabled || option.parentElement.disabled || !form.querySelector('input[type="file"][name="file"]')) {
            throw Error('Formularz Szkopuła nie pozwala wysłać pliku do tego zadania.');
        }
        if (endpoint.origin !== location.origin || ![path,`/c/${record.contest}/submit/`].includes(endpoint.pathname)) {
            throw Error('Nie rozpoznano adresu formularza Szkopuła.');
        }
        const kind = form.querySelector('select[name="kind"]');
        if (kind && !Array.from(kind.options).some(item=>item.value==='NORMAL'&&!item.disabled)) {
            throw Error('Szkopuł nie przyjmuje zwykłych zgłoszeń do tego zadania.');
        }

        const fields = new FormData(form);
        if (!fields.get('csrfmiddlewaretoken')) throw Error('Brakuje tokenu formularza Szkopuła.');
        fields.set('problem_instance_id',task.pi);
        fields.set('file',file.blob,file.name);
        fields.delete('code');
        fields.delete('user');
        fields.delete('user_id');
        if (kind) fields.set('kind','NORMAL');
        for (const field of form.querySelectorAll('[data-submit][name]')) {
            const target = field.getAttribute('data-submit');
            if (/^\d+$/.test(target) && target !== task.pi) fields.delete(field.name);
        }
        return {endpoint,fields};
    }

    async function recent(record, task) {
        const page = await WV.fetchPage(`/c/${record.contest}/submissions/?page=1`);
        await confirmOwner(page,record);
        if (!page.querySelector('table.submission') && !Array.from(page.querySelectorAll('h1')).some(h=>['moje zgłoszenia','my submissions'].includes(WV.norm(h.textContent)))) {
            throw Error('Nie rozpoznano historii zgłoszeń.');
        }
        const ids = new Set();
        for (const cell of page.querySelectorAll('td[id^="submission"][id$="-link"]')) {
            const id = cell.id.match(/^submission(\d+)-link$/)?.[1];
            if (!id) continue;
            const row = cell.closest('tr');
            const code = WV.problemCode(row.querySelector('[id$="-problem-instance"]'),record.tasks);
            const kind = WV.norm(row.querySelector('[id$="-kind"]')?.textContent);
            if (code === task.code && ['normalne','normal'].includes(kind)) ids.add(id);
        }
        return ids;
    }

    const duplicateNotice = text => text.includes('you have submitted the same file for this problem again. please resubmit if you really want to submit the same file') ||
        text.includes('wysłano ponownie ten sam plik dla tego zadania. wyślij go jeszcze raz, jeśli na pewno chcesz to zrobić.');
    const digest = async blob => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join(',');

    async function verify(record, task, file, before) {
        try {
            const fresh = Array.from(await recent(record,task)).filter(id=>!before.has(id));
            const original = await digest(file.blob);
            for (const id of fresh) {
                try {
                    if (await digest((await source(record,id)).blob) === original) return {status:'sent',note:`Zgłoszenie ${id}`};
                } catch { /* A concurrent submission might not permit source download. */ }
            }
        } catch { /* A later history failure does not prove that the upload failed. */ }
        return unknown('Nie udało się potwierdzić przyjęcia. Sprawdź historię na Szkopule.');
    }

    async function submit(record, task, file, prepared, before) {
        for (let attempt=0;attempt<2;attempt++) {
            let response;
            try {
                response = await fetch(prepared.endpoint,{
                    method:'POST', body:prepared.fields, credentials:'same-origin',
                    redirect:'manual', cache:'no-store', signal:timeout(),
                });
            } catch {return verify(record,task,file,before);}

            if (response.type==='opaqueredirect' || response.status>=300 && response.status<400 || response.status>=500 || response.status===0) {
                return verify(record,task,file,before);
            }
            if (response.status!==200) return failed(`Szkopuł odrzucił wysyłkę (HTTP ${response.status}).`);
            try {
                const root = WV.inert(await response.text());
                if (!attempt && duplicateNotice(WV.norm(root.textContent))) {
                    // This specific OIOIOI validation error means the first POST did not create a submission.
                    prepared = await submissionForm(root,record,task,file);
                    continue;
                }
            } catch {return verify(record,task,file,before);}
            return failed('Szkopuł odrzucił formularz. Sprawdź dostępność zadania i limit prób.');
        }
        return failed('Szkopuł nie przyjął ponownego zgłoszenia.');
    }

    async function run() {
        let note = '';
        let wait;
        const pulse = setInterval(()=>send('AUTO_TOUCH').catch(()=>{}),60000);
        try {
            let record = await send('AUTO_LOAD');
            const owner = await confirmOwner(document,record);
            if (!record.autoSend.entries) {
                const submissions = await WV.history(record.contest,owner,record.startedAt,undefined,record.tasks);
                if (submissions.some(s=>!Number.isFinite(s.date) && !record.baseline.includes(s.id) && record.tasks.some(t=>t.code===s.code))) {
                    throw new Pause('Szkopuł nie podał czytelnej daty zgłoszenia. Sprawdzę historię ponownie.');
                }
                record = await send('AUTO_PLAN',{owner,submissions});
            }
            if (!record.autoSend.entries) throw new Pause('Czekam, aż Szkopuł zakończy ocenianie.');

            for (const choice of record.autoSend.entries) {
                if (choice.status !== 'queued') continue;
                const task = record.tasks.find(item=>item.code===choice.code && item.pi===choice.pi);
                if (!task) throw Error('Nie rozpoznano zadania do ponownej wysyłki.');
                let prepared, file, before;
                try {
                    const form = await WV.fetchPage(`/c/${record.contest}/submit/${task.pi}/`);
                    await confirmOwner(form,record);
                    file = await source(record,choice.bestId);
                    prepared = await submissionForm(form,record,task,file);
                    before = await recent(record,task);
                } catch (error) {
                    if (error instanceof Pause || error instanceof TypeError || error.name==='TimeoutError' || error.name==='AbortError') throw error;
                    await send('AUTO_MARK',{code:choice.code,...failed(error.message)});
                    continue;
                }
                await send('AUTO_CLAIM',{code:choice.code,owner});
                const result = await submit(record,task,file,prepared,before);
                await send('AUTO_MARK',{code:choice.code,...result});
            }
        } catch (error) {
            note = error instanceof Pause ? error.message : 'Wysyłka jest wstrzymana. Sprawdzę połączenie i stan rundy ponownie.';
            wait = error.wait;
        } finally {
            clearInterval(pulse);
            await send('AUTO_RELEASE',{note,wait}).catch(()=>{});
        }
    }

    if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',run,{once:true});
    else run();
})();
