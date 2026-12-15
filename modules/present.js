/* Modalità presentazione: le pagine a tutto schermo, una alla volta, come in un programma di slide.
   Spazio o Invio = avanti · Maiusc o Tab = indietro · Esc o Canc = esci · il mouse clicca i bottoni
   (modules/buttons.js) che portano a un'altra pagina o, se "a 2 stati", mostrano e nascondono elementi
   (modules/button-ui.js). F5 = dall'inizio, Maiusc+F5 = dalla pagina corrente, T = cambia transizione.
   Le pagine si danno il cambio con una transizione (scorrimento, dissolvenza, zoom…) anche quando si arriva da un bottone. */
(function(){
'use strict';
const {State,Pages,Media,toast,MM2PX}=BB;
let root=null, box=null, stage=null, count=null, hint=null, btnPrev=null, btnNext=null;
const TRANS=[['none','Nessuna'],['slide','Scorrimento'],['slideup','Scorrimento verticale'],['fade','Dissolvenza'],['zoom','Zoom']];
const SPEEDS=[['f','Veloce',220],['n','Normale',380],['s','Lenta',700]];
const cfg={trans:'slide',speed:'n'};
let idx=0, isOpen=false, shiftArmed=false, hideTimer=0, hintTimer=0, wheelAt=0, prevFocus=null, fsApi=false;

const total=()=>State.pages.length;
function build(){
  if(root) return;
  root=document.createElement('div'); root.id='bb-present'; root.tabIndex=-1;
  root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label','Presentazione');
  root.innerHTML='<div class="bb-pres-box"></div>'+
    '<div class="bb-pres-hint" role="status"></div>'+
    '<div class="bb-pres-bar"><button type="button" data-a="prev" title="Indietro (Maiusc o Tab)" aria-label="Pagina precedente">◀</button><span class="bb-pres-count"></span><button type="button" data-a="next" title="Avanti (Spazio)" aria-label="Pagina successiva">▶</button><button type="button" data-a="exit" title="Esci (Esc o Canc)" aria-label="Esci dalla presentazione">✕</button></div>';
  document.body.appendChild(root);
  box=root.querySelector('.bb-pres-box'); stage=null; count=root.querySelector('.bb-pres-count'); hint=root.querySelector('.bb-pres-hint');
  btnPrev=root.querySelector('[data-a=prev]'); btnNext=root.querySelector('[data-a=next]');
  root.addEventListener('click',onClick);
  root.addEventListener('mousemove',wake);
  root.addEventListener('mousedown',e=>{ if(!e.target.closest('.bb-pres-bar')) e.preventDefault(); });
  root.addEventListener('contextmenu',e=>e.preventDefault());
  root.addEventListener('wheel',onWheel,{passive:true});
  root.addEventListener('focusout',()=>{ if(isOpen) setTimeout(()=>{ if(isOpen&&!root.contains(document.activeElement)) root.focus({preventScroll:true}); },0); });
  window.addEventListener('resize',()=>{ if(isOpen) layout(); });
  window.addEventListener('keydown',onKeyDown,true);
  window.addEventListener('keyup',onKeyUp,true);
  document.addEventListener('fullscreenchange',()=>{ if(isOpen&&!document.fullscreenElement&&!fsApi) stop(); });
}
function flash(msg,ms){
  hint.textContent=msg; hint.classList.add('show'); clearTimeout(hintTimer); hintTimer=setTimeout(()=>hint.classList.remove('show'),ms||2600);
}
function wake(){
  root.classList.remove('hide-ui'); clearTimeout(hideTimer);
  hideTimer=setTimeout(()=>{ if(isOpen) root.classList.add('hide-ui'); },2800);
}
function layout(){
  const pg=stage&&stage.firstElementChild; if(!pg) return;
  const pw=pg.offsetWidth||Pages.dims().w*MM2PX, ph=pg.offsetHeight||Pages.dims().h*MM2PX;
  const k=Math.min(root.clientWidth/pw,root.clientHeight/ph);
  box.querySelectorAll('.bb-pres-stage').forEach(st=>{ st.style.width=pw+'px'; st.style.height=ph+'px'; st.style.transform='scale('+k+')'; });
  box.style.width=Math.floor(pw*k)+'px'; box.style.height=Math.floor(ph*k)+'px';
}
const reduced=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
/** Fa entrare la pagina nuova e uscire la vecchia. dir = 1 si va avanti, -1 indietro. */
function transit(oldSt,newSt,kind,dir){
  if(!oldSt) return;
  oldSt.style.pointerEvents='none'; oldSt.setAttribute('aria-hidden','true');
  const nP=newSt.firstElementChild, oP=oldSt.firstElementChild;
  if(kind==='none'||!nP||!oP||!nP.animate||reduced()){ oldSt.remove(); return; }
  const D=(SPEEDS.find(x=>x[0]===cfg.speed)||SPEEDS[1])[2];
  const opt={duration:D,easing:'cubic-bezier(.22,.61,.36,1)',fill:'both'};
  let a,b;
  const mv=ax=>[[{transform:'translate'+ax+'('+(dir*100)+'%)'},{transform:'none'}],[{transform:'none'},{transform:'translate'+ax+'('+(-dir*100)+'%)'}]];
  if(kind==='slide'||kind==='slideup'){ const k=mv(kind==='slide'?'X':'Y'); a=nP.animate(k[0],opt); b=oP.animate(k[1],opt); }
  else if(kind==='zoom'){ a=nP.animate([{opacity:0,transform:'scale(.88)'},{opacity:1,transform:'none'}],opt); b=oP.animate([{opacity:1,transform:'none'},{opacity:0,transform:'scale(1.12)'}],opt); }
  else{ a=nP.animate([{opacity:0},{opacity:1}],opt); b=oP.animate([{opacity:1},{opacity:0}],opt); }
  let done=false;
  const end=()=>{ if(done) return; done=true; try{ a.cancel(); }catch(e){} oldSt.remove(); };
  a.onfinish=end; setTimeout(end,D+250);
}
/** Mostra la pagina i. opts.trans = transizione scelta dal bottone che ha portato qui ('auto' = quella della presentazione). */
function show(i,opts){
  opts=opts||{};
  i=Math.max(0,Math.min(total()-1,i));
  const from=idx, first=!stage||!stage.isConnected||!stage.firstElementChild;
  idx=i;
  const clone=State.pages[i].el.cloneNode(true);
  clone.querySelectorAll('.bb-page-del,.bb-page-num').forEach(n=>n.remove());
  clone.querySelectorAll('.bb-img-sel').forEach(n=>n.classList.remove('bb-img-sel'));
  clone.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
  const c=clone.querySelector('.bb-page-content'); if(c){ c.removeAttribute('contenteditable'); c.spellcheck=false; c.tabIndex=-1; }
  // una transizione ancora in corso viene chiusa subito: resta solo la pagina in scena
  const old=first?null:stage;
  box.querySelectorAll('.bb-pres-stage').forEach(st=>{ if(st!==old) st.remove(); });
  const st=document.createElement('div'); st.className='bb-pres-stage'; st.appendChild(clone); box.appendChild(st); stage=st;
  if(BB.ButtonUI) BB.ButtonUI.setupSlide(clone);
  count.textContent=(i+1)+' / '+total();
  btnPrev.disabled=i<=0; btnNext.disabled=i>=total()-1;
  layout();
  const kind=(!old||i===from)?'none':(opts.trans&&opts.trans!=='auto'?opts.trans:cfg.trans);
  transit(old,st,kind,i>=from?1:-1);
}
const next=()=>{ if(idx<total()-1) show(idx+1); else flash('Ultima pagina — Esc per uscire'); };
const prev=()=>{ if(idx>0) show(idx-1); else flash('Prima pagina'); };

function onClick(e){
  const b=e.target.closest('[data-a]');
  if(b){ const a=b.dataset.a; if(a==='next') next(); else if(a==='prev') prev(); else stop(); return; }
  if(BB.ButtonUI&&BB.ButtonUI.onPresentClick(e)) return;        // bottoni a 2 stati e chiusura delle finestre
  const btn=e.target.closest('.bb-cbtn'); if(!btn) return;
  const n=parseInt(btn.dataset.bbGoto,10)||0;
  if(!n) return;
  if(BB.Buttons.validTarget(n)) show(n-1,{trans:btn.dataset.bbTrans}); else flash('La pagina '+n+' non esiste');
}
function onWheel(e){
  const t=Date.now(); if(t-wheelAt<280||Math.abs(e.deltaY)<4) return; wheelAt=t;
  if(e.deltaY>0) next(); else prev();
}
function onKeyDown(e){
  if(!isOpen) return;
  const k=e.key;
  if(k==='Shift'){ if(!e.repeat) shiftArmed=true; e.stopImmediatePropagation(); return; }
  shiftArmed=false;
  e.stopImmediatePropagation();
  if(e.ctrlKey||e.metaKey||e.altKey){ if(!/^(F5)$/.test(k)) e.preventDefault(); return; }
  switch(k){
    case 'Escape': case 'Delete': e.preventDefault(); stop(); return;
    case ' ': case 'Spacebar': e.preventDefault(); if(e.shiftKey) prev(); else next(); return;
    case 'Tab': e.preventDefault(); prev(); return;                       // Tab e Maiusc+Tab: indietro
    case 'Enter': case 'ArrowRight': case 'ArrowDown': case 'PageDown': e.preventDefault(); next(); return;
    case 'Backspace': case 'ArrowLeft': case 'ArrowUp': case 'PageUp': e.preventDefault(); prev(); return;
    case 'Home': e.preventDefault(); show(0); return;
    case 'End': e.preventDefault(); show(total()-1); return;
    case 'F5': e.preventDefault(); return;
    case 't': case 'T': e.preventDefault(); cycle(); return;
    default: e.preventDefault();
  }
}
/** Maiusc premuto e rilasciato da solo = indietro (Maiusc+Spazio e Maiusc+Tab contano già come un passo). */
function onKeyUp(e){
  if(!isOpen) return;
  e.stopImmediatePropagation();
  if(e.key==='Shift'&&shiftArmed){ shiftArmed=false; prev(); }
}

async function setFull(on){
  const api=BB.pywebviewBridge&&BB.pywebviewBridge();
  try{
    if(api&&typeof api.set_fullscreen==='function'){ fsApi=true; await api.set_fullscreen(!!on); return; }
  }catch(e){}
  fsApi=false;
  try{
    if(on){ if(root.requestFullscreen&&!document.fullscreenElement) await root.requestFullscreen(); }
    else if(document.fullscreenElement&&document.exitFullscreen) await document.exitFullscreen();
  }catch(e){}
}
function start(from){
  if(isOpen) return;
  build();
  if(BB.Media&&Media.deselect) Media.deselect();
  if(BB.DocSelect&&BB.DocSelect.active) BB.DocSelect.exit();
  if(document.activeElement&&document.activeElement.blur) prevFocus=document.activeElement;
  isOpen=true; shiftArmed=false;
  document.body.classList.add('bb-presenting');
  root.classList.add('open'); root.classList.remove('hide-ui');
  if(BB.ButtonUI) BB.ButtonUI.resetRuntime();
  stage=null; box.querySelectorAll('.bb-pres-stage').forEach(n=>n.remove());
  show(typeof from==='number'?from:from==='current'?Math.max(0,Math.min(State.active||0,total()-1)):0);
  setFull(true).then(()=>{ if(isOpen) layout(); });
  root.focus({preventScroll:true});
  flash('Spazio: avanti · Maiusc o Tab: indietro · Esc o Canc: esci · T: transizione',3600);
  wake();
}
function stop(){
  if(!isOpen) return;
  isOpen=false; shiftArmed=false; clearTimeout(hideTimer);
  root.classList.remove('open'); document.body.classList.remove('bb-presenting'); box.querySelectorAll('.bb-pres-stage').forEach(n=>n.remove()); stage=null;
  setFull(false);
  State.active=idx; if(BB.Navigator&&BB.Navigator.markActive) BB.Navigator.markActive();
  const p=State.pages[idx]; if(p){ p.el.scrollIntoView({block:'start'}); }
  try{ if(prevFocus&&prevFocus.isConnected) prevFocus.focus({preventScroll:true}); }catch(e){}
}

function syncControls(){
  const t=document.getElementById('bb-present-trans'), sp=document.getElementById('bb-present-speed');
  if(t) t.value=cfg.trans; if(sp) sp.value=cfg.speed;
}
function setTransition(t,quiet){ if(!TRANS.some(x=>x[0]===t)) return; cfg.trans=t; syncControls(); if(!quiet) BB.Autosave.mark(); }
function setSpeed(v,quiet){ if(!SPEEDS.some(x=>x[0]===v)) return; cfg.speed=v; syncControls(); if(!quiet) BB.Autosave.mark(); }
function cycle(){
  const k=TRANS.findIndex(x=>x[0]===cfg.trans), n=TRANS[(k+1)%TRANS.length]; setTransition(n[0]); flash('Transizione: '+n[1],1800);
}
BB.extension('present',()=>(cfg.trans!=='slide'||cfg.speed!=='n')?{trans:cfg.trans,speed:cfg.speed}:undefined,v=>{
  cfg.trans='slide'; cfg.speed='n';
  if(v&&typeof v==='object'){ if(TRANS.some(x=>x[0]===v.trans)) cfg.trans=v.trans; if(SPEEDS.some(x=>x[0]===v.speed)) cfg.speed=v.speed; }
  syncControls();
});
BB.on('init',()=>{
  BBUI.icon('ico-present','<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M12 16v4M8 20h8"/><path d="M10 8.5l5 2.5-5 2.5z" fill="currentColor"/>');
  const grp=BBUI.group('view','Presentazione',[
    {id:'bb-present-start',label:'Presenta',icon:'ico-present',title:'Presenta dall\'inizio (F5)',onClick:()=>start('first')},
    {id:'bb-present-cur',label:'Da questa pagina',icon:'ico-present',title:'Presenta dalla pagina corrente (Maiusc+F5)',onClick:()=>start('current')}
  ]);
  if(grp){
    const rows=document.createElement('div'); rows.className='bb-group-rows';
    rows.innerHTML='<div class="bb-group-row"><span class="bb-small" style="width:66px">Transizione</span><select class="bb-select" id="bb-present-trans" aria-label="Transizione tra le pagine">'+BBUI.options(TRANS,cfg.trans)+'</select></div>'+
      '<div class="bb-group-row"><span class="bb-small" style="width:66px">Velocità</span><select class="bb-select" id="bb-present-speed" aria-label="Velocità della transizione">'+BBUI.options(SPEEDS.map(x=>[x[0],x[1]]),cfg.speed)+'</select></div>';
    grp.querySelector('.bb-group-body').appendChild(rows);
    rows.querySelector('#bb-present-trans').addEventListener('change',e=>setTransition(e.target.value));
    rows.querySelector('#bb-present-speed').addEventListener('change',e=>setSpeed(e.target.value));
  }
  document.addEventListener('keydown',e=>{
    if(e.key!=='F5'||isOpen) return;
    e.preventDefault(); start(e.shiftKey?'current':'first');
  });
});
BB.Present={start,stop,show,setTransition,setSpeed,TRANS,get open(){ return isOpen; },get index(){ return idx; },get transition(){ return cfg.trans; },get speed(){ return cfg.speed; }};
})();
