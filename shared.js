"use strict";
(() => {
  const HOURS = 5 * 60 * 60 * 1000;
  const KEY = 'wirtualSzkopulV1';
  const norm = value => String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const codeOf = value => norm(String(value || '').match(/\(([^()]*)\)\s*$/)?.[1] || '');
  function problemCode(cell, tasks = []) {
    if(!cell)return '';
    const code=codeOf(cell.textContent);
    if(code)return code;
    const label=norm(cell.textContent);
    const matches=tasks.filter(t=>norm(t.name)===label);
    return matches.length===1?matches[0].code:'';
  }
  const points = value => { const s = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.'); return /^-?\d+(?:\.\d+)?$/.test(s) && Number.isFinite(Number(s)) ? Number(s) : null; };
  const formatPoints = n => new Intl.NumberFormat('pl-PL', {maximumFractionDigits: 3}).format(n);
  const clock = ms => { const sec = Math.max(0, Math.ceil(ms / 1000)); return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map(n => String(n).padStart(2, '0')).join(':'); };
  const tasksURL = record => `https://szkopul.edu.pl/c/${record.contest}/p/`;
  const resultURL = record => tasksURL(record) + '#wirtual=' + encodeURIComponent(record.id);
  function expire(state, now) {
    let changed = false;
    for (const record of Object.values(state.records)) {
      if (record.status === 'active' && now >= record.deadline) { record.status = 'finished'; record.endedAt = record.deadline; changed = true; }
    }
    if (state.activeId && state.records[state.activeId]?.status !== 'active') { state.activeId = null; changed = true; }
    return changed;
  }
  function matching(state, contest, round) {
    return Object.values(state.records).find(record => record.contest === contest && (norm(record.round) === norm(round.name) || record.tasks.some(task => round.tasks.some(t => norm(t.code) === norm(task.code)))));
  }
  function start(state, input, now) {
    expire(state, now);
    if (state.activeId) throw Error('Trwa już inny wirtual. Najpierw musi się zakończyć.');
    if (!/^[a-z0-9_-]{1,100}$/.test(input.contest || '') || !/^[a-f0-9]{64}$/.test(input.owner || '') || !input.round?.trim() || input.round.length > 180) throw Error('Nie udało się rozpoznać konkursu lub konta.');
    if (!Array.isArray(input.tasks) || !input.tasks.length || input.tasks.length > 300) throw Error('Runda nie ma rozpoznanych zadań.');
    const tasks = input.tasks.map(task => {
      if (!/^[a-z0-9_-]{1,100}$/i.test(task.code || '') || !/^\d+$/.test(String(task.pi || '')) || !task.name || task.name.length > 300) throw Error('Nie udało się przypisać zadania do formularza Wyślij.');
      return {code: norm(task.code), pi: String(task.pi), name: task.name, url: `${tasksURL(input)}${encodeURIComponent(task.code)}/`};
    });
    if (new Set(tasks.map(t => t.code)).size !== tasks.length || new Set(tasks.map(t => t.pi)).size !== tasks.length) throw Error('Niejednoznaczna lista zadań.');
    if (matching(state, input.contest, {name: input.round, tasks})) throw Error('Ta runda ma już zapisany wirtual. Nie można rozpocząć jej ponownie.');
    if (!Array.isArray(input.baseline) || input.baseline.length > 200000 || input.baseline.some(id => !/^\d+$/.test(String(id)))) throw Error('Nieprawidłowa historia zgłoszeń.');
    const id = crypto.randomUUID();
    const record = {id, contest: input.contest, round: input.round.trim(), owner: input.owner, tasks, baseline: [...new Set(input.baseline.map(String))], startedAt: now, deadline: now + HOURS, status: 'active', result: null};
    state.records[id] = record; state.activeId = id;
    return record;
  }
  const endTime = record => record.endedAt ?? record.deadline;
  function score(record, submissions, now) {
    const end = endTime(record);
    if (record.status !== 'finished' || now < end) throw Error('Wyniki są dostępne dopiero po zakończeniu wirtuala.');
    const baseline = new Set(record.baseline);
    const seen = new Set();
    const eligible = submissions.filter(s => {
      if (!/^\d+$/.test(String(s.id)) || seen.has(String(s.id))) return false;
      seen.add(String(s.id));
      return !baseline.has(String(s.id)) && record.tasks.some(t => t.code === s.code) && ['normal', 'normalne'].includes(norm(s.kind)) && Number.isFinite(s.date) && s.date >= Math.floor(record.startedAt / 1000) * 1000 && s.date < end;
    });
    let pending = 0;
    const tasks = record.tasks.map(task => {
      const rows = eligible.filter(s => s.code === task.code);
      let best = null;
      for (const s of rows) {
        const value = Number.isFinite(s.score) ? s.score : s.compilationError ? 0 : null;
        if (value === null) { pending++; continue; }
        const elapsed = Math.max(0, s.date - record.startedAt);
        if (!best || value > best.score || value === best.score && elapsed < best.elapsed) best = {score: value, id: String(s.id), elapsed};
      }
      return {...task, score: best?.score ?? 0, submissions: rows.length, bestId: best?.id || null, elapsed: best?.elapsed ?? null, pending: rows.filter(s => !Number.isFinite(s.score) && !s.compilationError).length};
    });
    const settling = now < end + 5000;
    return {total: tasks.reduce((sum, t) => sum + t.score, 0), tasks, submissions: eligible.length, pending, final: !pending && !settling, settling, computedAt: now};
  }
  // Server's default submission dates are Europe/Warsaw wall-clock strings.
  function dateOf(text, reference = Date.now()) {
    let value = String(text || '').replace(/\s+/g,' ').trim();
    if (/^\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) value = new Intl.DateTimeFormat('en', {timeZone: 'Europe/Warsaw', year: 'numeric'}).format(reference) + '-' + value;
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return null;
    const target = Date.UTC(...m.slice(1).map((v, i) => Number(v) - (i === 1 ? 1 : 0)));
    const fmt = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
    let guess = target;
    for (let i = 0; i < 3; i++) {
      const p = Object.fromEntries(fmt.formatToParts(guess).filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]));
      const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
      const delta = target - wall; guess += delta; if (!delta) break;
    }
    return Number.isFinite(guess) ? guess : null;
  }
  function submissionDate(cell, reference) {
    if(!cell)return null;
    const visible=dateOf(cell.textContent,reference);
    if(visible!==null)return visible;
    for(const node of [cell,...cell.querySelectorAll('time[datetime],[title]')]) {
      const machine=node.getAttribute('datetime');
      if(machine&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(machine)) {
        const timestamp=Date.parse(machine);if(Number.isFinite(timestamp))return timestamp;
      }
      const timestamp=dateOf(node.getAttribute('title'),reference);
      if(timestamp!==null)return timestamp;
    }
    return null;
  }
  function inert(html) { const t = document.createElement('template'); t.innerHTML = html; return t.content; }
  function account(root = document) {
    if (root.querySelector('#navbar-login')) return '';
    return root.querySelector('#navbar-username .username, #username')?.textContent.trim() || '';
  }
  async function owner(root = document) {
    const name = account(root);
    if (!name) throw Error('Zaloguj się na Szkopule, aby rozpocząć wirtual.');
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)))).map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function rounds(root, contest) {
    const output = [];
    for (const header of root.querySelectorAll('th:is(.problem-name-column,[data-wv-task-name-column])')) {
      const table = header.closest('table'); let round = null;
      for (const body of table.tBodies) for (const row of body.rows) {
        if (row.classList.contains('problemlist-subheader')) {
          round = {name: row.querySelector('strong')?.textContent.trim() || 'Runda', tasks: [], header: row}; output.push(round); continue;
        }
        const code = norm(row.cells[0]?.textContent);
        const link = row.cells[1]?.querySelector('a[href]');
        if (!/^[a-z0-9_-]+$/.test(code) || !link) continue;
        const url = new URL(link.getAttribute('href'), `https://szkopul.edu.pl/c/${contest}/p/`);
        if (url.origin !== 'https://szkopul.edu.pl' || !new RegExp('^/c/' + contest + '/p/[^/]+/$').test(url.pathname)) continue;
        if (!round) { round = {name: 'Runda', tasks: [], header: null}; output.push(round); }
        round.tasks.push({code, name: link.textContent.trim(), url: url.href, row});
      }
    }
    return output.filter(r => r.tasks.length);
  }
  async function fetchPage(url, signal) {
    const target = new URL(url, location.origin);
    if (target.origin !== 'https://szkopul.edu.pl') throw Error('Niedozwolony adres strony.');
    const controller = new AbortController();
    const abort = () => controller.abort(); signal?.addEventListener('abort', abort, {once: true});
    if (signal?.aborted) controller.abort();
    const timer = setTimeout(abort, 20000);
    try {
      const response = await fetch(target.href, {credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: controller.signal});
      if (!response.ok) throw Error('Nie udało się odczytać strony Szkopuła.');
      return inert(await response.text());
    } finally {clearTimeout(timer); signal?.removeEventListener('abort', abort);}
  }
  async function pages(base, signal, visit) {
    const url = new URL(base, location.origin); const queue = [1], seen = new Set();
    while (queue.length) {
      const page = queue.shift(); if (seen.has(page)) continue; seen.add(page);
      const target = new URL(url); target.searchParams.set('page', String(page));
      const root = await fetchPage(target.href, signal); await visit(root);
      for (const link of root.querySelectorAll('.pagination a[href]')) {
        const next = new URL(link.getAttribute('href'), target); const n = next.searchParams.get('page');
        if (next.origin !== url.origin || next.pathname !== url.pathname || !/^[1-9]\d*$/.test(n || '')) continue;
        const number = Number(n); if (Number.isSafeInteger(number) && !seen.has(number) && !queue.includes(number)) queue.push(number);
      }
    }
  }
  async function history(contest, expectedOwner, reference, signal, tasks = []) {
    const output = [];
    await pages(`/c/${contest}/submissions/`, signal, async root => {
      if (await owner(root) !== expectedOwner) throw Error('Historia pochodzi z innego konta.');
      if (!root.querySelector('table.submission') && !Array.from(root.querySelectorAll('h1')).some(h => ['moje zgłoszenia','my submissions'].includes(norm(h.textContent)))) throw Error('Nie rozpoznano historii zgłoszeń.');
      for (const link of root.querySelectorAll('td[id^="submission"][id$="-link"]')) {
        const row = link.closest('tr'); const id = link.id.match(/^submission(\d+)-link$/)?.[1];
        if (!id) continue;
        output.push({id, code: problemCode(row.querySelector('[id$="-problem-instance"]'),tasks), kind: norm(row.querySelector('[id$="-kind"]')?.textContent), date: submissionDate(link, reference), score: points(row.querySelector('[id$="-score"]')?.textContent), compilationError: !!row.querySelector('.submission--CE')});
      }
    });
    return output;
  }
  globalThis.WV = {HOURS, KEY, norm, codeOf, problemCode, points, formatPoints, clock, tasksURL, resultURL, endTime, expire, matching, start, score, dateOf, submissionDate, inert, account, owner, rounds, fetchPage, pages, history};
  if (typeof module !== 'undefined') module.exports = globalThis.WV;
})();
