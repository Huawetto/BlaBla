/* Bottoni a 2 stati: gli elementi che mostrano o nascondono.
   Un bottone a 2 stati (acceso/spento) non cambia pagina: nella presentazione ogni clic lo accende o lo spegne e, di
   conseguenza, compaiono o spariscono gli "elementi" che gli hai collegato:
     - finestra (dialog): titolo, testo e pulsante di chiusura, con sfondo, colori e bordo a scelta;
     - avviso (alert): un riquadro in alto o in basso;
     - popup: un fumetto vicino al bottone;
     - elemento della pagina: un'immagine, una tabella o un altro bottone già presenti nella stessa pagina.
   Finestra, avviso e popup possono avere un pulsante (es. «Chiudi», «Procedi»): al clic chiude l'elemento (porta il
   bottone nello stato opposto) e, a scelta, **porta alla pagina N** — solo se esiste davvero — con la transizione voluta.
   La lista è salvata nel bottone (attributo data-bb-ui, JSON). Ogni valore che si legge — anche da un file .blab aperto —
   passa da normItem(): tipi, colori e numeri vengono controllati e i testi ripuliti; il testo si mostra sempre con
   textContent, mai come HTML. L'ordine della lista è l'ordine di sovrapposizione. Le misure sono in percentuale della
   pagina (o in px della pagina, che in presentazione viene scalata): si adattano a qualunque schermo e non escono dal foglio. */
(function(){
'use strict';
const {State,escapeHtml}=BB;
const B=()=>BB.Buttons;
const COL=/^#[0-9a-f]{6}$/i, REF=/^[a-z0-9]{4,12}$/i;
const num=(v,d,lo,hi)=>{ const x=parseFloat(v); return isFinite(x)?Math.min(hi,Math.max(lo,x)):d; };
const MAX_ITEMS=12;

const KIND_LABEL={dialog:'Finestra',alert:'Avviso',popup:'Popup',el:'Elemento della pagina'};
const WHEN=[['on','Quando è acceso'],['off','Quando è spento']];
const POS9=[['c','Al centro'],['t','In alto'],['b','In basso'],['l','A sinistra'],['r','A destra'],['tl','In alto a sinistra'],['tr','In alto a destra'],['bl','In basso a sinistra'],['br','In basso a destra']];
const ALERT_KINDS=[['info','Informazione'],['ok','Riuscito'],['warn','Attenzione'],['err','Errore']];
const ALERT_COL={info:['#dbeafe','#1e3a8a','#2563eb'],ok:['#dcfce7','#14532d','#16a34a'],warn:['#fef3c7','#78350f','#d97706'],err:['#fee2e2','#7f1d1d','#dc2626']};
const ACT=[['close','Chiudi'],['goto','Chiudi e vai alla pagina…']];
/** Pulsante dell'elemento: testo (vuoto = nessun pulsante), cosa fa al clic, pagina di destinazione e transizione. */
const BTNF=(label)=>[{key:'ok',type:'text',max:24,label:label||'Testo del pulsante'},{key:'act',type:'sel',opts:ACT,label:'Al clic sul pulsante',dep:'btn'},
  {key:'go',type:'page',label:'Pagina',dep:'goto'},{key:'tr',type:'sel',opts:BB.Buttons.TRANS,label:'Transizione',dep:'goto'}];
const COLORS=[{key:'bg',type:'color',label:'Sfondo'},{key:'tc',type:'color',label:'Colore testo'},{key:'bc',type:'color',label:'Colore bordo'},
  {key:'bw',type:'range',min:0,max:12,unit:'px',label:'Spessore bordo'},{key:'r',type:'range',min:0,max:40,unit:'px',label:'Angoli'}];
const FIELDS={
  dialog:[{key:'w',type:'sel',opts:WHEN,label:'Visibile'},{key:'t',type:'text',max:60,label:'Titolo'},{key:'x',type:'area',max:400,label:'Testo'},
    ].concat(BTNF('Testo del pulsante')).concat([{key:'pos',type:'sel',opts:POS9,label:'Posizione'},
    {key:'wd',type:'range',min:20,max:100,unit:'%',label:'Larghezza'},{key:'dim',type:'check',label:'Oscura la pagina dietro'},
    {key:'fs',type:'range',min:10,max:48,unit:'px',label:'Dimensione testo'}]).concat(COLORS),
  alert:[{key:'w',type:'sel',opts:WHEN,label:'Visibile'},{key:'x',type:'area',max:200,label:'Testo'},{key:'kind',type:'sel',opts:ALERT_KINDS,label:'Tipo'}]
    .concat(BTNF('Pulsante (facoltativo)')).concat([{key:'pos',type:'sel',opts:[['t','In alto'],['b','In basso']],label:'Posizione'},{key:'wd',type:'range',min:20,max:100,unit:'%',label:'Larghezza'},
    {key:'fs',type:'range',min:10,max:40,unit:'px',label:'Dimensione testo'}]).concat(COLORS),
  popup:[{key:'w',type:'sel',opts:WHEN,label:'Visibile'},{key:'x',type:'area',max:240,label:'Testo'}].concat(BTNF('Pulsante (facoltativo)')).concat([
    {key:'side',type:'sel',opts:[['up','Sopra il bottone'],['down','Sotto il bottone'],['right','A destra'],['left','A sinistra']],label:'Lato'},
    {key:'wd',type:'range',min:100,max:480,unit:'px',label:'Larghezza'},{key:'fs',type:'range',min:10,max:36,unit:'px',label:'Dimensione testo'}]).concat(COLORS),
  el:[{key:'w',type:'sel',opts:[['on','Visibile quando è acceso'],['off','Visibile quando è spento']],label:'Visibile'},{key:'ref',type:'ref',label:'Elemento'}]
};
const DEF={
  dialog:{k:'dialog',w:'on',t:'Titolo',x:'Testo del messaggio',ok:'Chiudi',pos:'c',wd:50,dim:1,fs:20,act:'close',go:0,tr:'auto',bg:'#ffffff',tc:'#1f2937',bc:'#2563eb',bw:3,r:14},
  alert:{k:'alert',w:'on',x:'Messaggio',kind:'info',ok:'',act:'close',go:0,tr:'auto',pos:'t',wd:70,fs:18,bg:'#dbeafe',tc:'#1e3a8a',bc:'#2563eb',bw:2,r:10},
  popup:{k:'popup',w:'on',x:'Suggerimento',side:'up',ok:'',act:'close',go:0,tr:'auto',wd:240,fs:16,bg:'#111827',tc:'#ffffff',bc:'#111827',bw:0,r:8},
  el:{k:'el',w:'on',ref:''}
};

/** Un elemento qualunque (anche da un file) diventa un elemento valido o null: nulla passa senza controllo. */
function normItem(raw){
  if(!raw||typeof raw!=='object'||!FIELDS[raw.k]) return null;
  const k=raw.k, out=Object.assign({},DEF[k]);
  FIELDS[k].forEach(f=>{
    const v=raw[f.key]; if(v===undefined||v===null) return;
    switch(f.type){
      case 'text': out[f.key]=B().clean(v,f.max,true); break;
      case 'area': out[f.key]=B().clean(v,f.max,false); break;
      case 'color': if(typeof v==='string'&&COL.test(v)) out[f.key]=v.toLowerCase(); break;
      case 'range': out[f.key]=Math.round(num(v,out[f.key],f.min,f.max)); break;
      case 'check': out[f.key]=v?1:0; break;
      case 'page': out[f.key]=Math.round(num(v,0,0,9999)); break;
      case 'sel': if(f.opts.some(o=>o[0]===v)) out[f.key]=v; break;
      case 'ref': out[f.key]=typeof v==='string'&&REF.test(v)?v:''; break;
    }
  });
  return out;
}
function parseUi(str){
  if(!str) return [];
  let a; try{ a=JSON.parse(str); }catch(e){ return []; }
  if(!Array.isArray(a)) return [];
  return a.slice(0,MAX_ITEMS).map(normItem).filter(Boolean);
}
const getItems=el=>parseUi(el&&el.dataset?el.dataset.bbUi:'');
function setItems(el,list){ if(list.length) el.dataset.bbUi=JSON.stringify(list.slice(0,MAX_ITEMS)); else delete el.dataset.bbUi; }

/* ------------------------------------------------------------------ disegno di un elemento (presentazione e anteprima) */
const POS={c:['50%','50%','-50%','-50%'],t:['50%','4%','-50%','0'],b:['50%',null,'-50%','0'],l:['4%','50%','0','-50%'],r:[null,'50%','0','-50%'],
  tl:['4%','4%','0','0'],tr:[null,'4%','0','0'],bl:['4%',null,'0','0'],br:[null,null,'0','0']};
function place(e,pos){
  const p=POS[pos]||POS.c; // [sinistra, alto, spostaX, spostaY]; null = ancorato dal lato opposto
  e.style.position='absolute';
  if(p[0]===null) e.style.right='4%'; else e.style.left=p[0];
  if(p[1]===null) e.style.bottom='4%'; else e.style.top=p[1];
  e.style.transform='translate('+p[2]+','+p[3]+')';
}
function styleBox(e,it){
  e.style.background=it.bg; e.style.color=it.tc; e.style.border=it.bw+'px solid '+it.bc; e.style.borderRadius=it.r+'px';
  e.style.fontSize=it.fs+'px';
}
/** Pulsante dell'elemento (se ha un testo). Porta con sé cosa fare: chiudere e, se serve, andare a una pagina. */
function mkBtn(it,owner){
  if(!it.ok) return null;
  const b=document.createElement('button'); b.type='button'; b.className='bb-ui-ok'; b.textContent=it.ok; b.dataset.bbClose=owner; b.dataset.bbWhen=it.w;
  if(it.act==='goto'&&it.go>0){ b.dataset.bbGo=String(it.go); b.dataset.bbTr=it.tr; }
  b.style.background=it.bc; b.style.color=B().inkOn(it.bc); b.style.borderRadius=Math.min(it.r,16)+'px';
  return b;
}
/** Crea l'elemento grafico. owner = id del bottone (per la chiusura); preview = nell'anteprima del pannello (senza posizione). */
function buildItem(it,owner,preview){
  const frag=document.createDocumentFragment();
  if(it.k==='dialog'){
    if(it.dim&&!preview){ const dim=document.createElement('div'); dim.className='bb-ui-dim'; dim.dataset.bbClose=owner; dim.dataset.bbWhen=it.w; frag.appendChild(dim); }
    const d=document.createElement('div'); d.className='bb-ui-dlg'; d.setAttribute('role','dialog'); d.setAttribute('aria-label',it.t||'Finestra');
    styleBox(d,it);
    if(it.t){ const h=document.createElement('div'); h.className='bb-ui-title'; h.textContent=it.t; d.appendChild(h); }
    if(it.x){ const p=document.createElement('div'); p.className='bb-ui-body'; p.textContent=it.x; d.appendChild(p); }
    const ob=mkBtn(it,owner); if(ob) d.appendChild(ob);
    if(!preview){ d.style.width=it.wd+'%'; place(d,it.pos); }
    frag.appendChild(d);
  }else if(it.k==='alert'){
    const a=document.createElement('div'); a.className='bb-ui-alert'; a.setAttribute('role','alert'); styleBox(a,it);
    const at=document.createElement('span'); at.textContent=it.x; a.appendChild(at);
    const ab=mkBtn(it,owner); if(ab){ a.classList.add('has-btn'); a.appendChild(ab); }
    if(!preview){ a.style.width=it.wd+'%'; place(a,it.pos==='b'?'b':'t'); }
    frag.appendChild(a);
  }else if(it.k==='popup'){
    const p=document.createElement('div'); p.className='bb-ui-popup'; p.setAttribute('role','status'); styleBox(p,it);
    const pt=document.createElement('span'); pt.textContent=it.x; p.appendChild(pt);
    const pb=mkBtn(it,owner); if(pb){ p.classList.add('has-btn'); p.appendChild(pb); }
    if(!preview){ p.style.position='absolute'; p.style.width=it.wd+'px'; p.dataset.side=it.side; }
    frag.appendChild(p);
  }
  return frag;
}
/** Il popup sta accanto al bottone ma sempre dentro la pagina: se da un lato non c'è posto si prova quello opposto. */
function placePopup(p,btn,page){
  const pw=page.offsetWidth, ph=page.offsetHeight, w=p.offsetWidth, h=p.offsetHeight, gap=10;
  const bx=btn.offsetLeft, by=btn.offsetTop, bw=btn.offsetWidth, bh=btn.offsetHeight;
  const spot=side=>side==='up'?[bx+bw/2-w/2,by-h-gap]:side==='down'?[bx+bw/2-w/2,by+bh+gap]:side==='left'?[bx-w-gap,by+bh/2-h/2]:[bx+bw+gap,by+bh/2-h/2];
  const fits=([x,y])=>x>=4&&y>=4&&x+w<=pw-4&&y+h<=ph-4;
  const opp={up:'down',down:'up',left:'right',right:'left'};
  let side=p.dataset.side, pos=spot(side);
  if(!fits(pos)&&fits(spot(opp[side]))) pos=spot(opp[side]);
  p.style.left=Math.round(Math.max(4,Math.min(pos[0],pw-w-4)))+'px'; p.style.top=Math.round(Math.max(4,Math.min(pos[1],ph-h-4)))+'px';
}

/* ------------------------------------------------------------------ presentazione */
const runtime=new Map();        // id del bottone -> 'on' | 'off' (vale finché dura la presentazione)
const isToggle=b=>B().isToggle(b);
const stateOf=b=>{ const id=b.dataset.bbId; return id&&runtime.has(id)?runtime.get(id):(b.dataset.bbState==='off'?'off':'on'); };
function resetRuntime(){ runtime.clear(); }
function findRef(slide,ref){ return ref&&REF.test(ref)?slide.querySelector('[data-bb-eid="'+ref+'"]'):null; }
/** Ridisegna lo strato degli elementi di una pagina secondo lo stato di tutti i suoi bottoni a 2 stati. */
function rebuild(slide){
  slide.querySelectorAll(':scope>.bb-ui-layer').forEach(n=>n.remove());
  const layer=document.createElement('div'); layer.className='bb-ui-layer bb-no-i18n'; slide.appendChild(layer);
  const popups=[];
  slide.querySelectorAll('.bb-cbtn').forEach(b=>{
    if(!isToggle(b)) return;
    const st=b.dataset.bbCur||stateOf(b), id=b.dataset.bbId||'';
    getItems(b).forEach(it=>{
      const show=it.w===st;
      if(it.k==='el'){ const t=findRef(slide,it.ref); if(t&&t!==b) t.style.visibility=show?'':'hidden'; return; }
      if(!show) return;
      const frag=buildItem(it,id,false), pop=it.k==='popup'?frag.firstChild:null;
      layer.appendChild(frag); if(pop) popups.push([pop,b]);
    });
  });
  popups.forEach(([p,b])=>placePopup(p,b,slide));
}
/** Chiamata da present.js dopo aver messo una pagina in scena: applica lo stato ai bottoni e disegna gli elementi. */
function setupSlide(slide){
  slide.querySelectorAll('.bb-cbtn').forEach(b=>{ if(isToggle(b)){ b.dataset.bbCur=stateOf(b); B().render(b); } });
  rebuild(slide);
}
function setState(btn,st){
  const id=btn.dataset.bbId; if(id) runtime.set(id,st);
  btn.dataset.bbCur=st; B().render(btn);
  const slide=btn.closest('.bb-page'); if(slide) rebuild(slide);
}
/** Clic nella presentazione. Restituisce true se l'ha gestito (accendere/spegnere, chiudere una finestra). */
function onPresentClick(e){
  const c=e.target.closest&&e.target.closest('[data-bb-close]');
  if(c){
    const slide=c.closest('.bb-page'), id=c.dataset.bbClose, btn=slide&&id?slide.querySelector('.bb-cbtn[data-bb-id="'+id+'"]'):null;
    // chiudere = portare il bottone nello stato opposto a quello in cui questo elemento è visibile
    if(btn) setState(btn,c.dataset.bbWhen==='off'?'on':'off');
    // «Chiudi e vai alla pagina N»: solo se la pagina esiste davvero, altrimenti si limita a chiudere
    const go=parseInt(c.dataset.bbGo,10);
    if(go>0&&B().validTarget(go)&&BB.Present&&BB.Present.open) BB.Present.show(go-1,{trans:c.dataset.bbTr});
    return true;
  }
  const btn=e.target.closest&&e.target.closest('.bb-cbtn');
  if(btn&&isToggle(btn)){ setState(btn,(btn.dataset.bbCur||stateOf(btn))==='on'?'off':'on'); return true; }
  return false;
}

/* ------------------------------------------------------------------ editor nel pannello del bottone */
let host=null, el=null, sel=0, cands=[];
const pageOf=b=>State.pages.find(p=>p.content.contains(b));
function candidates(btn){
  const p=pageOf(btn); if(!p) return [];
  const out=[]; let ni=0,nb=0,nt=0;
  p.content.querySelectorAll('img,.bb-cbtn,table').forEach(t=>{
    if(t===btn) return;
    if(t.tagName==='IMG'){ ni++; out.push({t,label:'Immagine '+ni}); }
    else if(t.classList.contains('bb-cbtn')){ nb++; out.push({t,label:'Bottone '+nb+': '+(B().read(t).text.replace(/\s+/g,' ').slice(0,18)||'senza testo')}); }
    else{ nt++; out.push({t,label:'Tabella '+nt}); }
  });
  return out;
}
/** Etichetta nella lista: il tipo (tradotto con l'interfaccia) e, a parte, il testo scritto dall'utente (che non si traduce). */
function labelHtml(it){
  const extra=it.k==='dialog'?it.t:(it.k==='alert'||it.k==='popup')?it.x:'', one=extra.replace(/\s+/g,' ');
  return '<span>'+escapeHtml(KIND_LABEL[it.k])+'</span>'+(one?'<span>: </span><span class="bb-no-i18n">'+escapeHtml(one.length>26?one.slice(0,25)+'…':one)+'</span>':'')+(it.w==='off'?' <span>(da spento)</span>':'');
}
function save(list){ setItems(el,list); B().touch(); }
function refresh(){ drawList(); drawEdit(); }
function mount(){
  if(host) return;
  const h=document.getElementById('bb-bt-ui-host'); if(!h) return;
  host=h;
  host.innerHTML=
   '<div class="bb-bt-sec">Elementi mostrati o nascosti</div>'+
   '<div class="bb-hint">Ogni elemento compare quando il bottone è acceso o spento, come scegli. L\'ordine della lista è l\'ordine con cui si sovrappongono.</div>'+
   '<ul class="bb-ui-list" id="bb-ui-list"></ul>'+
   '<div class="bb-ui-add"><button type="button" class="bb-mini-btn" data-add="dialog">+ Finestra</button><button type="button" class="bb-mini-btn" data-add="alert">+ Avviso</button>'+
   '<button type="button" class="bb-mini-btn" data-add="popup">+ Popup</button><button type="button" class="bb-mini-btn" data-add="el">+ Elemento della pagina</button></div>'+
   '<div id="bb-ui-edit"></div>'+
   '<div class="bb-bt-row bb-bt-actions"><button type="button" class="bb-mini-btn" id="bb-ui-try" title="Apre la presentazione da questa pagina">Prova nella presentazione</button></div>';
  host.addEventListener('click',e=>{
    const add=e.target.closest('[data-add]');
    if(add&&el){ const list=getItems(el); if(list.length>=MAX_ITEMS){ BB.toast('Al massimo '+MAX_ITEMS+' elementi per bottone','warn'); return; }
      list.push(Object.assign({},DEF[add.dataset.add])); sel=list.length-1; save(list); refresh(); return; }
    const act=e.target.closest('[data-act]');
    if(act&&el){
      const i=+act.closest('li').dataset.i, list=getItems(el);
      if(act.dataset.act==='del'){ list.splice(i,1); sel=Math.max(0,Math.min(sel,list.length-1)); }
      else if(act.dataset.act==='up'&&i>0){ [list[i-1],list[i]]=[list[i],list[i-1]]; sel=i-1; }
      else if(act.dataset.act==='down'&&i<list.length-1){ [list[i+1],list[i]]=[list[i],list[i+1]]; sel=i+1; }
      save(list); refresh(); return;
    }
    const pick=e.target.closest('[data-pick]');
    if(pick){ sel=+pick.dataset.pick; refresh(); return; }
    if(e.target.id==='bb-ui-try'&&el){ const pi=State.pages.findIndex(p=>p.content.contains(el)); if(BB.Present) BB.Present.start(Math.max(0,pi)); }
  });
  host.addEventListener('input',onField); host.addEventListener('change',onField);
}
function onField(e){
  const inp=e.target.closest&&e.target.closest('[data-key]'); if(!inp||!el) return;
  const list=getItems(el), it=list[sel]; if(!it) return;
  const f=FIELDS[it.k].find(x=>x.key===inp.dataset.key); if(!f) return;
  if(f.type==='text'||f.type==='area'){
    const v=B().strip(inp.value,f.max,f.type==='text');
    if(v!==inp.value){ const p=Math.max(0,(inp.selectionStart||0)-(inp.value.length-v.length)); inp.value=v; try{ inp.setSelectionRange(p,p); }catch(x){} }
    it[f.key]=v;
  }
  else if(f.type==='page'){
    // la pagina vale solo se esiste davvero: altrimenti si tiene quella di prima e si spiega perché
    const raw=inp.value.trim(), n=raw===''?0:Number(raw), msg=host.querySelector('#bb-uif-gomsg'), tot=State.pages.length;
    if(raw===''||(Number.isInteger(n)&&n>=1&&n<=tot)){ it.go=n; inp.classList.remove('bad'); if(msg){ msg.textContent=n?'Al clic va alla pagina '+n+'.':'Scrivi il numero della pagina di destinazione.'; msg.classList.toggle('err',!n); } }
    else{ inp.classList.add('bad'); if(msg){ msg.textContent='La pagina '+raw+' non esiste: il documento ha '+tot+(tot===1?' pagina.':' pagine.')+(it.go?' Resta la pagina '+it.go+'.':' Nessuna destinazione impostata.'); msg.classList.add('err'); } return; }
  }
  else if(f.type==='check') it[f.key]=inp.checked?1:0;
  else if(f.type==='range'){ it[f.key]=Math.round(num(inp.value,it[f.key],f.min,f.max)); const o=inp.parentNode.querySelector('output'); if(o) o.textContent=it[f.key]+' '+f.unit; }
  else if(f.type==='ref'){
    const c=cands[+inp.value]; if(c){ if(!c.t.dataset.bbEid||!REF.test(c.t.dataset.bbEid)) c.t.dataset.bbEid=B().newId(); it.ref=c.t.dataset.bbEid; } else it.ref='';
  }
  else{
    it[f.key]=inp.value;
    if(it.k==='alert'&&f.key==='kind'){ const c=ALERT_COL[it.kind]; if(c){ it.bg=c[0]; it.tc=c[1]; it.bc=c[2]; } list[sel]=normItem(it); setItems(el,list); B().touch(); refresh(); return; }
  }
  list[sel]=normItem(it)||it; save(list); syncDeps(list[sel]);
  const li=host.querySelector('#bb-ui-list li[data-i="'+sel+'"] .bb-ui-pick'); if(li) li.innerHTML=labelHtml(list[sel]);
  drawPreview(list[sel]);
}
function drawList(){
  const ul=host.querySelector('#bb-ui-list'), list=getItems(el);
  if(sel>=list.length) sel=Math.max(0,list.length-1);
  ul.innerHTML=list.length?list.map((it,i)=>'<li data-i="'+i+'"'+(i===sel?' class="on"':'')+'><button type="button" class="bb-ui-pick" data-pick="'+i+'" title="Modifica">'+labelHtml(it)+'</button>'+
    '<button type="button" data-act="up" title="Sposta su" aria-label="Sposta su"'+(i===0?' disabled':'')+'>▲</button><button type="button" data-act="down" title="Sposta giù" aria-label="Sposta giù"'+(i===list.length-1?' disabled':'')+'>▼</button>'+
    '<button type="button" data-act="del" title="Rimuovi" aria-label="Rimuovi">✕</button></li>').join(''):'<li class="bb-ui-none">Nessun elemento: aggiungine uno.</li>';
}
function drawEdit(){
  const box=host.querySelector('#bb-ui-edit'), list=getItems(el), it=list[sel];
  if(!it){ box.innerHTML=''; return; }
  cands=it.k==='el'?candidates(el):[];
  const rows=FIELDS[it.k].map(f=>{
    const html=fieldHtml(f,it);
    return f.dep?'<div class="bb-ui-dep" data-dep="'+f.dep+'">'+html+'</div>':html;
  }).join('');
  box.innerHTML='<div class="bb-bt-sec">'+escapeHtml(KIND_LABEL[it.k])+'</div>'+(it.k==='el'?'':'<div class="bb-ui-prevwrap"><div class="bb-ui-prev bb-no-i18n" id="bb-ui-prev"></div></div>')+rows;
  syncDeps(it); drawPreview(it);
}
/** Le righe del pulsante compaiono solo quando servono: azione se c'è un testo, pagina e transizione se l'azione è «vai alla pagina». */
function syncDeps(it){
  if(!host||!it) return;
  host.querySelectorAll('.bb-ui-dep').forEach(r=>{
    const d=r.dataset.dep; r.style.display=(d==='btn'?!!it.ok:(!!it.ok&&it.act==='goto'))?'':'none';
  });
}
function fieldHtml(f,it){
    const id='bb-uif-'+f.key, L='<label for="'+id+'">'+escapeHtml(f.label)+'</label>';
    switch(f.type){
      case 'page': {
        const tot=State.pages.length, bad=it.go&&(it.go<1||it.go>tot);
        return '<div class="bb-bt-row">'+L+'<input type="number" id="'+id+'" data-key="'+f.key+'" min="1" max="'+tot+'" step="1" inputmode="numeric" value="'+(it.go||'')+'"'+(bad?' class="bad"':'')+'><span class="bb-small">di '+tot+'</span></div>'+
          '<div class="bb-hint'+(!it.go||bad?' err':'')+'" id="bb-uif-gomsg" role="status">'+(bad?escapeHtml('La pagina '+it.go+' non esiste più: il pulsante si limita a chiudere.'):it.go?escapeHtml('Al clic va alla pagina '+it.go+'.'):'Scrivi il numero della pagina di destinazione.')+'</div>';
      }
      case 'text': return '<div class="bb-bt-row">'+L+'<input type="text" id="'+id+'" data-key="'+f.key+'" maxlength="'+f.max+'" value="'+escapeHtml(it[f.key])+'"></div>';
      case 'area': return '<div class="bb-ui-area">'+L+'<textarea id="'+id+'" data-key="'+f.key+'" rows="3" maxlength="'+f.max+'">'+escapeHtml(it[f.key])+'</textarea></div>';
      case 'color': return '<div class="bb-bt-row">'+L+'<input type="color" id="'+id+'" data-key="'+f.key+'" value="'+it[f.key]+'"></div>';
      case 'range': return '<div class="bb-bt-row">'+L+'<input type="range" id="'+id+'" data-key="'+f.key+'" min="'+f.min+'" max="'+f.max+'" step="1" value="'+it[f.key]+'"><output>'+it[f.key]+' '+f.unit+'</output></div>';
      case 'check': return '<div class="bb-bt-row bb-bt-checks"><label><input type="checkbox" id="'+id+'" data-key="'+f.key+'"'+(it[f.key]?' checked':'')+'> '+escapeHtml(f.label)+'</label></div>';
      case 'sel': return '<div class="bb-bt-row">'+L+'<select id="'+id+'" class="bb-select" data-key="'+f.key+'">'+BBUI.options(f.opts,it[f.key])+'</select></div>';
      case 'ref': {
        const cur=cands.findIndex(c=>c.t.dataset.bbEid===it.ref);
        let o='<option value="-1">— scegli —</option>'+cands.map((c,i)=>'<option value="'+i+'"'+(i===cur?' selected':'')+'>'+escapeHtml(c.label)+'</option>').join('');
        const note=it.ref&&cur<0?'<div class="bb-hint err">L\'elemento collegato non si trova più in questa pagina.</div>':(!cands.length?'<div class="bb-hint">In questa pagina non ci sono immagini, tabelle o altri bottoni da collegare.</div>':'');
        return '<div class="bb-bt-row">'+L+'<select id="'+id+'" class="bb-select" data-key="'+f.key+'">'+o+'</select></div>'+note;
      }
    }
    return '';
}
function drawPreview(it){
  const p=host&&host.querySelector('#bb-ui-prev'); if(!p||!it||it.k==='el') return;
  // anteprima in scala ridotta: la barra laterale è stretta, la pagina vera molto più larga
  const small=Object.assign({},it,{fs:Math.max(7,Math.round(it.fs*0.5)),bw:Math.min(it.bw,4),r:Math.round(it.r*0.6)});
  p.textContent=''; p.appendChild(buildItem(small,'',true));
}
function setButton(btn){
  mount(); if(!host) return;
  el=btn&&isToggle(btn)?btn:null;
  host.hidden=!el;
  if(!el){ host.querySelector('#bb-ui-list').innerHTML=''; host.querySelector('#bb-ui-edit').innerHTML=''; return; }
  sel=0; refresh();
}
BB.ButtonUI={normItem,parseUi,getItems,setItems,buildItem,setButton,setupSlide,onPresentClick,resetRuntime,KINDS:KIND_LABEL,DEF,MAX_ITEMS,get runtime(){ return runtime; }};
})();
