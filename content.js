"use strict";
(() => {
  const {el} = WVUI;
  let state = null, domReady = false, ownerHash = '', ownerName = '', revision = 0, syncing = false;
  let host, shadow, toolbar, timerView, overlay, resultId = null, previousActive = null;
  let timerSlot, timerFrame = 0, timerMenu;
  let statementCheck = null;
  let finishDialog;
  const timerResize = new ResizeObserver(() => scheduleTimerPosition());
  const removedOptions = new WeakMap(), resultJobs = new Map();
  const root = document.documentElement;
  const contestOf = (path = location.pathname) => path.match(/^\/c\/([a-z0-9_-]+)\//)?.[1] || '';
  const active = () => state?.records[state.activeId]?.status === 'active' ? state.records[state.activeId] : null;
  const activeContest = () => {
    const record = active();
    return record?.contest === contestOf() ? record : null;
  };
  const finished = () => Object.values(state?.records || {}).filter(r => r.status === 'finished');
  const attr = (node,key,value='') => {if(node.getAttribute(key)!==value) node.setAttribute(key,value);};
  const hide = (node,reason) => {if(node) attr(node,'data-wv-hide',reason);};
  const reveal = (node,reason) => {if(node?.getAttribute('data-wv-hide')===reason)node.removeAttribute('data-wv-hide');};
  const own = node => node instanceof Element && (node.id === 'wv-host' || node.closest('[data-wv-ui]'));
  async function send(message) {
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.ok) throw Error(response?.error || 'Nie udało się odczytać wirtuala.');
    return response.value;
  }
  function ensureHost() {
    if (host?.isConnected) return;
    host = el('div',{id:'wv-host'}); shadow = host.attachShadow({mode:'open'});
    shadow.append(el('style',{},WVUI.styles)); toolbar=el('div'); shadow.append(toolbar); document.body.append(host);
  }
  function scheduleTimerPosition() {
    if(timerView&&!timerFrame)timerFrame=requestAnimationFrame(positionTimer);
  }
  function positionTimer() {
    timerFrame=0;
    if(!timerView)return;
    const timer=timerView.node, menu=document.querySelector('#menu'), accordion=menu?.querySelector('#menu-accordion');
    if(menu!==timerMenu) {
      timerResize.disconnect();timerMenu=menu;
      if(menu)timerResize.observe(menu);
      if(accordion)timerResize.observe(accordion);
    }
    // These IDs come from OIOIOI's base-with-menu.html and ingredients/menu.html.
    // Reserve space in the sidebar; the Shadow DOM clock stays isolated from
    // the site's styles and the other extension, including on guarded pages.
    if(!root.hasAttribute('data-wv-blocked')&&innerWidth>=992&&accordion?.getBoundingClientRect().width>=190) {
      if(!timerSlot?.isConnected||timerSlot.previousElementSibling!==accordion) {
        timerSlot?.remove();timerSlot=el('div',{'data-wv-ui':'','aria-hidden':'true'});
        timerSlot.style.marginTop='36px';accordion.after(timerSlot);
      }
      timerSlot.hidden=false;
      const rect=timerSlot.getBoundingClientRect();
      timer.style.left=rect.left+'px';timer.style.right='auto';
      timer.style.width=Math.min(330,rect.width)+'px';
      timer.style.top=Math.max(12,rect.top)+'px';timer.style.bottom='auto';
      const height=timer.offsetHeight+'px';
      if(timerSlot.style.height!==height)timerSlot.style.height=height;
    } else {
      if(timerSlot)timerSlot.hidden=true;
      for(const property of ['left','right','top','bottom','width'])timer.style.removeProperty(property);
    }
  }
  function closeOverlay() {overlay?.remove(); overlay=null; resultId=null;}
  function block(message, record, offerLogin = ownerHash!==record?.owner) {
    root.removeAttribute('data-wv-statement-pending');
    attr(root,'data-wv-blocked');
    let panel = shadow.querySelector('.block');
    if (!panel) {panel=el('div',{class:'block'}); shadow.prepend(panel);}
    if (panel.dataset.message === message && panel.dataset.login===String(offerLogin)) return;
    panel.dataset.message=message;
    panel.dataset.login=String(offerLogin);
    panel.replaceChildren(el('div',{class:'block-inner'},el('div',{class:'eyebrow'},'WIRTUAL SZKOPUŁ'),el('h2',{},record?.status==='finished'?'Ta runda jest zakończona':'Dostęp do rundy'),el('p',{},message),record?el('div',{class:'actions'},el('a',{class:'primary',href:WV.tasksURL(record)},'Przejdź do rundy'),record.status==='finished'?el('button',{class:'secondary',onclick:()=>showResult(record.id)},'Zobacz wynik'):null,offerLogin?el('a',{class:'secondary',href:'https://szkopul.edu.pl/login/?next='+encodeURIComponent(new URL(WV.tasksURL(record)).pathname)},'Zaloguj się'):null):null));
  }
  function clearBlock(statementPending = false) {
    root.toggleAttribute('data-wv-statement-pending', statementPending);
    root.removeAttribute('data-wv-blocked');
    shadow.querySelector('.block')?.remove();
  }
  function summary() {
    const table=document.querySelector('#submission-status-table'); if(!table) return null;
    const headers=Array.from(table.tHead?.rows[0]?.cells||[]), cells=table.tBodies[0]?.rows[0]?.cells;
    if(!cells) return null;
    const problemIndex=headers.findIndex(h=>['zadanie','problem'].includes(WV.norm(h.textContent)));
    const problem=cells[problemIndex];
    const link=problem?.querySelector('a[href]');
    const contest=link?.origin===location.origin ? contestOf(link.pathname) : '';
    return {code:WV.problemCode(problem,active()?.tasks),contest};
  }
  function protectedPage() {
    const record=activeContest();
    if(record)return record;
    const virtual=active(), detail=location.pathname.match(/^\/s\/(\d+)\/$/);
    if(virtual && detail && (virtual.baseline.includes(detail[1]) || summary()?.contest===virtual.contest)) {
      return virtual;
    }
    return null;
  }
  function hiddenRoundPath(path,record) {
    if(contestOf(path)!==record.contest)return false;
    const task=path.match(/^\/c\/[^/]+\/p\/([^/]+)(?:\/|$)/);
    if(task)return !record.tasks.some(t=>t.code===WV.norm(task[1]));
    const submit=path.match(/^\/c\/[^/]+\/submit\/(\d+)(?:\/|$)/);
    return !!submit&&!record.tasks.some(t=>t.pi===submit[1]);
  }
  function guardBareStatement(record) {
    // problem_statement_view streams the file itself, rather than the site's
    // HTML shell. Native PDF viewers and bare HTML statements have no username.
    // Verify the current session against a normal authenticated contest page;
    // never infer "logged out" (or assume the correct account) from the PDF DOM.
    const key=record.id+':'+location.pathname;
    if(statementCheck?.key===key) {
      if(statementCheck.status==='verified')clearBlock();
      else if(statementCheck.status==='pending')clearBlock(true);
      else block(statementCheck.message,record,statementCheck.login);
      return;
    }
    const check={key,status:'pending'};
    statementCheck=check;clearBlock(true);
    WV.fetchPage(WV.tasksURL(record)).then(async page=>{
      if(await WV.owner(page)!==record.owner)throw Error('Wirtual jest przypisany do innego konta. Zaloguj się na konto użyte przy starcie.');
      check.status='verified';
    }).catch(error=>{check.status='error';check.message=error.message+' Odśwież stronę, aby ponowić sprawdzenie.';check.login=/zaloguj|konta/i.test(error.message);}).finally(()=>{
      if(statementCheck===check&&active()?.id===record.id){guardPage();scheduleTimerPosition();}
    });
  }
  function guardPage() {
    const record=protectedPage();
    if(record) {
      if(Date.now()>=record.deadline) {block('Czas minął. Zapisuję zakończenie i przygotowuję wynik.',record);syncState();return;}
      if(WVFirefoxNavigation.restricted(location.pathname,record)) {
        WVFirefoxResultMask.restrictedPage();
        block('Ta strona konkursu jest niedostępna podczas wirtuala.',record,false);
        return;
      }
      if(hiddenRoundPath(location.pathname,record)) {block('To zadanie należy do innej rundy tego konkursu.',record,false);return;}
      if(/^\/c\/[^/]+\/p\/[^/]+\/(?:\d+\/.*)?$/.test(location.pathname)&&!WV.account()&&!document.querySelector('#navbar-login')) {guardBareStatement(record);return;}
      if(ownerHash!==record.owner || WV.account()!==ownerName) {block('Wirtual jest przypisany do konta, na którym został rozpoczęty. Zaloguj się na to konto i odśwież stronę.',record);return;}
      if(/^\/(?:c\/[^/]+\/)?s\/\d+\/$/.test(location.pathname)) {
        const code=summary()?.code;
        if(code && !record.tasks.some(t=>t.code===code)) {block('To zgłoszenie dotyczy zadania z innej rundy tego konkursu.',record,false);return;}
      }
    } else {
      const task=location.pathname.match(/^\/c\/([^/]+)\/p\/([^/]+)\//);
      const done=task && finished().find(r=>r.contest===task[1] && r.tasks.some(t=>t.code===WV.norm(task[2])));
      if(done) {block('Start tej rundy został wykorzystany. Możesz obejrzeć zapisaną kartę wyniku.',done);return;}
      const submit=location.pathname.match(/^\/c\/([^/]+)\/submit\/(\d+)\/$/);
      const completed=submit&&finished().find(r=>r.contest===submit[1]&&r.tasks.some(t=>t.pi===submit[2]));
      if(completed){block('Wirtual tej rundy jest zakończony. Dostępna jest karta wyniku.',completed);return;}
    }
    clearBlock();
  }
  function status(cell) {
    attr(cell,'data-wv-status');
    const text=WV.norm(cell.textContent);
    const safe=/^(wstępne sprawdzanie: (ok|błąd)|initial tests: (ok|failed)|oczekuje|oczekujące|oczekiwanie|pending|błąd kompilacji|błąd kompilowania|compilation failed\.?|compilation error)$/.test(text);
    if(safe) attr(cell,'data-wv-safe-status'); else cell.removeAttribute('data-wv-safe-status');
    if(/^(wstępne sprawdzanie: błąd|initial tests: failed)$/.test(text)) {
      attr(cell,'data-wv-status-tone','initial-error');
    } else if(/^(błąd kompilacji|błąd kompilowania|compilation failed\.?|compilation error)$/.test(text)) {
      attr(cell,'data-wv-status-tone','compilation-error');
    } else {
      cell.removeAttribute('data-wv-status-tone');
    }
    if(/^(wstępne sprawdzanie: ok|initial tests: ok)$/.test(text)) attr(cell,'data-wv-initial-ok'); else cell.removeAttribute('data-wv-initial-ok');
  }
  function tableColumns(table) {
    let col=0; const result=[];
    for(const header of table.tHead?.rows[0]?.cells||[]) {result.push({header,col,text:WV.norm(header.textContent)}); col+=header.colSpan;}
    return result;
  }
  function cellAt(row,index) {let at=0;for(const cell of row.cells){if(at===index && cell.colSpan===1)return cell;at+=cell.colSpan;}return null;}
  function filterSubmissionRows(table,record,onlyLinkedContest) {
    for(const link of table.querySelectorAll('td[id^="submission"][id$="-link"]')) {
      // The separate submission<ID>-details-link cell also ends in "-link".
      const id=link.id.match(/^submission(\d+)-link$/)?.[1];
      if(!id)continue;
      const row=link.closest('tr');
      const expansion=row.nextElementSibling?.classList.contains('padded-collapsing-content') ? row.nextElementSibling : null;
      if(onlyLinkedContest) {
        const detail=link.querySelector('a[href]');
        const inContest=detail?.origin===location.origin && contestOf(detail.pathname)===record.contest;
        row.toggleAttribute('data-wv-active-row',inContest);
        expansion?.toggleAttribute('data-wv-active-row',inContest);
        if(!inContest){reveal(row,'submission');reveal(expansion,'submission');continue;}
        const statusCell=row.querySelector('[id$="-status"]');
        if(statusCell)status(statusCell);
      }
      const problem=row.querySelector('[id$="-problem-instance"]');
      const code=problem?WV.problemCode(problem,record.tasks):summary()?.code;
      const allowed=record.tasks.some(t=>t.code===code)&&!record.baseline.includes(id);
      (allowed?reveal:hide)(row,'submission');
      if(expansion)(allowed?reveal:hide)(expansion,'submission');
    }
  }
  function processTable(table) {
    const record=protectedPage();
    const cols=tableColumns(table);
    const taskTable=cols.some(c=>c.header.matches('th:is(.problem-name-column,[data-wv-task-name-column])'));
    if(taskTable) {
      if(record) {
        for(const col of cols) if(['wynik','score'].includes(col.text)) for(const body of table.tBodies)for(const row of body.rows) {const cell=cellAt(row,col.col);if(cell)attr(cell,'data-wv-score','task');}
        for(const round of WV.rounds(table,contestOf())) {
          const selected=WV.norm(round.name)===WV.norm(record.round) && contestOf()===record.contest;
          if(!selected && round.header)hide(round.header,'round');
          for(const task of round.tasks) {
            if(!record.tasks.some(t=>t.code===task.code) || contestOf()!==record.contest)hide(task.row,'task');
            for(const badge of task.row.cells[1]?.querySelectorAll('.badge')||[])attr(badge,'data-wv-task-status');
          }
        }
      }
      renderRounds(table);
      return;
    }
    if(table.classList.contains('table-report'))return;
    if(!record) {
      const virtual=active();
      if(virtual)filterSubmissionRows(table,virtual,true);
      return;
    }
    if(table.id!=='submission-status-table' && !table.querySelector('[id^="submission"][id$="-link"]'))return;
    for(const {col,text} of cols) {
      if(!['wynik','score','status'].includes(text))continue;
      for(const body of table.tBodies)for(const row of body.rows) {
        const cell=cellAt(row,col); if(!cell)continue;
        if(['wynik','score'].includes(text))attr(cell,'data-wv-score','cell'); else status(cell);
      }
    }
    for(const cell of table.querySelectorAll('[id^="submission"][id$="-score"]'))attr(cell,'data-wv-score','cell');
    for(const cell of table.querySelectorAll('[id^="submission"][id$="-status"]'))status(cell);
    filterSubmissionRows(table,record,false);
    attr(table,'data-wv-table');
  }
  function processReport(article) {
    if(!protectedPage()&&!article.closest('[data-wv-active-row]'))return;
    const heading=article.querySelector(':scope>h4');
    if(!heading)return;
    const inSlot=article.parentElement?.matches('.row>div,[id^="report"][id$="div"]') || article.querySelector(':scope>.table-responsive-md>table.table-report');
    if(!inSlot)return;
    attr(article,'data-wv-report',['wstępne sprawozdanie z testowania','initial testing report'].includes(WV.norm(heading.textContent))?'initial':WV.norm(heading.textContent).includes('końcowe')||WV.norm(heading.textContent)==='final testing report'?'final':'unknown');
  }
  function filterForm(select) {
    const form=select.closest('form'); if(!form)return;
    const record=activeContest();
    const banned=new Set(finished().filter(r=>r.contest===contestOf()).flatMap(r=>r.tasks.map(t=>t.pi)));
    let saved=removedOptions.get(select);
    if(!record&&!banned.size&&!saved)return;
    attr(form,'data-wv-guarded-form');
    const oldValue=select.value;
    if(!saved){saved=[];removedOptions.set(select,saved);}
    for(const option of Array.from(select.options))if(!saved.some(s=>s.option===option))saved.push({option,parent:option.parentElement});
    let permitted=0;
    for(const item of saved) {
      const value=item.option.value;
      const allow=value==='' || (record?record.tasks.some(t=>t.pi===value):!banned.has(value));
      if(allow) {if(!item.option.isConnected)item.parent.append(item.option); if(value)permitted++;}
      else if(item.option.isConnected)item.option.remove();
    }
    for(const group of select.querySelectorAll('optgroup')) {group.hidden=!group.querySelector('option');group.disabled=group.hidden;}
    const disabled=!permitted || record && (Date.now()>=record.deadline || ownerHash!==record.owner);
    for(const button of form.querySelectorAll('button:not([type]),button[type="submit"],input[type="submit"]')) {
      if(disabled) {if(!button.disabled) {button.disabled=true;attr(button,'data-wv-disabled');}}
      else if(button.hasAttribute('data-wv-disabled')) {button.disabled=false;button.removeAttribute('data-wv-disabled');}
    }
    const kind=form.querySelector('select[name="kind"]');
    if(kind) {
      if(record)kind.value='NORMAL';
      for(const option of kind.options) {
        if(record&&option.value!=='NORMAL'&&!option.disabled){option.disabled=true;attr(option,'data-wv-disabled');}
        if(!record&&option.hasAttribute('data-wv-disabled')){option.disabled=false;option.removeAttribute('data-wv-disabled');}
      }
    }
    const allowed=new Set(Array.from(select.options).map(o=>o.value));
    for(const field of form.querySelectorAll('[data-submit]')) {
      const kind=field.getAttribute('data-submit');
      if(/^\d+$/.test(kind)&&!allowed.has(kind)) {
        const container=field.closest('.mb-3,.form-group')||field.parentElement;
        hide(container&&!container.contains(select)?container:field,'field');
      }
    }
    if(oldValue!==select.value)select.dispatchEvent(new Event('change',{bubbles:true}));
    if(permitted && !disabled)attr(form,'data-wv-form-ready');else form.removeAttribute('data-wv-form-ready');
  }
  function guardLinks(rootNode) {
    const record=active();if(!record)return;
    const links=[...(rootNode.matches?.('a[href]')?[rootNode]:[]),...rootNode.querySelectorAll('a[href]')];
    for(const link of links) {
      if(own(link))continue;
      const raw=link.getAttribute('href');if(!raw || raw.startsWith('#'))continue;
      const activeContestMenu=activeContest()&&link.closest('#menu');
      const hiddenTab=activeContestMenu&&(link.origin!==location.origin||!WVFirefoxNavigation.isTab(link.pathname,record));
      const hidden=hiddenTab||link.origin===location.origin&&(hiddenRoundPath(link.pathname,record)||activeContest()&&WVFirefoxNavigation.restricted(link.pathname,record));
      (hidden?hide:reveal)(link,'link');
    }
  }
  function process(rootNode) {
    if(!state || !domReady || own(rootNode))return;
    const tables=new Set(), reports=new Set(), selects=new Set();
    if(rootNode instanceof Element) {
      const table=rootNode.closest('table');if(table)tables.add(table);
      const article=rootNode.closest('article[data-wv-report],.row>div>article,[id^="report"][id$="div"]>article');if(article)reports.add(article);
      const select=rootNode.closest('select[name="problem_instance_id"]');if(select)selects.add(select);
    }
    for(const node of rootNode.querySelectorAll('th:is(.problem-name-column,[data-wv-task-name-column]),#submission-status-table,[id^="submission"][id$="-link"],[id^="submission"][id$="-status"]')){const table=node.closest('table');if(table)tables.add(table);}
    for(const h of rootNode.querySelectorAll('article>h4'))reports.add(h.parentElement);
    for(const select of rootNode.querySelectorAll('select[name="problem_instance_id"]'))selects.add(select);
    if(rootNode.matches?.('select[name="problem_instance_id"]'))selects.add(rootNode);
    const wholeContest=!!protectedPage();
    for(const table of tables) {
      processTable(table);
      if(active())WVFirefoxResultMask.table(table,wholeContest);
    }
    for(const report of reports) {
      processReport(report);
      if(wholeContest||active()&&report.closest('[data-wv-active-row]'))WVFirefoxResultMask.report(report);
    }
    if(wholeContest)WVFirefoxResultMask.extraPanels(rootNode);
    for(const select of selects)filterForm(select);
    guardLinks(rootNode);
    guardPage();
    scheduleTimerPosition();
  }
  function renderRounds(table) {
    const contest=contestOf();if(!contest)return;
    const groups=WV.rounds(table,contest);
    for(const group of groups) {
      const existing=WV.matching(state,contest,group);
      const key=WV.norm(group.name);
      let button=Array.from(table.parentElement.querySelectorAll('button[data-wv-round]')).find(b=>b.getAttribute('data-wv-round')===key);
      if(!button) {
        button=el('button',{'data-wv-round':key,'data-wv-ui':'',type:'button'});
        button.addEventListener('click',()=>{const current=WV.matching(state,contest,group);if(current?.status==='finished')showResult(current.id);else if(!current)showStart(contest,group);});
        if(group.header)group.header.cells[0].append(button);else table.parentElement.insertBefore(button,table);
      }
      const label=existing?.status==='finished'?'Zobacz wynik':existing?'Wirtual trwa':'Zacznij wirtuala';
      if(button.textContent!==label)button.textContent=label;
      const cls=existing?.status==='finished'?'wv-result-button':'wv-start';if(button.className!==cls)button.className=cls;
      button.disabled=!!active() && existing?.id!==active().id;
      if(existing?.status==='active')button.disabled=true;
      if(existing?.status==='finished') {
        for(const task of group.tasks)hide(task.row,'finished');
        let row=table.querySelector(`tr[data-wv-done="${existing.id}"]`);
        if(!row) {
          row=el('tr',{'data-wv-done':existing.id,'data-wv-ui':'',class:'wv-round-done'});
          const cell=el('td',{colspan:'100'},el('span',{},'Wirtual tej rundy jest zakończony. '),el('button',{class:'wv-result-button',type:'button',onclick:()=>showResult(existing.id)},'Zobacz wynik'));
          row.append(cell);(group.header||group.tasks[0].row).after(row);
        }
      }
    }
  }
  async function prepare(contest,group,signal) {
    const who=await WV.owner(); const tasks=new Map();
    await WV.pages(`/c/${contest}/p/`,signal,async rootNode=>{
      if(await WV.owner(rootNode)!==who)throw Error('Lista zadań pochodzi z innego konta.');
      for(const round of WV.rounds(rootNode,contest))if(WV.norm(round.name)===WV.norm(group.name))for(const task of round.tasks)tasks.set(task.code,{code:task.code,name:task.name,url:task.url});
    });
    if(!tasks.size)throw Error('Nie udało się odczytać wszystkich zadań tej rundy.');
    const submit=await WV.fetchPage(`/c/${contest}/submit/`,signal);
    if(await WV.owner(submit)!==who)throw Error('Zaloguj się ponownie na własne konto.');
    const selector=submit.querySelector('select[name="problem_instance_id"]');
    if(!selector)throw Error('Szkopuł nie udostępnia formularza wysyłania dla tego konkursu.');
    for(const task of tasks.values()) {
      const options=Array.from(selector.options).filter(o=>WV.codeOf(o.textContent)===task.code && /^\d+$/.test(o.value));
      if(options.length!==1)throw Error('Zadanie '+task.code+' nie jest jednoznacznie dostępne w formularzu Wyślij.');
      task.pi=options[0].value;
    }
    return {contest,round:group.name,owner:who,tasks:[...tasks.values()]};
  }
  function showStart(contest,group) {
    closeOverlay();const controller=new AbortController();
    overlay=el('div',{class:'overlay'});const currentOverlay=overlay;
    const tasks=el('div',{class:'task-list'}), message=el('p',{class:'muted'},'Sprawdzam zadania i formularz Wyślij…');
    const start=el('button',{class:'primary',disabled:'',type:'button'},'Zacznij wirtuala · 5 h');
    let prepared=null;
    const panel=el('section',{class:'dialog',role:'dialog','aria-modal':'true','aria-label':'Rozpoczęcie wirtuala'},el('div',{class:'eyebrow'},'JEDEN START NA RUNDĘ'),el('h1',{},group.name),el('div',{class:'rules'},el('strong',{},'Do 5 godzin'),el('span',{},'Możesz zakończyć wcześniej przyciskiem pod zegarem. Po ocenieniu zgłoszeń rozszerzenie automatycznie wyśle po jednym najlepszym rozwiązaniu na zadanie. Każda przyjęta wysyłka zużyje jedną próbę.')),tasks,message,el('div',{class:'actions'},start,el('button',{class:'secondary',type:'button',onclick:()=>{controller.abort();closeOverlay();}},'Anuluj')));
    overlay.append(panel);shadow.append(overlay);
    prepare(contest,group,controller.signal).then(data=>{if(controller.signal.aborted)return;prepared=data;tasks.replaceChildren(...data.tasks.map(t=>el('span',{class:'task-chip'},t.code+' · '+t.name)));message.textContent='W tym konkursie zobaczysz zadania wybranej rundy. Końcowe wyniki zgłoszeń będą osłonięte.';start.disabled=false;}).catch(error=>{if(!controller.signal.aborted){message.className='error';message.textContent=error.message;}});
    start.addEventListener('click',async()=>{
      if(!prepared||start.disabled)return;start.disabled=true;message.textContent='Odczytuję historię sprzed startu…';
      try {
        const baseline=await WV.history(contest,prepared.owner,Date.now(),controller.signal);
        if(controller.signal.aborted || !currentOverlay.isConnected)return;
        const value=await send({type:'START',input:{...prepared,baseline:baseline.map(s=>s.id)}});
        closeOverlay();state=value.state;apply();
      } catch(error){if(!controller.signal.aborted){message.className='error';message.textContent=error.message;start.disabled=false;}}
    });
  }
  function confirmFinish(record, trigger) {
    if (!trigger.isConnected || finishDialog?.open || active()?.id !== record.id) return;
    const cancel = el('button',{class:'secondary',type:'button'},'Anuluj');
    const finish = el('button',{class:'primary',type:'button'},'Zakończ wirtual');
    const message = el('p',{hidden:'',role:'alert',class:'error'});
    const dialog = el('dialog',{class:'dialog finish-dialog','aria-labelledby':'wv-finish-title'},
      el('h2',{id:'wv-finish-title'},'Zakończyć wirtual?'),
      el('p',{},'Tej rundy nie można będzie zacząć ponownie. Podsumowanie i automatyczna wysyłka uwzględnią tylko zgłoszenia sprzed zakończenia.'),
      message,el('div',{class:'actions'},cancel,finish));
    cancel.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('cancel',event=>{if(finish.disabled)event.preventDefault();});
    dialog.addEventListener('close',()=>{
      if(finishDialog===dialog)finishDialog=null;
      dialog.remove();
      if(trigger.isConnected)trigger.focus();
    });
    finish.addEventListener('click',async()=>{
      finish.disabled=cancel.disabled=true;
      message.hidden=true;
      try {
        const owner=await roundOwner(record);
        const value=await send({type:'FINISH',id:record.id,owner});
        if(state?.activeId===record.id){state=value.state;apply();}
      } catch(error) {
        message.textContent=error.message;
        message.hidden=false;
        finish.disabled=cancel.disabled=false;
      }
    });
    finishDialog=dialog;
    shadow.append(dialog);
    dialog.showModal();
    cancel.focus();
  }
  async function roundOwner(record) {
    const identityPage=WV.account()||document.querySelector('#navbar-login')?document:await WV.fetchPage(WV.tasksURL(record));
    const owner=await WV.owner(identityPage);
    if(owner!==record.owner)throw Error('Zaloguj się na konto, na którym rozpoczęto tę rundę.');
    return owner;
  }
  async function refreshResult(id) {
    const record=state?.records[id];if(!record||record.status!=='finished'||record.result?.final||resultJobs.has(id))return;
    const job=(async()=>{
      try {
        const who=await roundOwner(record);

        const rows=await WV.history(record.contest,who,record.startedAt,undefined,record.tasks);
        if(rows.some(s=>record.tasks.some(t=>t.code===s.code)&&!record.baseline.includes(s.id)&&s.date===null))throw Error('Nie udało się odczytać daty zgłoszenia. Wynik czeka na poprawny odczyt historii.');
        const value=await send({type:'RESULT',id,owner:who,submissions:rows});state=value.state;
        if(resultId===id)drawResult(id);
      }catch(error){if(resultId===id){const target=overlay?.querySelector('[data-result-status]');if(target){target.className='error';target.textContent=error.message;}}}
      finally{resultJobs.delete(id);}
    })();resultJobs.set(id,job);await job;
  }
  function drawResult(id) {
    const record=state.records[id];if(!record)return;
    if(!overlay){overlay=el('div',{class:'overlay'});shadow.append(overlay);}
    overlay.replaceChildren(WVUI.result(record,{close:closeOverlay,refresh:()=>refreshResult(id)}));
  }
  function showResult(id) {
    if(active() || state?.records[id]?.status!=='finished')return;
    closeOverlay();resultId=id;drawResult(id);refreshResult(id);
  }
  function apply() {
    if(!domReady || !state)return;
    ensureHost();
    WVFirefoxResultMask.session(active()?.id||null);
    for(const node of document.querySelectorAll('[data-wv-hide]'))node.removeAttribute('data-wv-hide');
    for(const node of document.querySelectorAll('[data-wv-active-row]'))node.removeAttribute('data-wv-active-row');
    const record=protectedPage();
    if(active()&&resultId)closeOverlay();
    root.toggleAttribute('data-wv-active',!!record);
    toolbar.replaceChildren();timerView=null;
    if(!record)finishDialog?.close();
    if(record){timerView=WVUI.timer(record,trigger=>confirmFinish(record,trigger));toolbar.append(timerView.node);}
    else{timerSlot?.remove();timerSlot=null;timerResize.disconnect();timerMenu=null;}
    process(document);
    attr(document.documentElement,'data-wv-ready');
    if(previousActive && !record && state.records[previousActive]?.status==='finished')showResult(previousActive);
    previousActive=record?.id||null;
    const hash=location.hash.match(/^#wirtual=(.+)$/);if(hash&&!resultId){try{showResult(decodeURIComponent(hash[1]));}catch{}}
    if(resultId)drawResult(resultId);
  }
  async function syncState() {
    if(syncing)return;syncing=true;
    try {state=await send({type:'STATE'});apply();} catch { /* Initial boot handles errors; active guards stay closed. */ }
    finally{syncing=false;}
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes[WV.KEY]?.newValue){
      const before=state;revision++;state=changes[WV.KEY].newValue;
      const phase=s=>s?JSON.stringify([s.activeId,Object.values(s.records).map(r=>[r.id,r.status])]):'';
      if(domReady&&phase(before)===phase(state)){if(resultId)drawResult(resultId);return;}
      apply();
    }
  });
  const dirty=new Set();let queued=false;
  const flush=()=>{queued=false;for(const node of dirty)if(node?.isConnected)process(node);dirty.clear();};
  new MutationObserver(records=>{
    for(const record of records){
      if(own(record.target))continue;
      if(record.type==='childList'){
        const nodes=[...record.addedNodes,...record.removedNodes];if(nodes.length&&nodes.every(n=>own(n)))continue;
        for(const node of record.addedNodes)if(node instanceof Element&&!own(node))dirty.add(node);
        const parent=record.target instanceof Element?record.target.closest(`table,form,article[data-wv-report],[${WVFirefoxResultMask.marker}],${WVFirefoxResultMask.panels}`):null;if(parent)dirty.add(parent);
      }else dirty.add(record.target instanceof Element?record.target:record.target.parentElement);
    }
    if(!queued&&dirty.size){queued=true;queueMicrotask(flush);}
  }).observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','id','href','name','colspan','style',...WVFirefoxResultMask.metadata]});
  function restrictedSubmission(id) {
    const record=activeContest();
    if(record)return Date.now()>=record.deadline||ownerHash!==record.owner||!record.tasks.some(t=>t.pi===id);
    return finished().some(r=>r.contest===contestOf()&&r.tasks.some(t=>t.pi===id));
  }
  document.addEventListener('submit',event=>{
    const form=event.target,field=form.querySelector?.('[name="problem_instance_id"]');if(!field)return;
    if(!state||restrictedSubmission(field.value)){
      event.preventDefault();event.stopImmediatePropagation();
      const record=activeContest();
      if(record&&Date.now()>=record.deadline)syncState();
    }
  },true);
  document.addEventListener('formdata',event=>{
    const id=event.formData.get('problem_instance_id');
    if(id&&restrictedSubmission(id))event.formData.delete('problem_instance_id');
  },true);
  document.addEventListener('click',event=>{
    const record=active(),link=event.target.closest?.('a[href]');if(!record||!link||own(link))return;
    if(link.origin===location.origin&&(hiddenRoundPath(link.pathname,record)||activeContest()&&WVFirefoxNavigation.restricted(link.pathname,record))){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  setInterval(()=>{timerView?.update();if(active()&&Date.now()>=active().deadline)syncState();},1000);
  setInterval(()=>{if(resultId&&document.visibilityState==='visible'&&!state.records[resultId]?.result?.final)refreshResult(resultId);},10000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){statementCheck=null;syncState();}});
  window.addEventListener('pageshow',event=>{if(event.persisted&&domReady){statementCheck=null;syncState();}});
  window.addEventListener('pagehide',()=>document.documentElement.removeAttribute('data-wv-ready'));
  window.addEventListener('popstate',apply);
  window.addEventListener('resize',scheduleTimerPosition,{passive:true});
  window.addEventListener('scroll',scheduleTimerPosition,{passive:true});
  window.addEventListener('hashchange',()=>{const match=location.hash.match(/^#wirtual=(.+)$/);if(match&&state)try{showResult(decodeURIComponent(match[1]));}catch{}});
  const dom=new Promise(resolve=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',resolve,{once:true});else resolve();});
  const startRevision=revision;
  Promise.all([dom,send({type:'STATE'})]).then(async([,stored])=>{
    if(revision===startRevision)state=stored;
    ownerName=WV.account();try{ownerHash=await WV.owner();}catch{ownerHash='';}
    domReady=true;apply();
  }).catch(async error=>{await dom;domReady=true;ensureHost();block(error.message,null);attr(document.documentElement,'data-wv-ready');});
})();
