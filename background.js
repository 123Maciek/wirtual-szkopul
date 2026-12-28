"use strict";
let serial = Promise.resolve();
const enqueue = fn => { const next = serial.then(fn); serial = next.catch(() => {}); return next; };
async function read() {
  const stored = (await chrome.storage.local.get(WV.KEY))[WV.KEY];
  const state = stored?.version === 1 && stored.records ? stored : {version: 1, activeId: null, records: {}};
  const active = state.records[state.activeId];
  const enrolled = active?.status === 'active' && WVAutoBackground.enroll(active);
  const expired = WV.expire(state, Date.now());
  if (enrolled || expired) await save(state);
  return state;
}
async function save(state) { await chrome.storage.local.set({[WV.KEY]: state}); }
async function alarm(state) {
  const record = state.records[state.activeId];
  await syncStatementRules(record).catch(error => console.warn('Wirtual Szkopuł: reguły PDF', error));
  if (record?.status === 'active') await chrome.alarms.create('wv-deadline', {when: record.deadline});
  else await chrome.alarms.clear('wv-deadline');
  await WVAutoBackground.schedule(state);
}
async function handle(message, sender) {
  const state = await read();
  if (message.type?.startsWith('AUTO_')) return WVAutoBackground.handle(state, message, sender, save);
  if (message.type === 'STATE') {await alarm(state); return state;}
  if (message.type === 'START') {
    const record = WV.start(state, message.input, Date.now());
    WVAutoBackground.enroll(record);
    await save(state); await alarm(state); return {state, record};
  }
  if (message.type === 'FINISH') {
    const record = state.records[message.id];
    if (!record || record.owner !== message.owner) throw Error('Ta runda jest przypisana do innego konta.');
    if (record.status === 'active' && state.activeId === record.id) {
      record.endedAt = Math.max(record.startedAt, Math.min(record.deadline, Date.now()));
      record.status = 'finished';
      state.activeId = null;
      await save(state);
    }
    await alarm(state);
    return {state, record};
  }
  if (message.type === 'RESULT') {
    const record = state.records[message.id];
    if (!record || record.owner !== message.owner || record.status !== 'finished') throw Error('Wynik tej rundy nie jest jeszcze dostępny.');
    if (!record.result?.final) {
      if (!Array.isArray(message.submissions) || message.submissions.length > 200000) throw Error('Nieprawidłowa historia.');
      record.result = WV.score(record, message.submissions, Date.now()); await save(state);
    }
    return {state, record};
  }
  throw Error('Nieznane polecenie.');
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return false;
  enqueue(() => handle(message, sender)).then(value => reply({ok: true, value}), error => reply({ok: false, error: error.message}));
  return true;
});
chrome.alarms.onAlarm.addListener(event => {
  if (event.name === 'wv-deadline') enqueue(async () => alarm(await read()));
  if (event.name === WVAutoBackground.alarmName) enqueue(async () => WVAutoBackground.tick(await read(), save));
});
chrome.runtime.onStartup.addListener(() => enqueue(async () => alarm(await read())));
chrome.runtime.onInstalled.addListener(() => enqueue(async () => alarm(await read())));
enqueue(async () => alarm(await read()));
