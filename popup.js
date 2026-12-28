"use strict";
(() => {
  const {el}=WVUI;const root=document.body.attachShadow({mode:'open'});root.append(el('style',{},WVUI.styles));
  const panel=el('main',{class:'popup'});root.append(panel);let timer;
  function render(state){
    panel.replaceChildren(el('div',{class:'eyebrow'},'TRENING OLIMPIJSKI'),el('h1',{},'Wirtual Szkopuł'));timer=null;
    const active=state.records[state.activeId];
    if(active){timer=WVUI.timer(active);panel.append(timer.node,el('a',{class:'primary',href:WV.tasksURL(active),target:'_blank'},'Wróć do rundy'));return;}
    else panel.append(el('div',{class:'empty'},'Otwórz Zadania wybranego konkursu i kliknij zielone „Zacznij wirtuala” przy rundzie.'),el('p',{class:'muted'},'Każda runda ma jeden start i trwa do 5 godzin.'));
    const done=Object.values(state.records).filter(r=>r.status==='finished').sort((a,b)=>b.startedAt-a.startedAt);
    if(done.length)panel.append(el('div',{class:'eyebrow',style:'margin-top:22px'},'TWOJE RUNDY'));
    for(const record of done)panel.append(el('a',{class:'history',href:WV.resultURL(record),target:'_blank',style:'display:block'},el('strong',{},record.round+' · '+(record.result?WV.formatPoints(record.result.total)+' pkt'+(record.result.final?'':' · trwa ocena'):'Zobacz wynik')),el('small',{},record.contest+' · '+new Date(record.startedAt).toLocaleDateString('pl-PL'))));
  }
  async function load(){const response=await chrome.runtime.sendMessage({type:'STATE'});if(!response.ok)throw Error(response.error);render(response.value);}
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[WV.KEY]?.newValue)render(changes[WV.KEY].newValue);});
  load().catch(error=>panel.append(el('p',{class:'error'},error.message)));
  setInterval(()=>timer?.update(),1000);
})();
