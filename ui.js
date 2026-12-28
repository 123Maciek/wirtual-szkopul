"use strict";
(() => {
  const styles = `
  :host {all:initial;color-scheme:light;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#17223a;font-size:14px;line-height:1.5;}
  *{box-sizing:border-box} button,a{font:inherit} button{cursor:pointer} button:disabled{cursor:wait;opacity:.6}
  button:focus-visible,a:focus-visible{outline:3px solid #38bdf8;outline-offset:3px} a{color:#196a57;text-decoration:none}
  .primary,.secondary{border:0;border-radius:10px;padding:10px 16px;font-weight:750;line-height:1.3;display:inline-flex;align-items:center;justify-content:center;gap:8px}
  .primary{background:#139b61;color:white;box-shadow:0 3px 9px #12805322}.primary:hover{background:#0d8351}.secondary{background:#eef2f7;color:#344158}
  .muted{color:#758198}.eyebrow{font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#658076}
  .overlay{position:fixed;inset:0;z-index:2147483646;background:#111b32b3;backdrop-filter:blur(6px);display:grid;place-items:center;padding:24px}
  .dialog{width:min(720px,96vw);max-height:92vh;overflow:auto;background:#fff;border-radius:22px;box-shadow:0 24px 100px #0005;padding:30px}
  .dialog h1,.dialog h2{margin:4px 0 12px;line-height:1.15;font-size:30px;letter-spacing:-.035em}.dialog p{margin:10px 0}
  .actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}.error{color:#b42338;background:#fff1f2;border-radius:10px;padding:12px;margin-top:15px}
  .rules{background:#f2f7f5;border:1px solid #e0ebe5;border-radius:14px;padding:16px;margin:20px 0}.rules strong{display:block;font-size:20px}
  .task-list{display:flex;gap:8px;flex-wrap:wrap}.task-chip{background:#edf2f7;padding:5px 10px;border-radius:8px;font-size:12px}
  .timer{--accent:#18805b;position:fixed;left:16px;bottom:16px;z-index:2147483644;width:min(330px,calc(100vw - 32px));container-type:inline-size;padding:14px 16px 12px;background:#fff;color:#1c2938;border:1px solid #d5dee7;border-radius:8px;box-shadow:0 3px 14px #162b3b14}
  .timer .top{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:13px}.timer .top a{flex-shrink:0;color:#1768ab;font-size:12px}
  .timer .finish-button{display:block;width:100%;margin-top:12px;padding:7px 12px;border:1px solid #d5d9df;border-radius:6px;background:#edf0f3;color:#303945;font-size:12px;font-weight:650}
  .timer .finish-button:hover{background:#e0e4ea}
  .finish-dialog{border:0;color:#17223a;width:min(450px,calc(100vw - 32px))}
  .finish-dialog::backdrop{background:#111b3280}
  .timer .caption{margin-top:9px;color:#526174;font-size:11px;text-align:center}
  .digits{margin:1px 0 11px;text-align:center;font-size:34px;font-variant-numeric:tabular-nums;line-height:1.15;color:var(--accent);font-weight:650}
  .track{position:relative;height:8px;border-radius:4px;background:#e6edf2;overflow:hidden}.track span{height:100%;display:block;background:var(--accent);transition:width 1s linear}
  .track::after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(to right,transparent 0 calc(20% - 1px),#ffffffb3 calc(20% - 1px) 20%)}
  .timer .hours{display:flex;justify-content:space-between;margin-top:4px;font-size:10px;color:#526174;font-variant-numeric:tabular-nums}
  .block{position:fixed;inset:0;background:#f3f6fa;z-index:2147483643;display:grid;place-items:center;padding:25px}.block-inner{max-width:540px;background:white;padding:38px;border-radius:24px;box-shadow:0 18px 60px #10233412}.block h2{font-size:28px;margin:10px 0}
  .result{padding:0;overflow:hidden}.result-scroll{max-height:90vh;overflow:auto}.result-head{padding:30px;background:linear-gradient(120deg,#132a36,#174d47 65%,#197857);color:white}.result-head .eyebrow{color:#9ed7c0}.result-head h1{color:white}.total{display:flex;align-items:baseline;gap:9px;margin-top:18px}.total strong{font-size:76px;line-height:1;letter-spacing:-.065em;font-weight:700}.total span{font-size:20px;color:#b7e3d0}.result-head .sub{font-size:13px;color:#bcdbd0;margin-top:10px}
  .result-body{padding:26px 30px}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px}.stat{background:#f3f6fa;padding:12px;border-radius:12px}.stat strong{display:block;font-size:23px}.stat small{color:#768198;font-size:11px}
  .score-row{display:flex;align-items:center;gap:12px;padding:15px 0;border-bottom:1px solid #e9edf4}.score-row .idx{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#eaf5ee;color:#19714e;font-weight:800}.score-row .name{flex:1;font-weight:700}.score-row small{display:block;color:#7b879a;font-size:11px;font-weight:400}.score-row .points{font-size:23px;font-weight:750;font-variant-numeric:tabular-nums}.score-row .points small{font-size:10px;text-align:right}
  .notice{background:#fff7dd;color:#785b15;padding:10px 12px;border-radius:10px;font-size:12px;margin-top:15px}.plain{border:0;background:transparent;color:#738299;cursor:pointer;font-size:12px;padding:3px 0}.empty{padding:18px;background:#f1f6f3;border-radius:12px}
  .popup{padding:21px;background:#f7f9fb;width:365px;min-height:180px}.popup h1{font-size:24px;line-height:1.2;margin:3px 0 18px;letter-spacing:-.04em}.popup .history{background:white;border:1px solid #e4e9ef;border-radius:12px;padding:12px;margin-top:10px}.popup .history strong{display:block}.popup .history small{color:#758198}.popup .timer{position:static;width:100%;box-shadow:none;margin-bottom:16px}.popup .digits{font-size:30px}.popup .primary{width:100%;margin-top:12px}
  @container(max-width:200px){.timer .digits{font-size:28px}.timer .top{font-size:12px}.timer .hours{font-size:9px}}
  @media(max-width:600px){.timer{top:auto;bottom:12px;left:12px;width:min(292px,calc(100vw - 24px));padding:12px}.digits{font-size:30px}.dialog{padding:22px}.result{padding:0}.result-head,.result-body{padding:22px}.total strong{font-size:64px}}
  @media(prefers-reduced-motion:reduce){*{transition:none!important}}
  `;
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value !== undefined && value !== null) node.setAttribute(key, String(value));
    }
    for (const child of children.flat()) if (child !== null && child !== undefined) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    return node;
  }
  function timer(record, onFinish) {
    const root = el('section', {class:'timer'});
    const digits = el('div',{class:'digits',role:'timer','aria-label':'Pozostały czas wirtuala'});
    const bar = el('span');
    const track = el('div',{class:'track',role:'progressbar','aria-label':'Czas wykorzystany','aria-valuemin':'0','aria-valuemax':'100'},bar);
    root.append(
      el('div',{class:'top'},el('strong',{},record.round),el('a',{href:WV.tasksURL(record)},'Zadania ↗')),
      el('div',{class:'caption'},'Pozostały czas'),
      digits,
      track,
      el('div',{class:'hours','aria-hidden':'true'},[0,1,2,3,4,5].map(hour=>el('span',{},hour+' h')))
    );
    if(onFinish)root.append(el('button',{class:'finish-button',type:'button',onclick:event=>onFinish(event.currentTarget)},'Zakończ'));
    const update = () => {
      const left = Math.max(0,record.deadline-Date.now());
      const elapsedPercent = 100 * (1 - Math.min(1,left/WV.HOURS));
      digits.textContent = WV.clock(left);
      root.style.setProperty('--accent',left<=15*60000?'#b42338':left<=60*60000?'#965600':'#18805b');
      bar.style.width=elapsedPercent+'%';
      track.setAttribute('aria-valuenow',String(Math.round(elapsedPercent)));
    };
    update(); return {node:root,update};
  }
  function result(record, handlers) {
    const r = record.result;
    const panel = el('section',{class:'dialog result',role:'dialog','aria-modal':'true','aria-label':'Wynik wirtuala'});
    const head = el('header',{class:'result-head'},el('div',{class:'eyebrow'},'WIRTUAL ZAKOŃCZONY'),el('h1',{},record.round),el('div',{class:'total'},el('strong',{},r?WV.formatPoints(r.total):'—'),el('span',{},'pkt')),el('div',{class:'sub'},WV.endTime(record)<record.deadline?'Zakończony przed czasem':'Zakończony po upływie 5 godzin'));
    const body = el('div',{class:'result-body'});
    if (r) {
      body.append(el('div',{class:'stats'},el('div',{class:'stat'},el('strong',{},r.tasks.filter(t=>t.score>0).length+'/'+r.tasks.length),el('small',{},'ZADANIA Z PUNKTAMI')),el('div',{class:'stat'},el('strong',{},r.submissions),el('small',{},'ZGŁOSZENIA W CZASIE')),el('div',{class:'stat'},el('strong',{},WV.clock(WV.endTime(record)-record.startedAt)),el('small',{},'CZAS WIRTUALA'))));
      r.tasks.forEach((task,i)=>body.append(el('div',{class:'score-row'},el('span',{class:'idx'},String(i+1).padStart(2,'0')),el('div',{class:'name'},task.name,el('small',{},task.submissions+' zgł.'+(task.elapsed!==null?' · najlepsze po '+WV.clock(task.elapsed):''))),el('div',{class:'points'},WV.formatPoints(task.score),el('small',{},task.pending?'OCZEKUJE NA OCENĘ':'PUNKTÓW')))));
      if (!r.final) body.append(el('p',{class:'notice'},r.pending?'Czekamy na ocenę '+r.pending+' zgłoszeń wysłanych przed końcem czasu. Wynik zostanie odświeżony.':'Zbieramy ostatnie zgłoszenia. Za chwilę odświeżymy wynik.'));
    } else body.append(el('p',{class:'empty'},'Pobieram historię zgłoszeń i liczę wynik rundy…'));
    const auto = record.autoSend;
    if (auto) {
      const entries = auto.entries || [];
      const sent = entries.filter(entry=>entry.status==='sent').length;
      const pending = entries.filter(entry=>['queued','sending'].includes(entry.status)).length;
      const rejected = entries.filter(entry=>['failed','unknown'].includes(entry.status));
      const note = auto.note || (auto.doneAt?'Ponowna wysyłka zakończona.':entries.length?'Trwa ponowna wysyłka najlepszych rozwiązań.':'Najlepsze rozwiązania zostaną wysłane po zakończeniu oceniania.');
      const text = entries.length ? `${note} Wysłano ${sent}, oczekuje ${pending}, niepotwierdzone lub odrzucone ${rejected.length}.` : note;
      const section = el('div',{class:'notice','data-wv-auto-status':''},text);
      if (rejected.length) section.append(el('ul',{},rejected.map(entry=>el('li',{},`${entry.code} · ${entry.note}`))));
      body.append(section);
    }
    const status = el('div',{class:'muted','data-result-status':''}); body.append(status);
    body.append(el('p',{class:'muted'},'Ta runda ma już wykorzystany start. Liczymy najlepszy wynik każdego zadania ze zgłoszeń wysłanych w czasie wirtuala.'));
    const actions = el('div',{class:'actions'},el('button',{class:'secondary',onclick:handlers.close},'Zamknij'));
    if (!r?.final) actions.prepend(el('button',{class:'primary',onclick:handlers.refresh},'Odśwież wynik'));
    body.append(actions); panel.append(el('div',{class:'result-scroll'},head,body)); return panel;
  }
  globalThis.WVUI = {styles,el,timer,result};
})();
