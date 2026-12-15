/* Componente "Bottone": un oggetto libero sulla pagina (si sposta, anche tra le pagine, si ruota e si ridimensiona come
   un'immagine) con forma, sfondo, bordo e testo personalizzabili. Nella sezione "Logica" può portare a un'altra pagina:
   il clic funziona nella modalità presentazione (modules/present.js) e con Ctrl+clic nell'editor.
   Un bottone può anche essere "a 2 stati" (acceso/spento): invece di cambiare pagina mostra o nasconde elementi della
   pagina (finestre, avvisi, popup, immagini…) nella presentazione; vedi modules/button-ui.js.
   Si salva nel documento come semplice HTML (div con classi bb-* e attributi data-bb-*), quindi finisce nel .blab,
   nella cronologia, nelle miniature e nel PDF senza codice speciale. */
(function(){
'use strict';
const {State,Pages,Media,toast,escapeHtml}=BB;
const $=s=>document.querySelector(s);

const SHAPES=[
  ['rect','Rettangolo'],['round','Arrotondato'],['pill','Pillola'],['square','Quadrato'],['circle','Cerchio'],['ellipse','Ellisse'],
  ['trapezoid','Trapezio'],['parallelogram','Parallelogramma'],['diamond','Rombo'],['hexagon','Esagono'],['triangle','Triangolo'],
  ['arrow','Freccia'],['star','Stella'],['bubble','Nuvoletta'],['cloud','Nuvola']
];
const IDS=SHAPES.map(s=>s[0]);
/** Margini del testo dentro la forma (frazioni di alto, destra, basso, sinistra): il testo sta sempre nella parte utile. */
const PAD={rect:[.06,.06,.06,.06],square:[.06,.06,.06,.06],round:[.1,.1,.1,.1],pill:[.08,.2,.08,.2],ellipse:[.15,.15,.15,.15],circle:[.15,.15,.15,.15],
  trapezoid:[.06,.2,.06,.2],parallelogram:[.06,.2,.06,.2],diamond:[.25,.25,.25,.25],hexagon:[.08,.16,.08,.16],triangle:[.46,.25,.06,.25],
  arrow:[.27,.34,.27,.06],star:[.38,.3,.3,.3],bubble:[.1,.1,.3,.1],cloud:[.2,.17,.2,.17]};
const DEF={shape:'round',fill:'#2563eb',bc:'#1e3a8a',bw:3,tc:'#ffffff',tsz:44,auto:1,font:'',bold:1,italic:0,tsc:'#000000',tsw:0,goto:0,text:'Bottone',w:220,h:70,mode:'click',state:'on',trans:'auto',ofill:'',obc:'',otc:'',otext:''};
const TRANS=[['auto','Come la presentazione'],['none','Nessuna'],['slide','Scorrimento'],['slideup','Scorrimento verticale'],['fade','Dissolvenza'],['zoom','Zoom']];
const TRANS_IDS=TRANS.map(t=>t[0]);
const newId=()=>Math.random().toString(36).slice(2,10).padEnd(8,'0');
const COL=/^#[0-9a-f]{6}$/i, FONT=/^[\w .\-À-ſ]{1,60}$/;
const num=(v,d,lo,hi)=>{ const x=parseFloat(v); return isFinite(x)?Math.min(hi,Math.max(lo,x)):d; };
const f=n=>Math.round(n*100)/100;
/** Pulizia dei testi scritti dall'utente: via caratteri di controllo, invisibili, di direzione e simboli strani (emoji, frecce,
    < > …). Restano lettere, cifre, punteggiatura e pochi simboli d'uso comune. I testi si mostrano sempre come testo semplice. */
const OK_SYM='+=$€£¥°×÷±~|^';
const STRANGE=new RegExp('[^\\p{L}\\p{N}\\p{M}\\p{P}\\p{Zs}\\n'+OK_SYM.replace(/[\^\]\\-]/g,'\\$&')+']','gu');
function strip(s,max,single){
  s=String(s==null?'':s).replace(/\r\n?/g,'\n').replace(STRANGE,'').replace(/\p{Zs}/gu,' ').replace(/(\p{M}{3})\p{M}+/gu,'$1');
  if(single) s=s.replace(/\n+/g,' ');
  return Array.from(s).slice(0,max||200).join('');
}
const clean=(s,max,single)=>strip(s,max,single).replace(/ {2,}/g,' ').replace(/\n{3,}/g,'\n\n').replace(/^[ \n]+|[ \n]+$/g,'');
/** Colori dell'aspetto "spento": automatico (sfondo e bordo schiariti, testo leggibile) salvo quelli scelti a mano. */
const rgb=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16));
const hex=a=>'#'+a.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{ const A=rgb(a),B=rgb(b); return hex(A.map((v,i)=>v*(1-t)+B[i]*t)); };
const lum=h=>{ const [r,g,b]=rgb(h); return (0.299*r+0.587*g+0.114*b)/255; };
const inkOn=h=>lum(h)>0.55?'#111827':'#ffffff';
function offAuto(c){ const fill=mix(c.fill,'#d1d5db',.78), bc=mix(c.bc,'#9ca3af',.7); return {fill,bc,tc:lum(fill)>0.55?'#4b5563':'#e5e7eb'}; }
function offColors(c){ const a=offAuto(c); return {fill:c.ofill||a.fill,bc:c.obc||a.bc,tc:c.otc||a.tc}; }

/* ------------------------------------------------------------------ forme (tracciati in px per clip-path:path) */
const poly=pts=>'M'+pts.map(p=>f(p[0])+' '+f(p[1])).join('L')+'Z';
function rr(w,h,r){ r=Math.max(0,Math.min(r,w/2,h/2)); const R=f(r);
  return 'M'+R+' 0H'+f(w-r)+'A'+R+' '+R+' 0 0 1 '+f(w)+' '+R+'V'+f(h-r)+'A'+R+' '+R+' 0 0 1 '+f(w-r)+' '+f(h)+'H'+R+'A'+R+' '+R+' 0 0 1 0 '+f(h-r)+'V'+R+'A'+R+' '+R+' 0 0 1 '+R+' 0Z'; }
function ell(w,h){ return 'M0 '+f(h/2)+'A'+f(w/2)+' '+f(h/2)+' 0 1 0 '+f(w)+' '+f(h/2)+'A'+f(w/2)+' '+f(h/2)+' 0 1 0 0 '+f(h/2)+'Z'; }
function star(w,h){
  const ry=h/1.81, rx=(w/2)/0.951, cx=w/2, cy=ry, pts=[];
  for(let k=0;k<10;k++){ const a=(-90+k*36)*Math.PI/180, r=k%2?0.45:1; pts.push([cx+rx*r*Math.cos(a),cy+ry*r*Math.sin(a)]); }
  return poly(pts);
}
function bubble(w,h){
  const bh=h*0.78, r=Math.min(w,bh)*0.25, R=f(r), tx1=w*0.2, tx2=w*0.38, tip=w*0.1;
  return 'M'+R+' 0H'+f(w-r)+'A'+R+' '+R+' 0 0 1 '+f(w)+' '+R+'V'+f(bh-r)+'A'+R+' '+R+' 0 0 1 '+f(w-r)+' '+f(bh)+'H'+f(tx2)+'L'+f(tip)+' '+f(h)+'L'+f(tx1)+' '+f(bh)+'H'+R+'A'+R+' '+R+' 0 0 1 0 '+f(bh-r)+'V'+R+'A'+R+' '+R+' 0 0 1 '+R+' 0Z';
}
function cloud(w,h){
  const N=9, rx=w/2*0.76, ry=h/2*0.72, cx=w/2, cy=h/2, P=[];
  for(let k=0;k<N;k++){ const a=-Math.PI/2+k*2*Math.PI/N; P.push([cx+rx*Math.cos(a),cy+ry*Math.sin(a)]); }
  let d='M'+f(P[0][0])+' '+f(P[0][1]);
  for(let k=1;k<=N;k++){ const a=P[k-1], b=P[k%N], c=Math.hypot(b[0]-a[0],b[1]-a[1]), r=f(c*0.62); d+='A'+r+' '+r+' 0 0 1 '+f(b[0])+' '+f(b[1]); }
  return d+'Z';
}
function pathFor(shape,w,h){
  w=Math.max(2,w); h=Math.max(2,h);
  switch(shape){
    case 'rect': case 'square': return 'M0 0H'+f(w)+'V'+f(h)+'H0Z';
    case 'round': return rr(w,h,Math.min(w,h)*0.22);
    case 'pill': return rr(w,h,Math.min(w,h)/2);
    case 'ellipse': case 'circle': return ell(w,h);
    case 'trapezoid': return poly([[w*.18,0],[w*.82,0],[w,h],[0,h]]);
    case 'parallelogram': return poly([[w*.2,0],[w,0],[w*.8,h],[0,h]]);
    case 'diamond': return poly([[w/2,0],[w,h/2],[w/2,h],[0,h/2]]);
    case 'hexagon': return poly([[w*.25,0],[w*.75,0],[w,h/2],[w*.75,h],[w*.25,h],[0,h/2]]);
    case 'triangle': return poly([[w/2,0],[w,h],[0,h]]);
    case 'arrow': return poly([[0,h*.25],[w*.62,h*.25],[w*.62,0],[w,h/2],[w*.62,h],[w*.62,h*.75],[0,h*.75]]);
    case 'star': return star(w,h);
    case 'bubble': return bubble(w,h);
    case 'cloud': return cloud(w,h);
    default: return rr(w,h,Math.min(w,h)*0.22);
  }
}

/* ------------------------------------------------------------------ lettura / scrittura della configurazione */
const isBtn=o=>!!o&&o.classList&&o.classList.contains('bb-cbtn');
function read(el){
  const d=el.dataset, tx=el.querySelector('.bb-cbtn-tx');
  const goto=parseInt(d.bbGoto,10);
  return {
    shape:IDS.includes(d.bbShape)?d.bbShape:DEF.shape,
    fill:COL.test(d.bbFill||'')?d.bbFill:DEF.fill, bc:COL.test(d.bbBc||'')?d.bbBc:DEF.bc, bw:num(d.bbBw,DEF.bw,0,24),
    tc:COL.test(d.bbTc||'')?d.bbTc:DEF.tc, tsz:num(d.bbTsz,DEF.tsz,6,200), auto:d.bbAuto==='0'?0:1,
    font:FONT.test(d.bbFont||'')?d.bbFont:'', bold:d.bbBold==='0'?0:1, italic:d.bbItalic==='1'?1:0,
    tsc:COL.test(d.bbTsc||'')?d.bbTsc:DEF.tsc, tsw:num(d.bbTsw,0,0,6), goto:goto>0?goto:0,
    mode:d.bbMode==='toggle'?'toggle':'click', state:d.bbState==='off'?'off':'on', id:/^[a-z0-9]{4,12}$/i.test(d.bbId||'')?d.bbId:'',
    trans:TRANS_IDS.includes(d.bbTrans)?d.bbTrans:'auto',
    ofill:COL.test(d.bbOfill||'')?d.bbOfill:'', obc:COL.test(d.bbObc||'')?d.bbObc:'', otc:COL.test(d.bbOtc||'')?d.bbOtc:'',
    otext:clean(d.bbOtext||'',60,true),
    text:d.bbText!==undefined?strip(d.bbText,200):(tx?strip(tx.textContent,200):DEF.text)
  };
}
function write(el,c){
  const d=el.dataset;
  d.bbBtn='1'; d.bbShape=c.shape; d.bbFill=c.fill; d.bbBc=c.bc; d.bbBw=String(c.bw); d.bbTc=c.tc; d.bbTsz=String(c.tsz);
  d.bbAuto=c.auto?'1':'0'; d.bbBold=c.bold?'1':'0'; d.bbItalic=c.italic?'1':'0'; d.bbTsc=c.tsc; d.bbTsw=String(c.tsw);
  if(c.font) d.bbFont=c.font; else delete d.bbFont;
  if(c.goto>0&&c.mode!=='toggle') d.bbGoto=String(c.goto); else delete d.bbGoto;
  if(c.mode==='toggle'){ d.bbMode='toggle'; d.bbId=c.id||newId(); } else delete d.bbMode;
  if(c.state==='off') d.bbState='off'; else delete d.bbState;
  if(c.trans&&c.trans!=='auto') d.bbTrans=c.trans; else delete d.bbTrans;
  [['bbOfill',c.ofill],['bbObc',c.obc],['bbOtc',c.otc],['bbOtext',c.otext]].forEach(([k,v])=>{ if(v) d[k]=v; else delete d[k]; });
  d.bbText=c.text;
}
/** Una pagina di destinazione vale solo se esiste davvero nel documento (intero tra 1 e il numero di pagine). */
const validTarget=n=>Number.isInteger(n)&&n>=1&&n<=State.pages.length;

function ensureDom(el){
  let shape=el.querySelector(':scope>.bb-cbtn-shape');
  if(!shape){ el.textContent=''; shape=document.createElement('div'); shape.className='bb-cbtn-shape'; el.appendChild(shape); }
  let inner=shape.querySelector(':scope>.bb-cbtn-in');
  if(!inner){ inner=document.createElement('div'); inner.className='bb-cbtn-in'; shape.appendChild(inner); }
  let t=inner.querySelector(':scope>.bb-cbtn-t');
  if(!t){ t=document.createElement('div'); t.className='bb-cbtn-t'; inner.appendChild(t); }
  let tx=t.querySelector(':scope>.bb-cbtn-tx');
  if(!tx){ tx=document.createElement('span'); tx.className='bb-cbtn-tx'; t.appendChild(tx); }
  return {shape,inner,t,tx};
}

/** Il testo prende la dimensione più grande che sta nel riquadro utile della forma (mai fuori dai bordi). */
function fitText(el,c,tx,t){
  tx.style.overflowWrap='normal'; tx.style.wordBreak='normal';
  // scrollWidth e' un intero arrotondato per difetto: una parola larga 36,4 px in 36 px risultava "dentro". Si tiene 1 px di margine.
  const fits=()=>tx.offsetHeight<=t.clientHeight+0.5 && tx.scrollWidth<=t.clientWidth-1;
  let sz;
  if(!c.auto){ sz=c.tsz; tx.style.fontSize=sz+'px'; }
  else{
    let lo=5, hi=Math.max(6,c.tsz);
    tx.style.fontSize=hi+'px';
    if(fits()) sz=hi;
    else{ for(let i=0;i<10;i++){ const mid=(lo+hi)/2; tx.style.fontSize=mid+'px'; if(fits()) lo=mid; else hi=mid; } sz=Math.floor(lo*2)/2; tx.style.fontSize=sz+'px'; }
  }
  tx.style.overflowWrap='anywhere';        // ultima rete: una parola lunghissima va a capo invece di uscire
  // con l'a capo "ovunque" le righe possono diventare di piu': se serve si scende ancora di mezzo punto
  if(c.auto){ let g=0; while(g++<40 && sz>5 && tx.offsetHeight>t.clientHeight+0.5){ sz-=0.5; tx.style.fontSize=sz+'px'; } }
}

function render(el){
  if(!isBtn(el)) return;
  const c=read(el), {shape,inner,t,tx}=ensureDom(el);
  write(el,c);
  const tg=c.mode==='toggle', st=tg&&(el.dataset.bbCur||c.state)==='off'?'off':'on';
  const col=st==='off'?offColors(c):{fill:c.fill,bc:c.bc,tc:c.tc};
  const shown=st==='off'&&c.otext?c.otext:c.text;
  el.setAttribute('contenteditable','false');
  el.style.position='absolute';
  const w=Math.max(8,el.offsetWidth||DEF.w), h=Math.max(8,el.offsetHeight||DEF.h);
  const B=Math.max(0,Math.min(c.bw,Math.floor(Math.min(w,h)/2)-1));
  shape.style.background=col.bc; shape.style.clipPath="path('"+pathFor(c.shape,w,h)+"')";
  const iw=Math.max(2,w-2*B), ih=Math.max(2,h-2*B);
  inner.style.left=B+'px'; inner.style.top=B+'px'; inner.style.width=iw+'px'; inner.style.height=ih+'px';
  inner.style.background=col.fill; inner.style.clipPath="path('"+pathFor(c.shape,iw,ih)+"')";
  const p=PAD[c.shape]||PAD.rect;
  t.style.left=f(p[3]*iw)+'px'; t.style.top=f(p[0]*ih)+'px';
  t.style.width=Math.max(2,f(iw*(1-p[1]-p[3])))+'px'; t.style.height=Math.max(2,f(ih*(1-p[0]-p[2])))+'px';
  if(shown!==tx.textContent) tx.textContent=shown;
  tx.style.color=col.tc; tx.style.fontWeight=c.bold?'700':'400'; tx.style.fontStyle=c.italic?'italic':'normal';
  tx.style.fontFamily=c.font?"'"+c.font+"',sans-serif":'inherit';
  tx.style.webkitTextStroke=c.tsw>0?(c.tsw*2)+'px '+c.tsc:'0';
  tx.style.paintOrder='stroke fill';
  fitText(el,c,tx,t);
  el.classList.toggle('bb-cbtn-go',!tg&&validTarget(c.goto));
  el.classList.toggle('bb-cbtn-tg',tg); el.classList.toggle('bb-cbtn-off',st==='off');
  if(tg){ el.setAttribute('role','button'); el.setAttribute('aria-pressed',st==='on'?'true':'false'); el.title='Bottone a 2 stati: '+(st==='on'?'acceso':'spento'); }
  else{ el.removeAttribute('role'); el.removeAttribute('aria-pressed'); el.title=c.goto?(validTarget(c.goto)?'Porta alla pagina '+c.goto:'La pagina '+c.goto+' non esiste'):''; }
}
/** Gli identificativi (bottoni a 2 stati ed elementi collegati) devono essere unici: una pagina o un bottone copiati li duplicano. */
function dedupeIds(){
  const seen=new Set();
  State.pages.forEach(p=>p.content.querySelectorAll('[data-bb-id],[data-bb-eid]').forEach(e=>{
    ['bbId','bbEid'].forEach(k=>{ const v=e.dataset[k]; if(!v) return; if(seen.has(v)) e.dataset[k]=newId(); else seen.add(v); });
  }));
}
function renderAll(){ dedupeIds(); document.querySelectorAll('.bb-page-content .bb-cbtn').forEach(render); }

/* ------------------------------------------------------------------ inserimento */
function create(cfg){
  const el=document.createElement('div'); el.className='bb-cbtn';
  const c=Object.assign({},DEF,cfg||{});
  write(el,c); const {tx}=ensureDom(el); tx.textContent=c.text;
  el.style.position='absolute'; el.style.width=c.w+'px'; el.style.height=c.h+'px';
  return el;
}
function insert(){
  const pg=State.pages[State.active]||State.pages[0], content=pg.content, el=create();
  const pw=pg.el.offsetWidth, ph=pg.el.offsetHeight;
  content.appendChild(el);
  // al centro della parte di pagina che si vede in questo momento
  const ar=document.getElementById('bb-editor-area').getBoundingClientRect(), pr=pg.el.getBoundingClientRect(), sc=Media._scale(pg.el);
  const vt=Math.max(pr.top,ar.top), vb=Math.min(pr.bottom,ar.bottom), cyv=vb>vt?(vt+vb)/2:pr.top+pr.height/2;
  el.style.left=Math.round((pw-DEF.w)/2)+'px'; el.style.top=Math.round(Math.max(0,Math.min(ph-DEF.h,(cyv-pr.top)/sc-DEF.h/2)))+'px';
  render(el);
  BB.History.snapshot(); BB.Autosave.mark(); BB.Stats.update();
  Media.select(el); openPanel(el);
  el.scrollIntoView({block:'nearest'});
  Media._positionToolbar(); Media._updateHandles();
  return el;
}
function duplicate(el){
  const c=el.cloneNode(true); c.classList.remove('bb-img-sel'); c.removeAttribute('data-bb-id'); delete c.dataset.bbCur;
  el.after(c);
  c.style.left=((parseFloat(el.style.left)||0)+22)+'px'; c.style.top=((parseFloat(el.style.top)||0)+22)+'px';
  Media._clampIn(c); render(c); Media._after(); Media.select(c);
}

/* ------------------------------------------------------------------ pannello nella barra laterale */
let card=null, cur=null, busy=false, keepOpen=false;
const g=id=>card.querySelector('#'+id);
function build(){
  if(card) return;
  const side=$('#bb-sidebar'); if(!side) return;
  card=document.createElement('div'); card.className='bb-side-card bb-bt-card'; card.id='bb-btn-card'; card.hidden=true;
  card.innerHTML=
   '<h3 class="bb-side-title"><span>Bottone</span><button type="button" class="bb-mini-btn" id="bb-bt-close" title="Chiudi il pannello" aria-label="Chiudi il pannello">✕</button></h3>'+
   '<div class="bb-bt-sec">Forma</div><div class="bb-bt-shapes" id="bb-bt-shapes">'+
     SHAPES.map(([id,n])=>{ const sq=id==='square'||id==='circle', pw=sq?22:34, ph=24; return '<button type="button" data-shape="'+id+'" title="'+escapeHtml(n)+'" aria-label="'+escapeHtml(n)+'"><svg viewBox="0 0 36 26" width="36" height="26"><path d="'+pathFor(id,pw,ph)+'" transform="translate('+(1+(34-pw)/2)+' 1)" fill="currentColor"/></svg></button>'; }).join('')+
   '</div>'+
   '<div class="bb-bt-sec">Sfondo e bordo</div>'+
   '<div class="bb-bt-row"><label for="bb-bt-fill">Sfondo</label><input type="color" id="bb-bt-fill"></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-bc">Colore bordo</label><input type="color" id="bb-bt-bc"></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-bw">Spessore bordo</label><input type="range" id="bb-bt-bw" min="0" max="24" step="1"><output id="bb-bt-bw-o"></output></div>'+
   '<div class="bb-bt-sec">Testo</div>'+
   '<textarea id="bb-bt-text" rows="2" maxlength="200" placeholder="Testo del bottone" aria-label="Testo del bottone"></textarea>'+
   '<div class="bb-bt-row"><label for="bb-bt-tc">Colore testo</label><input type="color" id="bb-bt-tc"></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-font">Font</label><select id="bb-bt-font" class="bb-select"></select></div>'+
   '<div class="bb-bt-row bb-bt-checks"><label><input type="checkbox" id="bb-bt-bold"> Grassetto</label><label><input type="checkbox" id="bb-bt-italic"> Corsivo</label></div>'+
   '<div class="bb-bt-row bb-bt-checks"><label title="La dimensione si adatta al bottone: il testo non esce mai dai bordi"><input type="checkbox" id="bb-bt-auto"> Adatta al bottone</label></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-tsz" id="bb-bt-tsz-l">Dimensione massima</label><input type="range" id="bb-bt-tsz" min="8" max="160" step="1"><output id="bb-bt-tsz-o"></output></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-tsc">Contorno testo</label><input type="color" id="bb-bt-tsc"></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-tsw">Spessore contorno</label><input type="range" id="bb-bt-tsw" min="0" max="6" step="0.5"><output id="bb-bt-tsw-o"></output></div>'+
   '<div class="bb-bt-sec">Logica</div>'+
   '<div class="bb-bt-row"><label for="bb-bt-mode">Tipo</label><select id="bb-bt-mode" class="bb-select"><option value="click">Normale</option><option value="toggle">2 stati (acceso / spento)</option></select></div>'+
   '<div id="bb-bt-normal">'+
   '<div class="bb-bt-row"><label for="bb-bt-act">Al clic</label><select id="bb-bt-act" class="bb-select"><option value="none">Nessuna azione</option><option value="goto">Vai alla pagina…</option></select></div>'+
   '<div class="bb-bt-row" id="bb-bt-gotorow"><label for="bb-bt-goto">Pagina</label><input type="number" id="bb-bt-goto" min="1" step="1" inputmode="numeric"><span id="bb-bt-of" class="bb-small"></span></div>'+
   '<div class="bb-bt-row" id="bb-bt-transrow"><label for="bb-bt-trans">Transizione</label><select id="bb-bt-trans" class="bb-select">'+TRANS.map(([v,l])=>'<option value="'+v+'">'+escapeHtml(l)+'</option>').join('')+'</select></div>'+
   '<div class="bb-hint" id="bb-bt-msg" role="status"></div>'+
   '<div class="bb-hint">Il clic funziona nella presentazione (F5) e con Ctrl+clic nell\'editor.</div>'+
   '</div>'+
   '<div id="bb-bt-toggle" hidden>'+
   '<div class="bb-bt-row"><label for="bb-bt-state">Stato iniziale</label><select id="bb-bt-state" class="bb-select"><option value="on">Acceso</option><option value="off">Spento</option></select></div>'+
   '<div class="bb-bt-row bb-bt-checks"><label title="Da spento il bottone si schiarisce da solo"><input type="checkbox" id="bb-bt-oauto"> Aspetto da spento automatico</label></div>'+
   '<div id="bb-bt-offlook">'+
   '<div class="bb-bt-row"><label for="bb-bt-ofill">Sfondo da spento</label><input type="color" id="bb-bt-ofill"></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-obc">Bordo da spento</label><input type="color" id="bb-bt-obc"></div>'+
   '<div class="bb-bt-row"><label for="bb-bt-otc">Testo da spento</label><input type="color" id="bb-bt-otc"></div>'+
   '<input type="text" id="bb-bt-otext" maxlength="60" placeholder="Testo da spento (facoltativo)" aria-label="Testo da spento">'+
   '</div>'+
   '<div class="bb-hint">Ogni clic nella presentazione lo accende o lo spegne. Non cambia pagina: mostra o nasconde gli elementi qui sotto.</div>'+
   '<div id="bb-bt-ui-host"></div>'+
   '</div>'+
   '<div class="bb-bt-row bb-bt-actions"><button type="button" class="bb-mini-btn" id="bb-bt-dup">Duplica</button><button type="button" class="bb-mini-btn danger" id="bb-bt-del">Elimina</button></div>';
  side.insertBefore(card,side.firstChild);
  const onInput=()=>apply();
  ['bb-bt-fill','bb-bt-bc','bb-bt-bw','bb-bt-text','bb-bt-tc','bb-bt-font','bb-bt-bold','bb-bt-italic','bb-bt-auto','bb-bt-tsz','bb-bt-tsc','bb-bt-tsw'].forEach(id=>{
    const e=g(id); e.addEventListener('input',onInput); e.addEventListener('change',onInput);
  });
  g('bb-bt-act').addEventListener('change',()=>{ syncAction(); apply(); });
  ['bb-bt-mode','bb-bt-trans','bb-bt-state','bb-bt-ofill','bb-bt-obc','bb-bt-otc','bb-bt-otext'].forEach(id=>{ const e=g(id); e.addEventListener('input',onInput); e.addEventListener('change',onInput); });
  g('bb-bt-oauto').addEventListener('change',()=>{
    if(!g('bb-bt-oauto').checked&&cur){ const c=read(cur), a=offAuto(c); g('bb-bt-ofill').value=c.ofill||a.fill; g('bb-bt-obc').value=c.obc||a.bc; g('bb-bt-otc').value=c.otc||a.tc; }
    apply();
  });
  g('bb-bt-text').addEventListener('input',()=>{ const e=g('bb-bt-text'), v=strip(e.value,200); if(v!==e.value){ const p=e.selectionStart-(e.value.length-v.length); e.value=v; e.setSelectionRange(Math.max(0,p),Math.max(0,p)); } });
  g('bb-bt-otext').addEventListener('input',()=>{ const e=g('bb-bt-otext'), v=strip(e.value,60,true); if(v!==e.value) e.value=v; });
  g('bb-bt-goto').addEventListener('input',()=>apply());
  g('bb-bt-goto').addEventListener('change',()=>apply());
  g('bb-bt-shapes').addEventListener('click',e=>{
    const b=e.target.closest('button[data-shape]'); if(!b||!cur) return;
    const c=read(cur); c.shape=b.dataset.shape; write(cur,c);
    if(c.shape==='square'||c.shape==='circle'){ const m=Math.min(cur.offsetWidth,cur.offsetHeight); Media._setSize(cur,m,m); }
    render(cur); fill(cur); changed();
  });
  g('bb-bt-close').addEventListener('click',closePanel);
  g('bb-bt-dup').addEventListener('click',()=>{ if(cur) duplicate(cur); });
  g('bb-bt-del').addEventListener('click',()=>{ if(cur){ Media.remove(); } });
  card.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.stopPropagation(); closePanel(); } });
  fillFonts();
}
function fillFonts(){
  if(!card) return;
  const s=g('bb-bt-font'), keep=s.value;
  s.innerHTML='<option value="">Come il documento</option>'+State.fonts.map(x=>'<option value="'+escapeHtml(x)+'">'+escapeHtml(x)+'</option>').join('');
  s.value=keep;
}
function syncAction(){ g('bb-bt-gotorow').style.display=g('bb-bt-act').value==='goto'?'flex':'none'; }
function fill(el){
  busy=true;
  const c=read(el);
  g('bb-bt-shapes').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.shape===c.shape||(c.shape==='rect'&&b.dataset.shape==='rect')));
  g('bb-bt-fill').value=c.fill; g('bb-bt-bc').value=c.bc; g('bb-bt-bw').value=c.bw; g('bb-bt-bw-o').textContent=c.bw+' px';
  g('bb-bt-text').value=c.text; g('bb-bt-tc').value=c.tc;
  fillFonts(); if(c.font&&![...g('bb-bt-font').options].some(o=>o.value===c.font)){ const o=document.createElement('option'); o.value=o.textContent=c.font; g('bb-bt-font').appendChild(o); }
  g('bb-bt-font').value=c.font;
  g('bb-bt-bold').checked=!!c.bold; g('bb-bt-italic').checked=!!c.italic; g('bb-bt-auto').checked=!!c.auto;
  g('bb-bt-tsz').value=c.tsz; g('bb-bt-tsz-o').textContent=c.tsz+' px'; g('bb-bt-tsz-l').textContent=c.auto?'Dimensione massima':'Dimensione';
  g('bb-bt-tsc').value=c.tsc; g('bb-bt-tsw').value=c.tsw; g('bb-bt-tsw-o').textContent=c.tsw+' px';
  g('bb-bt-act').value=c.goto?'goto':'none'; syncAction();
  g('bb-bt-mode').value=c.mode; g('bb-bt-normal').hidden=c.mode==='toggle'; g('bb-bt-toggle').hidden=c.mode!=='toggle';
  g('bb-bt-trans').value=c.trans; g('bb-bt-state').value=c.state;
  const oa=!(c.ofill||c.obc||c.otc), oc=offColors(c);
  g('bb-bt-oauto').checked=oa; g('bb-bt-offlook').style.display=oa?'none':''; g('bb-bt-ofill').value=oc.fill; g('bb-bt-obc').value=oc.bc; g('bb-bt-otc').value=oc.tc; g('bb-bt-otext').value=c.otext;
  if(BB.ButtonUI) BB.ButtonUI.setButton(c.mode==='toggle'?el:null);
  const n=State.pages.length, gi=g('bb-bt-goto'); gi.max=n; gi.value=c.goto||''; g('bb-bt-of').textContent='di '+n;
  gi.classList.remove('bad'); g('bb-bt-msg').textContent=c.goto&&!validTarget(c.goto)?'La pagina '+c.goto+' non esiste più: il bottone non fa nulla.':''; g('bb-bt-msg').classList.toggle('err',!!(c.goto&&!validTarget(c.goto)));
  busy=false;
}
/** Legge i campi del pannello e li applica subito al bottone selezionato. */
function apply(){
  if(busy||!cur||!card) return;
  const c=read(cur);
  c.fill=g('bb-bt-fill').value; c.bc=g('bb-bt-bc').value; c.bw=num(g('bb-bt-bw').value,c.bw,0,24);
  c.text=g('bb-bt-text').value.replace(/\r/g,''); c.tc=g('bb-bt-tc').value; c.font=g('bb-bt-font').value;
  c.bold=g('bb-bt-bold').checked?1:0; c.italic=g('bb-bt-italic').checked?1:0; c.auto=g('bb-bt-auto').checked?1:0;
  c.tsz=num(g('bb-bt-tsz').value,c.tsz,8,160); c.tsc=g('bb-bt-tsc').value; c.tsw=num(g('bb-bt-tsw').value,c.tsw,0,6);
  c.text=clean(c.text,200); c.mode=g('bb-bt-mode').value==='toggle'?'toggle':'click'; c.state=g('bb-bt-state').value==='off'?'off':'on';
  c.trans=TRANS_IDS.includes(g('bb-bt-trans').value)?g('bb-bt-trans').value:'auto';
  if(g('bb-bt-oauto').checked){ c.ofill=c.obc=c.otc=''; } else { c.ofill=g('bb-bt-ofill').value; c.obc=g('bb-bt-obc').value; c.otc=g('bb-bt-otc').value; }
  c.otext=clean(g('bb-bt-otext').value,60,true);
  const modeChanged=c.mode!==read(cur).mode;
  // logica: la pagina vale solo se esiste davvero; altrimenti si tiene quella di prima e si spiega perché
  const msg=g('bb-bt-msg'), gi=g('bb-bt-goto');
  if(c.mode==='toggle'){ c.goto=0; msg.textContent=''; msg.classList.remove('err'); gi.classList.remove('bad'); }
  else if(g('bb-bt-act').value==='goto'){
    const raw=gi.value.trim(), n=raw===''?0:Number(raw);
    if(raw===''){ msg.textContent='Scrivi il numero della pagina di destinazione.'; msg.classList.add('err'); gi.classList.add('bad'); }
    else if(validTarget(n)){ c.goto=n; msg.textContent='Al clic porta alla pagina '+n+'.'; msg.classList.remove('err'); gi.classList.remove('bad'); }
    else{ msg.textContent='La pagina '+raw+' non esiste: il documento ha '+State.pages.length+(State.pages.length===1?' pagina.':' pagine.')+(c.goto?' Resta la pagina '+c.goto+'.':' Nessuna destinazione impostata.'); msg.classList.add('err'); gi.classList.add('bad'); }
  } else { c.goto=0; msg.textContent=''; msg.classList.remove('err'); gi.classList.remove('bad'); }
  write(cur,c); render(cur);
  g('bb-bt-normal').hidden=c.mode==='toggle'; g('bb-bt-toggle').hidden=c.mode!=='toggle'; g('bb-bt-offlook').style.display=g('bb-bt-oauto').checked?'none':'';
  if(modeChanged&&BB.ButtonUI) BB.ButtonUI.setButton(c.mode==='toggle'?cur:null);
  g('bb-bt-bw-o').textContent=c.bw+' px'; g('bb-bt-tsz-o').textContent=c.tsz+' px'; g('bb-bt-tsw-o').textContent=c.tsw+' px';
  g('bb-bt-tsz-l').textContent=c.auto?'Dimensione massima':'Dimensione';
  changed();
}
function changed(){ BB.Autosave.mark(); BB.History.scheduleSnapshot(); Media._positionToolbar(); Media._updateHandles(); }
function openPanel(el){
  build(); if(!card) return;
  cur=el; fill(el); card.hidden=false;
  const side=$('#bb-sidebar'); if(side&&side.classList.contains('bb-hidden')) side.classList.remove('bb-hidden');
  side.scrollTop=0;
}
function closePanel(){ if(card) card.hidden=true; cur=null; if(BB.ButtonUI) BB.ButtonUI.setButton(null); }
BB.on('mediaSelect',o=>{ if(isBtn(o)){ if(keepOpen||(card&&!card.hidden)) openPanel(o); } });
BB.on('mediaDeselect',()=>{ const was=!!(card&&!card.hidden); closePanel(); keepOpen=was; setTimeout(()=>{ keepOpen=false; },0); });
BB.on('floatResize',o=>{ if(isBtn(o)) render(o); });
BB.on('renumber',()=>{ if(card&&!card.hidden&&cur&&cur.isConnected){ const c=read(cur); const gi=g('bb-bt-goto'); gi.max=State.pages.length; g('bb-bt-of').textContent='di '+State.pages.length; g('bb-bt-msg').textContent=c.goto&&!validTarget(c.goto)?'La pagina '+c.goto+' non esiste più: il bottone non fa nulla.':g('bb-bt-msg').textContent; } renderGo(); });
function renderGo(){ document.querySelectorAll('.bb-page-content .bb-cbtn:not(.bb-cbtn-tg)').forEach(b=>{ const n=parseInt(b.dataset.bbGoto,10)||0; b.classList.toggle('bb-cbtn-go',validTarget(n)); b.title=n?(validTarget(n)?'Porta alla pagina '+n:'La pagina '+n+' non esiste'):''; }); }
['deserialized','restyle','ready'].forEach(ev=>BB.on(ev,()=>{ renderAll(); }));
if(document.fonts&&document.fonts.ready) document.fonts.ready.then(renderAll);

/* ------------------------------------------------------------------ barra dell'oggetto, doppio clic, Ctrl+clic */
const origSelect=Media.select;
Media.select=function(o){
  origSelect.call(this,o);
  if(!isBtn(o)) return;
  const tb=document.getElementById('bb-img-toolbar'), del=tb.querySelector('button.danger');
  const mk=(label,fn,title)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=label; if(title) b.title=title; b.onclick=e=>{ e.preventDefault(); e.stopPropagation(); fn(); }; return b; };
  tb.insertBefore(mk('⚙ Proprietà',()=>openPanel(o),'Forma, colori, testo e logica del bottone'),tb.firstChild);
  tb.insertBefore(mk('⧉ Duplica',()=>duplicate(o),'Crea una copia del bottone'),del);
  Media._positionToolbar();
};
function goto(n){ Pages.focusPage(n-1); }
BB.on('init',()=>{
  BBUI.icon('ico-button','<rect x="3" y="7" width="18" height="10" rx="5"/><line x1="8" y1="12" x2="16" y2="12"/>');
  BBUI.group('insert','Componenti',[{id:'bb-ins-button',label:'Bottone',icon:'ico-button',title:'Inserisce un bottone personalizzabile: porta a un\'altra pagina oppure, a 2 stati, mostra e nasconde elementi',onClick:()=>insert()}]);
  const area=document.getElementById('bb-editor-area');
  area.addEventListener('dblclick',e=>{ const b=e.target.closest&&e.target.closest('.bb-cbtn'); if(b){ e.preventDefault(); Media.select(b); openPanel(b); } });
  area.addEventListener('click',e=>{
    const b=e.target.closest&&e.target.closest('.bb-cbtn'); if(!b||!(e.ctrlKey||e.metaKey)) return;
    const n=parseInt(b.dataset.bbGoto,10)||0;
    if(!n) toast('Questo bottone non ha nessuna azione','warn');
    else if(!validTarget(n)) toast('La pagina '+n+' non esiste','err');
    else goto(n);
  });
});
BB.Buttons={SHAPES,TRANS,pathFor,read,write,render,renderAll,create,insert,validTarget,openPanel,closePanel,duplicate,strip,clean,inkOn,newId,touch:changed,isToggle:b=>!!b&&b.dataset&&b.dataset.bbMode==='toggle'};
})();
