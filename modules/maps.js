/* Mappe Semplici (scheda «Mappe Semplici» del ribbon): mappe concettuali fatte di blocchi e collegamenti sui FOGLI di BlaBla.
   - Blocco: oggetto libero sulla pagina come un'immagine o un bottone (si sposta, anche tra le pagine, si ruota, si
     ridimensiona, si duplica, si elimina con gli strumenti già presenti). 10 forme, testo ricco (grassetto/corsivo dalla scheda
     Home), colore del testo anche a sfumatura (fino a 5 colori), contorno, ombra, sfondo con visibilità, bordo, fino a 4 simboli.
   - Collegamento: linea con freccia tra due blocchi della stessa pagina; segue i blocchi quando si spostano.
   Tutto si salva nel documento come semplice HTML (div con classi bb-* e attributi data-bb-*), quindi finisce nel .blab, in
   annulla/ripeti, nelle miniature, nella presentazione e nel PDF. I disegni (SVG) non si salvano: si ricostruiscono dai dati.
   Non ripete ciò che BlaBla ha già: annulla/ripeti, zoom, salvataggio, apri/salva, elimina, grassetto/corsivo. */
(function(){
'use strict';
const {State,Pages,Media,toast,escapeHtml}=BB;
const $=s=>document.querySelector(s);
const SVGNS='http://www.w3.org/2000/svg';
const COL=/^#[0-9a-f]{6}$/i, FONT=/^[\w .\-À-ſ]{1,60}$/, ID=/^[a-z0-9]{4,12}$/i;
const num=(v,d,lo,hi)=>{ const x=parseFloat(v); return isFinite(x)?Math.min(hi,Math.max(lo,x)):d; };
const f=n=>Math.round(n*10)/10;
const newId=()=>Math.random().toString(36).slice(2,10).padEnd(8,'0');

/* ------------------------------------------------------------------ dati fissi */
const SHAPES=[['rect','Rettangolo','#fef08a'],['circle','Cerchio','#bbf7d0'],['diamond','Rombo','#bfdbfe'],['capsule','Capsula','#fecaca'],
  ['parallelogram','Parallelogramma','#fed7aa'],['cloud','Nuvola','#e0f2fe'],['bubble','Fumetto','#fce7f3'],['hexagon','Esagono','#ddd6fe'],
  ['note','Nota','#fef9c3'],['arrow','Freccia','#ccfbf1']];
const TYPES=SHAPES.map(s=>s[0]), FILL=Object.fromEntries(SHAPES.map(s=>[s[0],s[2]]));
/** Margine tra bordo e testo, in em (alto, destra, basso, sinistra): ogni forma lascia al testo la sua parte utile. */
const PADEM={rect:[.92,1.38,.92,1.38],circle:[2.2,2.2,2.2,2.2],diamond:[2.8,2.8,2.8,2.8],capsule:[.92,2.15,.92,2.15],parallelogram:[.92,2.7,.92,2.7],
  cloud:[2.1,2.6,2.1,2.6],bubble:[.92,1.54,2.15,1.54],hexagon:[.92,2.6,.92,2.6],note:[1.08,1.85,.92,1.38],arrow:[.92,2.6,.92,1.38]};
/** Parte del blocco che resta libera attorno al testo (alto, destra, basso, sinistra) quando la misura è scelta a mano. */
const FRAC={rect:[.06,.05,.06,.05],circle:[.15,.15,.15,.15],diamond:[.23,.23,.23,.23],capsule:[.08,.14,.08,.14],parallelogram:[.08,.17,.08,.17],
  cloud:[.2,.15,.2,.15],bubble:[.08,.07,.3,.07],hexagon:[.08,.13,.08,.13],note:[.1,.07,.07,.05],arrow:[.08,.17,.08,.05]};
const SYMBOLS=['!','?','0','1','2','3','4','5','6','7','8','9','◆','◇','■','□','★','☆','✦','✧','✔','✘','✎'];
const POS=[['top-left','In alto a sinistra'],['top-center','In alto al centro'],['top-right','In alto a destra'],['center-left','Al centro a sinistra'],
  ['center','Al centro'],['center-right','Al centro a destra'],['bottom-left','In basso a sinistra'],['bottom-center','In basso al centro'],['bottom-right','In basso a destra']];
const POS_IDS=POS.map(p=>p[0]);
const SYM_SHAPES=[['circle','Cerchio'],['rect','Quadrato'],['diamond','Rombo'],['capsule','Capsula']], SYM_SHAPE_IDS=SYM_SHAPES.map(s=>s[0]);
const SHADOWS=[['soft','Leggera'],['hard','Marcata (stile fumetto)'],['none','Nessuna']], SHADOW_IDS=SHADOWS.map(s=>s[0]);
const SHADOW_CSS={soft:'drop-shadow(0 4px 4px rgba(0,0,0,.18))',hard:'drop-shadow(6px 6px 0 rgba(15,23,42,.8))',none:''};
const DEF={type:'rect',fill:'#fef08a',fo:100,bc:'#0f172a',bw:2,bs:'solid',tsz:16,tg:['#1e293b'],tso:'#000000',tsw:0,sh:'soft',auto:1,font:'',wt:700,bold:1,italic:0,under:0,sym:[]};
const EDGE_DEF={c:'#94a3b8',s:'solid'};
const MAX_SYM=4, MAX_EDGES=300, MAX_CHARS=400;

/* ------------------------------------------------------------------ pulizia dei testi (mai HTML dell'utente così com'è) */
const OK_SYM='+=$€£¥°×÷±~|^';
const STRANGE=new RegExp('[^\\p{L}\\p{N}\\p{M}\\p{P}\\p{Zs}\\n'+OK_SYM.replace(/[\^\]\\-]/g,'\\$&')+']','gu');
const strip=s=>String(s==null?'':s).replace(/\r\n?/g,'\n').replace(STRANGE,'').replace(/\p{Zs}/gu,' ').replace(/(\p{M}{3})\p{M}+/gu,'$1');
/** Testo del blocco: solo testo semplice con a capo (grassetto, corsivo, font... sono del blocco intero, come nel Bottone).
    Si ricostruisce da zero da un documento inerte, quindi qualunque altro HTML sparisce. */
function cleanHtml(html){
  const doc=new DOMParser().parseFromString('<body>'+String(html==null?'':html),'text/html');
  let out='', n=0;
  const walk=node=>{
    node.childNodes.forEach(ch=>{
      if(n>=MAX_CHARS) return;
      if(ch.nodeType===3){
        let t=strip(ch.nodeValue); if(!t) return; t=t.slice(0,MAX_CHARS-n); n+=t.length;
        out+=t.split('\n').map(escapeHtml).join('<br>');
      } else if(ch.nodeType===1){
        const tg=ch.tagName;
        if(tg==='BR'){ out+='<br>'; n++; }
        else if(tg==='DIV'||tg==='P'){ if(out&&!/<br>$/.test(out)) out+='<br>'; walk(ch); }
        else walk(ch);
      }
    });
  };
  walk(doc.body);
  return out.replace(/(<br>)+$/,'');
}
const toHtml=t=>strip(t).slice(0,MAX_CHARS).split('\n').map(escapeHtml).join('<br>');
const toText=html=>{ const d=new DOMParser().parseFromString('<body>'+cleanHtml(html).replace(/<br>/g,'\n'),'text/html'); return d.body.textContent||''; };
const plain=html=>{ const d=new DOMParser().parseFromString('<body>'+html,'text/html'); return (d.body.textContent||'').replace(/\s+/g,' ').trim(); };

/* ------------------------------------------------------------------ forme (tracciati SVG in px) */
const poly=pts=>'M'+pts.map(p=>f(p[0])+' '+f(p[1])).join('L')+'Z';
function rr(w,h,r){ r=Math.max(0,Math.min(r,w/2,h/2)); const R=f(r);
  return 'M'+R+' 0H'+f(w-r)+'A'+R+' '+R+' 0 0 1 '+f(w)+' '+R+'V'+f(h-r)+'A'+R+' '+R+' 0 0 1 '+f(w-r)+' '+f(h)+'H'+R+'A'+R+' '+R+' 0 0 1 0 '+f(h-r)+'V'+R+'A'+R+' '+R+' 0 0 1 '+R+' 0Z'; }
function ell(w,h){ return 'M0 '+f(h/2)+'A'+f(w/2)+' '+f(h/2)+' 0 1 0 '+f(w)+' '+f(h/2)+'A'+f(w/2)+' '+f(h/2)+' 0 1 0 0 '+f(h/2)+'Z'; }
function ellipsePoints(cx,cy,rx,ry,n){
  const steps=720, pts=[], cum=[0];
  for(let i=0;i<=steps;i++){ const t=-Math.PI/2+(i/steps)*2*Math.PI; pts.push([cx+rx*Math.cos(t),cy+ry*Math.sin(t)]); if(i>0) cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])); }
  const total=cum[steps], out=[]; let j=0;
  for(let k=0;k<n;k++){ const target=(k/n)*total; while(cum[j+1]<target) j++; out.push(pts[j]); }
  return {points:out,total};
}
function cloud(w,h){
  const bulge=10, rx=Math.max(10,w/2-bulge), ry=Math.max(10,h/2-bulge);
  const per=Math.PI*(3*(rx+ry)-Math.sqrt((3*rx+ry)*(rx+3*ry)));
  const n=Math.max(8,Math.min(48,Math.round(per/40)));
  const {points,total}=ellipsePoints(w/2,h/2,rx,ry,n), r=(total/n)*0.62;
  let d='M'+f(points[0][0])+' '+f(points[0][1]);
  for(let i=1;i<=n;i++){ const p=points[i%n]; d+='A'+f(r)+' '+f(r)+' 0 0 1 '+f(p[0])+' '+f(p[1]); }
  return d+'Z';
}
function bubble(w,h){
  const tail=Math.min(14,h*.26), r=Math.min(12,(h-tail)/2), bh=h-tail, x1=Math.max(r+Math.min(6,w*.1),w*0.18), x2=x1+Math.min(22,w*.25), tip=x1-Math.min(6,w*.12);
  return 'M'+r+' 0H'+f(w-r)+'Q'+f(w)+' 0 '+f(w)+' '+r+'V'+f(bh-r)+'Q'+f(w)+' '+f(bh)+' '+f(w-r)+' '+f(bh)+'H'+f(x2)+'L'+f(tip)+' '+f(h)+'L'+f(x1)+' '+f(bh)+'H'+r+'Q0 '+f(bh)+' 0 '+f(bh-r)+'V'+r+'Q0 0 '+r+' 0Z';
}
/** Tracciato di una forma in un riquadro w×h: {d, fold?}. */
function shapePath(type,w,h){
  w=Math.max(6,w); h=Math.max(6,h);
  switch(type){
    case 'circle': return {d:ell(w,h)};
    case 'diamond': return {d:poly([[w/2,0],[w,h/2],[w/2,h],[0,h/2]])};
    case 'capsule': return {d:rr(w,h,h/2)};
    case 'parallelogram': return {d:poly([[w*.15,0],[w,0],[w*.85,h],[0,h]])};
    case 'cloud': return {d:cloud(w,h)};
    case 'bubble': return {d:bubble(w,h)};
    case 'hexagon': { const s=Math.min(h*.3,w*.2); return {d:poly([[s,0],[w-s,0],[w,h/2],[w-s,h],[s,h],[0,h/2]])}; }
    case 'note': { const c=Math.min(22,h*.5,w*.25); return {d:poly([[0,0],[w-c,0],[w,c],[w,h],[0,h]]),fold:poly([[w-c,0],[w-c,c],[w,c]])}; }
    case 'arrow': { const s=Math.min(h*.45,w*.25); return {d:poly([[0,0],[w-s,0],[w,h/2],[w-s,h],[0,h]])}; }
    default: return {d:rr(w,h,6)};
  }
}

/* ------------------------------------------------------------------ lettura / scrittura della configurazione */
const isNode=o=>!!o&&o.classList&&o.classList.contains('bb-mnode');
function parseSyms(raw){
  let a; try{ a=JSON.parse(raw||'[]'); }catch(e){ a=[]; }
  if(!Array.isArray(a)) return [];
  const out=[];
  a.slice(0,MAX_SYM).forEach(s=>{
    if(!s||typeof s!=='object'||!SYMBOLS.includes(s.c)) return;
    out.push({c:s.c,p:POS_IDS.includes(s.p)?s.p:'top-right',s:SYM_SHAPE_IDS.includes(s.s)?s.s:'circle',
      bg:COL.test(s.bg||'')?s.bg.toLowerCase():'#3b82f6',tc:COL.test(s.tc||'')?s.tc.toLowerCase():'#ffffff',
      bc:COL.test(s.bc||'')?s.bc.toLowerCase():'#ffffff',bw:num(s.bw,2,0,10)});
  });
  return out;
}
function read(el){
  const d=el.dataset, w0=parseInt(d.bbWt,10), WT=(w0>=100&&w0<=900)?Math.round(w0/100)*100:(d.bbBold==='0'?400:700), type=TYPES.includes(d.bbType)?d.bbType:DEF.type;
  const tg=(d.bbTg||'').split(',').filter(x=>COL.test(x)).slice(0,5).map(x=>x.toLowerCase());
  return {
    type, fill:COL.test(d.bbFill||'')?d.bbFill.toLowerCase():FILL[type], fo:Math.round(num(d.bbFo,100,0,100)),
    bc:COL.test(d.bbBc||'')?d.bbBc.toLowerCase():DEF.bc, bw:num(d.bbBw,DEF.bw,0,15), bs:d.bbBs==='dashed'?'dashed':'solid',
    tsz:num(d.bbTsz,DEF.tsz,6,120), tg:tg.length?tg:DEF.tg.slice(), tso:COL.test(d.bbTso||'')?d.bbTso.toLowerCase():DEF.tso, tsw:num(d.bbTsw,0,0,3),
    sh:SHADOW_IDS.includes(d.bbSh)?d.bbSh:'soft', auto:d.bbAuto==='0'?0:1, sym:parseSyms(d.bbSym),
    font:FONT.test(d.bbFont||'')?d.bbFont:'', wt:WT, bold:WT>=600?1:0, italic:d.bbItalic==='1'?1:0, under:d.bbUnder==='1'?1:0
  };
}
function write(el,c){
  const d=el.dataset;
  d.bbMn='1'; d.bbType=c.type; d.bbFill=c.fill; d.bbFo=String(c.fo); d.bbBc=c.bc; d.bbBw=String(c.bw); d.bbBs=c.bs; d.bbTsz=String(c.tsz);
  d.bbTg=c.tg.join(','); d.bbTso=c.tso; d.bbTsw=String(c.tsw); d.bbSh=c.sh;
  if(c.auto) delete d.bbAuto; else d.bbAuto='0';
  d.bbWt=String(c.wt); d.bbBold=c.wt>=600?'1':'0'; d.bbItalic=c.italic?'1':'0'; d.bbUnder=c.under?'1':'0';
  if(c.font) d.bbFont=c.font; else delete d.bbFont;
  if(c.sym.length) d.bbSym=JSON.stringify(c.sym); else delete d.bbSym;
}
function ensureId(el){ if(!ID.test(el.dataset.bbNid||'')) el.dataset.bbNid=newId(); return el.dataset.bbNid; }
function ensureDom(el){
  // struttura attesa: .bb-mn-bg, .bb-mn-t > .bb-mn-tx; se è diversa (HTML modificato a mano) si ricostruisce tenendo solo il testo ripulito
  const t0=el.querySelector('.bb-mn-tx');
  if(!(t0&&t0.parentNode.classList.contains('bb-mn-t')&&t0.parentNode.parentNode===el&&el.querySelectorAll('.bb-mn-tx').length===1&&el.querySelectorAll(':scope>.bb-mn-t').length===1)){
    const keep=t0?cleanHtml(t0.innerHTML):'';
    el.querySelectorAll(':scope>.bb-mn-bg,:scope>.bb-mn-t,:scope>.bb-mn-sym').forEach(x=>x.remove());
    [...el.childNodes].forEach(x=>x.remove());
    const t=document.createElement('div'); t.className='bb-mn-t'; const x=document.createElement('div'); x.className='bb-mn-tx'; x.innerHTML=keep; t.appendChild(x); el.appendChild(t);
  }
  let bg=el.querySelector(':scope>.bb-mn-bg');
  if(!bg){ bg=document.createElement('div'); bg.className='bb-mn-bg'; el.insertBefore(bg,el.firstChild); }
  let t=el.querySelector(':scope>.bb-mn-t');
  if(!t){ t=document.createElement('div'); t.className='bb-mn-t'; el.appendChild(t); }
  let tx=t.querySelector(':scope>.bb-mn-tx');
  if(!tx){ tx=document.createElement('div'); tx.className='bb-mn-tx'; t.appendChild(tx); }
  return {bg,t,tx};
}

/* ------------------------------------------------------------------ disegno del blocco */
const el$=(n,a)=>{ const e=document.createElementNS(SVGNS,n); Object.keys(a||{}).forEach(k=>e.setAttribute(k,a[k])); return e; };
function drawShape(bg,c,w,h){
  let svg=bg.querySelector(':scope>svg');
  if(!svg){ bg.textContent=''; svg=el$('svg',{class:'bb-mn-svg',preserveAspectRatio:'none'}); bg.appendChild(svg); }
  svg.setAttribute('viewBox','0 0 '+w+' '+h);
  svg.replaceChildren();
  const bw=Math.max(0,Math.min(c.bw,Math.floor(Math.min(w,h)/2)-1)), sp=shapePath(c.type,w-bw,h-bw);
  const g=el$('g',{opacity:c.fo/100,transform:'translate('+(bw/2)+' '+(bw/2)+')'});
  const common={stroke:bw>0?c.bc:'none','stroke-width':bw,'stroke-linejoin':'round'};
  if(c.bs==='dashed'&&bw>0) common['stroke-dasharray']=(bw*3)+','+(bw*2);
  g.appendChild(el$('path',Object.assign({d:sp.d,fill:c.fill},common)));
  if(sp.fold) g.appendChild(el$('path',Object.assign({d:sp.fold,fill:'rgba(0,0,0,.18)'},common,{'stroke-dasharray':''})));
  svg.appendChild(g);
  bg.style.filter=SHADOW_CSS[c.sh]||'';
}
/** Famiglie caricate da file (cartella fonts/ e «I miei font»): hanno un solo spessore, quindi gli altri si simulano. */
const families=()=>{ const s=new Set(); try{ document.fonts.forEach(ff=>s.add(String(ff.family).replace(/^["']|["']$/g,''))); }catch(e){} return s; };
/** Spessore del font: vero se il font ha quello spessore (es. Calibri), altrimenti (font caricati da file, che ne hanno uno solo)
    simulato sulle lettere stesse: più spesso = ombre a distanza zero di sfocatura nel colore del testo, più sottile = lettere
    «mangiate» ai bordi col colore dello sfondo. Niente «grassetto finto» del browser. */
function weightLook(tx,c,editing){
  const own=c.font&&families().has(c.font), t=tx.parentNode, fs=parseFloat(tx.style.fontSize)||c.tsz;
  tx.style.fontSynthesisWeight=own?'none':'auto'; tx.style.textShadow='';
  tx.style.webkitTextStroke=''; tx.style.paintOrder='';
  let r=0;
  if(own&&c.wt>400){
    r=Math.max(0.15,Math.round((c.wt-400)/500*0.034*fs*100)/100);
    // contorno trasparente: con la sfumatura il riempimento (clip sul testo) ingrossa insieme alle lettere e ne prende i colori
    tx.style.webkitTextStroke=(2*r)+'px '+((c.tg.length>1&&!editing)?'transparent':c.tg[0]);
  } else if(own&&c.wt<400&&!editing&&c.tsw<=0&&c.tg.length<2&&c.fo>=95){
    tx.style.webkitTextStroke=(Math.max(0.2,Math.round((400-c.wt)/300*0.03*fs*100)/100))+'px '+c.fill; tx.style.paintOrder='fill stroke';
  }
  // contorno del testo: uno strato dietro con le stesse lettere (ingrossate come il testo) nel colore del contorno. Così sporge
  // soltanto all'esterno e il testo davanti resta a colore pieno o a sfumatura, anche col grassetto.
  let ol=t.querySelector(':scope>.bb-mn-ol');
  if(c.tsw>0&&!editing){
    if(!ol){ ol=document.createElement('div'); ol.className='bb-mn-ol'; ol.setAttribute('aria-hidden','true'); t.insertBefore(ol,tx); }
    ol.innerHTML=tx.innerHTML;
    const st=ol.style;
    st.fontSize=tx.style.fontSize; st.fontFamily=tx.style.fontFamily; st.fontWeight=tx.style.fontWeight; st.fontStyle=tx.style.fontStyle; st.textDecoration=tx.style.textDecoration;
    st.color=c.tso; st.webkitTextFillColor=c.tso; st.webkitTextStroke=(2*(r+c.tsw))+'px '+c.tso; st.fontSynthesisWeight=tx.style.fontSynthesisWeight;
  } else if(ol) ol.remove();
}
function styleText(tx,c,editing){
  tx.style.fontSize=c.tsz+'px';
  tx.style.fontFamily=c.font?"'"+c.font+"',sans-serif":'inherit';
  tx.style.fontWeight=String(c.wt); tx.style.fontStyle=c.italic?'italic':'normal'; tx.style.textDecoration=c.under?'underline':'none';
  if(editing||c.tg.length<2){
    tx.style.backgroundImage='none'; tx.style.webkitBackgroundClip='unset'; tx.style.backgroundClip='unset';
    tx.style.webkitTextFillColor='unset'; tx.style.color=c.tg[0];
  } else {
    tx.style.backgroundImage='linear-gradient(45deg,'+c.tg.join(',')+')'; tx.style.webkitBackgroundClip='text'; tx.style.backgroundClip='text';
    tx.style.webkitTextFillColor='transparent'; tx.style.color='transparent';
  }
  weightLook(tx,c,editing);
}
/** Dimensione manuale: il testo prende la grandezza più grande (fino a quella scelta) che sta nel riquadro utile. */
function fitText(tx,t,max){
  tx.style.overflowWrap='normal';
  const fits=()=>tx.offsetHeight<=t.clientHeight+0.5&&tx.scrollWidth<=tx.clientWidth+0.5&&tx.scrollWidth<=t.clientWidth+0.5;
  tx.style.fontSize=max+'px';
  let sz=max;
  if(!fits()){ let lo=4,hi=max; for(let i=0;i<10;i++){ const mid=(lo+hi)/2; tx.style.fontSize=mid+'px'; if(fits()) lo=mid; else hi=mid; } sz=Math.floor(lo*2)/2; tx.style.fontSize=sz+'px'; }
  tx.style.overflowWrap='anywhere';
  let g=0; while(g++<40&&sz>4&&tx.offsetHeight>t.clientHeight+0.5){ sz-=0.5; tx.style.fontSize=sz+'px'; }
}
function drawSymbols(el,c){
  el.querySelectorAll(':scope>.bb-mn-sym').forEach(s=>s.remove());
  c.sym.forEach((s,i)=>{
    const w=document.createElement('div'); w.className='bb-mn-sym bb-mn-sp-'+s.p+(sel.sym&&sel.sym.el===el&&sel.sym.i===i?' bb-mn-sym-sel':'');
    w.dataset.shape=s.s; w.dataset.bbSi=String(i); w.setAttribute('contenteditable','false');
    const b=document.createElement('div'); b.className='bb-mn-sb'; b.style.backgroundColor=s.bg; b.style.border=s.bw+'px solid '+s.bc;
    const t=document.createElement('div'); t.className='bb-mn-st'; t.style.color=s.tc; t.textContent=s.c;
    w.appendChild(b); w.appendChild(t); el.appendChild(w);
  });
}
/** Un font mai usato prima si carica al primo uso: finché non arriva la misura del testo è quella del font di ripiego, quindi si ridisegna. */
const loading=new Set();
function loadFont(el,c){
  if(!c.font||!document.fonts||!document.fonts.load||loading.has(c.font)) return;
  let have=false; try{ have=document.fonts.check('16px "'+c.font+'"'); }catch(e){}
  if(have) return;
  loading.add(c.font);
  document.fonts.load('16px "'+c.font+'"').catch(()=>{}).then(()=>{ loading.delete(c.font); try{ State.pages.forEach(p=>p.content.querySelectorAll('.bb-mnode').forEach(n=>{ if(read(n).font===c.font) render(n,true); })); drawAll(); }catch(e){} });
}
/** Disegna un blocco: forma, testo (con la grandezza automatica o adattata) e simboli. */
function render(el,noEdges){
  if(!isNode(el)) return;
  const c=read(el); ensureId(el); write(el,c);
  const {bg,t,tx}=ensureDom(el);
  el.setAttribute('contenteditable','false'); el.style.position='absolute';
  const editing=el.classList.contains('bb-mn-editing');
  if(!editing){ const h=cleanHtml(tx.innerHTML); if(h!==tx.innerHTML) tx.innerHTML=h; }
  tx.setAttribute('contenteditable',editing?'true':'false');
  if(!editing) tx.removeAttribute('contenteditable');
  styleText(tx,c,editing);
  const visible=el.offsetParent!==null;
  const bw=Math.max(0,c.bw);
  // blocco automatico: margini in em (il blocco cresce col testo). Misura scelta a mano: il testo occupa la parte utile della forma
  // (rettangolo inscritto), quindi i margini sono una frazione del blocco, non del carattere
  const W0=el.offsetWidth||120, H0=el.offsetHeight||50, F=FRAC[c.type];
  const pad=c.auto?PADEM[c.type].map(v=>v*c.tsz):[F[0]*H0,F[1]*W0,F[2]*H0,F[3]*W0];
  if(visible&&c.auto){
    // misura il testo alla sua grandezza naturale (a capo oltre 350 px) e dà al blocco la misura che serve
    t.style.cssText='position:absolute;left:0;top:0;width:max-content;max-width:350px;height:auto;overflow:visible';
    tx.style.overflowWrap='anywhere';
    const tw=Math.ceil(t.offsetWidth)+2, th=Math.ceil(t.offsetHeight)+1;
    let w=tw+pad[1]+pad[3]+2*bw, h=th+pad[0]+pad[2]+2*bw;
    if(c.type==='circle'){ const s=Math.max(w,h); w=h=s; }
    w=Math.max(64,Math.round(w)); h=Math.max(40,Math.round(h));
    if(el.offsetWidth!==w||el.offsetHeight!==h){ el.style.width=w+'px'; el.style.height=h+'px'; if(el.isConnected&&Media._clampIn) Media._clampIn(el); }
  }
  const w=el.offsetWidth||120, h=el.offsetHeight||50;
  const rl=bw+pad[3], rt=bw+pad[0], rw=Math.max(8,w-2*bw-pad[1]-pad[3]), rh=Math.max(8,h-2*bw-pad[0]-pad[2]);
  t.style.cssText='left:'+f(rl)+'px;top:'+f(rt)+'px;width:'+f(rw)+'px;height:'+f(rh)+'px';
  if(visible&&!c.auto) fitText(tx,t,c.tsz); else { tx.style.fontSize=c.tsz+'px'; tx.style.overflowWrap='anywhere'; }
  weightLook(tx,c,editing);
  loadFont(el,c);
  drawShape(bg,c,w,h);
  drawSymbols(el,c);
  el.title=editing?'':'Doppio clic per scrivere';
  if(!noEdges&&el.isConnected){ const ct=el.closest('.bb-page-content'); if(ct) drawLayer(ct); }
}
/** Gli identificativi dei blocchi devono essere unici: una pagina o un blocco copiati li duplicano. */
function dedupe(){
  const seen=new Set();
  State.pages.forEach(p=>p.content.querySelectorAll('.bb-mnode').forEach(n=>{ let id=n.dataset.bbNid; if(!ID.test(id||'')||seen.has(id)) id=n.dataset.bbNid=newId(); seen.add(id); }));
}
function renderAll(){
  dedupe();
  State.pages.forEach(p=>p.content.querySelectorAll('.bb-mnode').forEach(n=>{ n._mnc=p.content; render(n,true); }));
  reconcile(); drawAll(); sync();
}

/* ------------------------------------------------------------------ collegamenti */
const nodeIn=(content,id)=>ID.test(id||'')?content.querySelector(':scope>.bb-mnode[data-bb-nid="'+id+'"]'):null;
function layerOf(content,create){
  let l=content.querySelector(':scope>.bb-mlayer');
  if(!l&&create){
    l=document.createElement('div'); l.className='bb-mlayer'; l.setAttribute('contenteditable','false');
    l.style.cssText='position:absolute;left:0;top:0;margin:0'; content.insertBefore(l,content.firstChild);
  }
  return l;
}
function readEdges(layer){
  let a; try{ a=JSON.parse((layer&&layer.dataset.bbEdges)||'[]'); }catch(e){ a=[]; }
  if(!Array.isArray(a)) return [];
  const out=[];
  a.slice(0,MAX_EDGES).forEach(e=>{
    if(!e||typeof e!=='object'||!ID.test(e.f||'')||!ID.test(e.t||'')||e.f===e.t) return;
    if(out.some(x=>x.f===e.f&&x.t===e.t)) return;
    out.push({f:e.f,t:e.t,c:COL.test(e.c||'')?e.c.toLowerCase():EDGE_DEF.c,s:e.s==='dashed'?'dashed':'solid'});
  });
  return out;
}
function writeEdges(content,arr){
  let l=layerOf(content,arr.length>0);
  if(!l) return;
  if(!arr.length){ l.remove(); return; }
  l.dataset.bbEdges=JSON.stringify(arr);
}
/** Punto sul bordo del blocco, sulla retta verso (tx,ty); il blocco può essere ruotato. */
function exitPoint(box,tx,ty,pad){
  const cx=box.l+box.w/2, cy=box.t+box.h/2, th=box.rot*Math.PI/180, c=Math.cos(th), s=Math.sin(th);
  const dx=tx-cx, dy=ty-cy, dist=Math.hypot(dx,dy);
  if(!dist) return {x:cx,y:cy};
  const lx=dx*c+dy*s, ly=-dx*s+dy*c, hw=box.w/2||1, hh=box.h/2||1;
  let k;
  if(box.type==='circle') k=1/Math.sqrt((lx/hw)*(lx/hw)+(ly/hh)*(ly/hh));
  else if(box.type==='diamond'||box.type==='parallelogram') k=1/(Math.abs(lx)/hw+Math.abs(ly)/hh);
  else k=Math.min(lx?hw/Math.abs(lx):Infinity,ly?hh/Math.abs(ly):Infinity);
  k=Math.min(k+(pad||0)/dist,0.95);
  return {x:cx+dx*k,y:cy+dy*k};
}
const boxOf=el=>({l:parseFloat(el.style.left)||0,t:parseFloat(el.style.top)||0,w:el.offsetWidth,h:el.offsetHeight,rot:Media._rot(el),type:read(el).type});
function curve(p1,p2){
  const dx=p2.x-p1.x, dy=p2.y-p1.y;
  return Math.abs(dx)>Math.abs(dy)
    ?'M'+f(p1.x)+' '+f(p1.y)+'C'+f(p1.x+dx/2)+' '+f(p1.y)+','+f(p2.x-dx/2)+' '+f(p2.y)+','+f(p2.x)+' '+f(p2.y)
    :'M'+f(p1.x)+' '+f(p1.y)+'C'+f(p1.x)+' '+f(p1.y+dy/2)+','+f(p2.x)+' '+f(p2.y-dy/2)+','+f(p2.x)+' '+f(p2.y);
}
const ACCENT='#3b82f6';
function drawLayer(content){
  const layer=layerOf(content,false); if(!layer) return;
  const page=content.closest('.bb-page'); if(!page) return;
  layer.style.width=page.offsetWidth+'px'; layer.style.height=page.offsetHeight+'px';
  const edges=readEdges(layer), pi=State.pages.findIndex(p=>p.content===content);
  let svg=layer.querySelector(':scope>svg');
  if(!svg){ layer.textContent=''; svg=el$('svg',{class:'bb-medges',width:page.offsetWidth,height:page.offsetHeight}); layer.appendChild(svg); }
  svg.setAttribute('width',page.offsetWidth); svg.setAttribute('height',page.offsetHeight);
  svg.replaceChildren();
  const defs=el$('defs'); svg.appendChild(defs);
  const marker=col=>{
    const id='bb-mnah-'+pi+'-'+col.slice(1);
    if(!defs.querySelector('#'+id)){
      const m=el$('marker',{id,markerUnits:'userSpaceOnUse',viewBox:'0 0 10 7',markerWidth:11,markerHeight:7.7,refX:9,refY:3.5,orient:'auto'});
      m.appendChild(el$('polygon',{points:'0 0, 10 3.5, 0 7',fill:col})); defs.appendChild(m);
    }
    return id;
  };
  edges.forEach((e,i)=>{
    const a=nodeIn(content,e.f), b=nodeIn(content,e.t); if(!a||!b) return;
    const A=boxOf(a), B=boxOf(b), ca={x:A.l+A.w/2,y:A.t+A.h/2}, cb={x:B.l+B.w/2,y:B.t+B.h/2};
    const p1=exitPoint(A,cb.x,cb.y,0), p2=exitPoint(B,ca.x,ca.y,4);
    const d=curve(p1,p2), on=!!(sel.edge&&sel.edge.content===content&&sel.edge.i===i), col=on?ACCENT:e.c;
    const g=el$('g',{class:'bb-medge','data-i':i});
    g.appendChild(el$('path',{d,class:'bb-medge-hit',fill:'none',stroke:'transparent','stroke-width':16}));
    const line=el$('path',{d,class:'bb-medge-line',fill:'none',stroke:col,'stroke-width':on?4:3,'marker-end':'url(#'+marker(col)+')'});
    if(e.s==='dashed') line.setAttribute('stroke-dasharray','8,8');
    g.appendChild(line); svg.appendChild(g);
  });
}
function drawAll(){ State.pages.forEach(p=>drawLayer(p.content)); }
/** Dopo spostamenti, eliminazioni o cambi di pagina: via i collegamenti con blocchi spariti o finiti su pagine diverse;
    se i due blocchi sono passati insieme a un'altra pagina il collegamento va con loro. */
function reconcile(){
  const where=new Map();
  State.pages.forEach(p=>p.content.querySelectorAll(':scope>.bb-mnode[data-bb-nid]').forEach(n=>where.set(n.dataset.bbNid,p.content)));
  const moves=[];
  State.pages.forEach(p=>{
    const layer=layerOf(p.content,false); if(!layer) return;
    const edges=readEdges(layer), keep=[];
    edges.forEach(e=>{
      const a=where.get(e.f), b=where.get(e.t);
      if(!a||!b||a!==b) return;                 // un blocco sparito o passato a un'altra pagina: il collegamento cade
      if(a!==p.content){ moves.push([a,e]); return; }
      keep.push(e);
    });
    if(keep.length!==edges.length||(layer.dataset.bbEdges||'')!==JSON.stringify(keep)) writeEdges(p.content,keep);
  });
  moves.forEach(([c,e])=>{ const cur=readEdges(layerOf(c,false)); if(!cur.some(x=>x.f===e.f&&x.t===e.t)){ cur.push(e); writeEdges(c,cur); } });
}
const edgesOf=content=>readEdges(layerOf(content,false));
function connect(a,b){
  if(!isNode(a)||!isNode(b)||a===b) return false;
  const ca=a.closest('.bb-page-content'), cb=b.closest('.bb-page-content');
  if(!ca||ca!==cb){ toast('I due blocchi devono stare nella stessa pagina','warn'); return false; }
  const ia=ensureId(a), ib=ensureId(b), edges=edgesOf(ca);
  const ex=edges.findIndex(e=>(e.f===ia&&e.t===ib)||(e.f===ib&&e.t===ia));
  if(ex>=0){ toast('Questi due blocchi sono già collegati','warn'); selectEdge(ca,ex); return false; }
  if(edges.length>=MAX_EDGES){ toast('Troppi collegamenti in questa pagina','warn'); return false; }
  edges.push({f:ia,t:ib,c:EDGE_DEF.c,s:EDGE_DEF.s}); writeEdges(ca,edges); drawLayer(ca);
  selectEdge(ca,edges.length-1);
  BB.History.snapshot(); BB.Autosave.mark(); BB.Stats.update();
  return true;
}

/* ------------------------------------------------------------------ selezione (blocco = Media.selected; simbolo e collegamento qui) */
const sel={sym:null,edge:null};
const selNode=()=>isNode(Media.selected)?Media.selected:null;
/** Toglie la selezione del simbolo (e il suo contorno tratteggiato) senza toccare il resto. */
function clearSym(){ const o=sel.sym; sel.sym=null; if(o&&o.el&&o.el.isConnected) render(o.el,true); }
function selectEdge(content,i){
  if(Media.selected) Media.deselect();
  clearSym(); sel.edge={content,i}; drawLayer(content); sync(true);
}
function clearEdge(){ if(!sel.edge) return; const c=sel.edge.content; sel.edge=null; if(c.isConnected) drawLayer(c); sync(); }
const curEdge=()=>{ if(!sel.edge) return null; const l=layerOf(sel.edge.content,false); if(!l) return null; const a=readEdges(l); return a[sel.edge.i]?{list:a,e:a[sel.edge.i]}:null; };
function selectSym(el,i){
  if(Media.selected!==el) Media.select(el);
  clearSym(); sel.edge=null; sel.sym={el,i}; render(el,true); sync(true);
}

/* ------------------------------------------------------------------ inserimento, modifica del testo, duplicazione */
function create(type){
  const el=document.createElement('div'); el.className='bb-mnode';
  write(el,Object.assign({},DEF,{type,fill:FILL[type],tg:DEF.tg.slice(),sym:[]})); ensureId(el);
  const {tx}=ensureDom(el); tx.textContent='Nuovo';
  el.style.position='absolute'; el.style.width='120px'; el.style.height='50px';
  return el;
}
function insert(type,at){
  if(!TYPES.includes(type)) type='rect';
  endEdit(); clearEdge();
  const pg=(at&&at.page)||State.pages[State.active]||State.pages[0], content=pg.content, el=create(type);
  content.appendChild(el); render(el,true);
  const pw=pg.el.offsetWidth, ph=pg.el.offsetHeight, w=el.offsetWidth, h=el.offsetHeight;
  if(at&&typeof at.x==='number') Media._placeCenter(el,pg.el,at.x,at.y);
  else{
    const ar=document.getElementById('bb-editor-area').getBoundingClientRect(), pr=pg.el.getBoundingClientRect(), sc=Media._scale(pg.el);
    const vt=Math.max(pr.top,ar.top), vb=Math.min(pr.bottom,ar.bottom), cyv=vb>vt?(vt+vb)/2:pr.top+pr.height/2;
    let x=Math.round((pw-w)/2), y=Math.round(Math.max(0,Math.min(ph-h,(cyv-pr.top)/sc-h/2)));
    // più blocchi inseriti di seguito non si sovrappongono esattamente
    for(let k=0;k<12&&[...content.querySelectorAll(':scope>.bb-mnode')].some(n=>n!==el&&Math.abs((parseFloat(n.style.left)||0)-x)<8&&Math.abs((parseFloat(n.style.top)||0)-y)<8);k++){ x+=26; y+=26; }
    el.style.left=x+'px'; el.style.top=y+'px'; Media._clampIn(el);
  }
  el._mnc=content; render(el);
  BB.History.snapshot(); BB.Autosave.mark(); BB.Stats.update();
  Media.select(el); if(mapsTab()) openPanel();
  el.scrollIntoView({block:'nearest'});
  Media._positionToolbar(); Media._updateHandles();
  return el;
}
function duplicate(el){
  const c=el.cloneNode(true); c.classList.remove('bb-img-sel','bb-mn-editing'); c.dataset.bbNid=newId();
  el.after(c);
  c.style.left=((parseFloat(el.style.left)||0)+24)+'px'; c.style.top=((parseFloat(el.style.top)||0)+24)+'px';
  Media._clampIn(c); c._mnc=c.parentNode; render(c); Media._after(); Media.select(c);
}
let editing=null;
function startEdit(el){
  el=el||selNode(); if(!el) return;
  if(editing&&editing!==el) endEdit();
  if(Media.selected!==el) Media.select(el);
  editing=el; el.classList.add('bb-mn-editing'); render(el,true); el._mnStart=el.querySelector('.bb-mn-tx').innerHTML;
  const tx=el.querySelector('.bb-mn-tx'); tx.focus();
  const r=document.createRange(); r.selectNodeContents(tx); r.collapse(false);
  const s=window.getSelection(); s.removeAllRanges(); s.addRange(r);
  el.title='';
}
function endEdit(){
  if(!editing) return;
  const el=editing; editing=null;
  el.classList.remove('bb-mn-editing');
  const tx=el.querySelector('.bb-mn-tx'); if(tx) tx.innerHTML=cleanHtml(tx.innerHTML);
  window.getSelection().removeAllRanges();
  render(el); if(tx&&tx.innerHTML!==el._mnStart) changed(true); refreshList();
}
function changed(now){
  BB.Autosave.mark(); BB.Stats.update();
  if(now) BB.History.snapshot(); else BB.History.scheduleSnapshot();
  const ct=selNode()&&selNode().closest('.bb-page-content'); const i=ct?State.pages.findIndex(p=>p.content===ct):-1;
  if(i>=0&&BB.Navigator&&BB.Navigator.scheduleUpdate) BB.Navigator.scheduleUpdate(i);
  Media._positionToolbar(); Media._updateHandles(); placeLink();
}

/* ------------------------------------------------------------------ simboli */
function symDefaults(ch){
  let bg='#3b82f6', tc='#ffffff';
  if(ch==='!') bg='#ef4444'; if(ch==='?'){ bg='#eab308'; tc='#000000'; }
  if(ch==='✔') bg='#22c55e'; if(ch==='✘') bg='#ef4444';
  if(['★','☆','✦','✧'].includes(ch)){ bg='#eab308'; tc='#000000'; }
  return {bg,tc};
}
function addSymbol(ch){
  const el=selNode();
  if(!el){ toast('Seleziona prima un blocco nella mappa per potergli aggiungere un simbolo','warn'); return; }
  if(!SYMBOLS.includes(ch)) return;
  const c=read(el);
  if(c.sym.length>=MAX_SYM){ toast('Puoi aggiungere al massimo '+MAX_SYM+' simboli a un blocco','warn'); return; }
  const free=['top-right','top-left','bottom-right','bottom-left'].find(p=>!c.sym.some(s=>s.p===p))||'top-right', d=symDefaults(ch);
  c.sym.push({c:ch,p:free,s:'circle',bg:d.bg,tc:d.tc,bc:'#ffffff',bw:2}); write(el,c);
  clearSym(); sel.edge=null; sel.sym={el,i:c.sym.length-1}; render(el); changed(true); sync(true);
}
function removeSymbol(){
  if(!sel.sym) return;
  const {el,i}=sel.sym, c=read(el); c.sym.splice(i,1); write(el,c); sel.sym=null; render(el); changed(true); sync();
}

/* ------------------------------------------------------------------ pannello nella barra laterale */
let card=null, busy=false;
const q=id=>card.querySelector('#'+id);
const shapeIcon=(id,w,h)=>{ const sp=shapePath(id,w,h); return '<svg viewBox="0 0 '+(w+4)+' '+(h+4)+'" width="'+(w+4)+'" height="'+(h+4)+'" aria-hidden="true"><path transform="translate(2 2)" d="'+sp.d+'" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>'; };
const opts=(list,cur)=>list.map(([v,l])=>'<option value="'+escapeHtml(v)+'"'+(v===cur?' selected':'')+'>'+escapeHtml(l)+'</option>').join('');
function build(){
  if(card) return;
  const side=$('#bb-sidebar'); if(!side) return;
  card=document.createElement('div'); card.className='bb-side-card bb-bt-card bb-mn-card'; card.id='bb-mn-card'; card.hidden=true;
  card.innerHTML=
   '<h3 class="bb-side-title"><span>Mappa</span><button type="button" class="bb-mini-btn" id="bb-mn-close" title="Chiudi il pannello" aria-label="Chiudi il pannello">✕</button></h3>'+
   '<div class="bb-hint" id="bb-mn-none">Seleziona un blocco, un simbolo o un collegamento per cambiarne l\'aspetto. Doppio clic su un blocco per scrivere.</div>'+
   '<div id="bb-mn-node">'+
   '<div class="bb-bt-sec">Forma</div><div class="bb-bt-shapes" id="bb-mn-shapes">'+SHAPES.map(([id,n])=>'<button type="button" data-shape="'+id+'" title="'+escapeHtml(n)+'" aria-label="'+escapeHtml(n)+'">'+shapeIcon(id,28,18)+'</button>').join('')+'</div>'+
   '<div class="bb-bt-row bb-bt-checks"><label title="Il blocco si adatta al testo; se lo ridimensioni a mano il testo si adatta al blocco"><input type="checkbox" id="bb-mn-auto"> Dimensione automatica</label></div>'+
   '<div class="bb-bt-sec">Testo</div>'+
   '<textarea id="bb-mn-text" rows="2" maxlength="'+MAX_CHARS+'" placeholder="Testo del blocco" aria-label="Testo del blocco"></textarea>'+
   '<div class="bb-bt-row"><label for="bb-mn-font">Font</label><select id="bb-mn-font" class="bb-select"></select></div>'+
   '<div class="bb-bt-row bb-bt-checks"><label><input type="checkbox" id="bb-mn-bold"> Grassetto</label><label><input type="checkbox" id="bb-mn-italic"> Corsivo</label><label><input type="checkbox" id="bb-mn-under"> Sottolineato</label></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-tsz" id="bb-mn-tsz-l">Dimensione</label><input type="range" id="bb-mn-tsz" min="6" max="120" step="1"><output id="bb-mn-tsz-o"></output></div>'+
   '<div class="bb-bt-row"><label>Colore (sfumatura da 1 a 5 colori)</label></div><div class="bb-mn-slots" id="bb-mn-tg"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-tso">Contorno testo</label><input type="color" id="bb-mn-tso"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-tsw">Spessore contorno</label><input type="range" id="bb-mn-tsw" min="0" max="3" step="0.1"><output id="bb-mn-tsw-o"></output></div>'+
   '<div class="bb-bt-sec">Blocco</div>'+
   '<div class="bb-bt-row"><label for="bb-mn-sh">Ombra</label><select id="bb-mn-sh" class="bb-select">'+opts(SHADOWS,'soft')+'</select></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-fill">Sfondo</label><input type="color" id="bb-mn-fill"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-fo">Visibilità sfondo</label><input type="range" id="bb-mn-fo" min="0" max="100" step="1"><output id="bb-mn-fo-o"></output></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-bc">Colore bordo</label><input type="color" id="bb-mn-bc"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-bw">Spessore bordo</label><input type="range" id="bb-mn-bw" min="0" max="15" step="1"><output id="bb-mn-bw-o"></output></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-bs">Stile bordo</label><select id="bb-mn-bs" class="bb-select"><option value="solid">Continuo</option><option value="dashed">Tratteggiato</option></select></div>'+
   '</div>'+
   '<div id="bb-mn-sym" hidden>'+
   '<div class="bb-bt-sec">Simbolo</div>'+
   '<div class="bb-bt-row"><label for="bb-mn-sp">Posizione</label><select id="bb-mn-sp" class="bb-select">'+opts(POS,'top-right')+'</select></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-ss">Forma</label><select id="bb-mn-ss" class="bb-select">'+opts(SYM_SHAPES,'circle')+'</select></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-sbg">Sfondo</label><input type="color" id="bb-mn-sbg"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-stc">Colore testo</label><input type="color" id="bb-mn-stc"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-sbc">Contorno</label><input type="color" id="bb-mn-sbc"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-sbw">Spessore contorno</label><input type="range" id="bb-mn-sbw" min="0" max="10" step="1"><output id="bb-mn-sbw-o"></output></div>'+
   '<div class="bb-bt-row bb-bt-actions"><button type="button" class="bb-mini-btn danger" id="bb-mn-sdel">Rimuovi simbolo</button></div>'+
   '</div>'+
   '<div id="bb-mn-edge" hidden>'+
   '<div class="bb-bt-sec">Collegamento</div>'+
   '<div class="bb-bt-row"><label for="bb-mn-ec">Colore linea</label><input type="color" id="bb-mn-ec"></div>'+
   '<div class="bb-bt-row"><label for="bb-mn-es">Tipo di linea</label><select id="bb-mn-es" class="bb-select"><option value="solid">Continua</option><option value="dashed">Tratteggiata</option></select></div>'+
   '<div class="bb-bt-row bb-bt-actions"><button type="button" class="bb-mini-btn" id="bb-mn-erev">⇄ Inverti direzione</button><button type="button" class="bb-mini-btn danger" id="bb-mn-edel">Elimina collegamento</button></div>'+
   '</div>'+
   '<div class="bb-bt-sec" id="bb-mn-lsec">Blocchi della mappa <span class="bb-small" id="bb-mn-lcount"></span></div>'+
   '<ul class="bb-mn-list bb-no-i18n-ul" id="bb-mn-list"></ul>';
  side.insertBefore(card,side.firstChild);
  const on=(id,fn)=>{ const e=q(id); e.addEventListener('input',fn); e.addEventListener('change',fn); };
  ['bb-mn-tsz','bb-mn-tso','bb-mn-tsw','bb-mn-sh','bb-mn-fill','bb-mn-fo','bb-mn-bc','bb-mn-bw','bb-mn-bs','bb-mn-auto','bb-mn-font','bb-mn-bold','bb-mn-italic','bb-mn-under'].forEach(id=>on(id,applyNode));
  q('bb-mn-text').addEventListener('input',applyText);
  ['bb-mn-sp','bb-mn-ss','bb-mn-sbg','bb-mn-stc','bb-mn-sbc','bb-mn-sbw'].forEach(id=>on(id,applySym));
  ['bb-mn-ec','bb-mn-es'].forEach(id=>on(id,applyEdge));
  q('bb-mn-shapes').addEventListener('click',e=>{ const b=e.target.closest('button[data-shape]'); if(b) setShape(b.dataset.shape); });
  q('bb-mn-close').addEventListener('click',closePanel);
  q('bb-mn-sdel').addEventListener('click',removeSymbol);
  q('bb-mn-erev').addEventListener('click',reverseEdge);
  q('bb-mn-edel').addEventListener('click',deleteEdge);
  q('bb-mn-list').addEventListener('click',e=>{ const b=e.target.closest('button[data-nid]'); if(b) goToNode(b.dataset.nid); });
  card.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.stopPropagation(); closePanel(); } });
}
function setShape(type){
  const el=selNode(); if(!el||!TYPES.includes(type)) return;
  const c=read(el), old=c.type; c.type=type;
  // se il colore era quello predefinito della vecchia forma, prende quello della nuova
  if(c.fill===FILL[old]) c.fill=FILL[type];
  write(el,c); render(el); changed(true); fillPanel();
}
function applyNode(){
  if(busy||!card) return; const el=selNode(); if(!el||sel.sym) return;
  const c=read(el);
  c.auto=q('bb-mn-auto').checked?1:0; c.tsz=num(q('bb-mn-tsz').value,c.tsz,6,120); c.tso=q('bb-mn-tso').value; c.tsw=num(q('bb-mn-tsw').value,0,0,3);
  c.sh=q('bb-mn-sh').value; c.fill=q('bb-mn-fill').value; c.fo=Math.round(num(q('bb-mn-fo').value,100,0,100));
  c.bc=q('bb-mn-bc').value; c.bw=num(q('bb-mn-bw').value,c.bw,0,15); c.bs=q('bb-mn-bs').value==='dashed'?'dashed':'solid';
  c.font=FONT.test(q('bb-mn-font').value)?q('bb-mn-font').value:''; c.wt=q('bb-mn-bold').checked?700:400; c.italic=q('bb-mn-italic').checked?1:0; c.under=q('bb-mn-under').checked?1:0;
  write(el,c); render(el); changed(); outputs(c);
  q('bb-mn-tsz-l').textContent=c.auto?'Dimensione':'Dimensione massima'; syncRibbon();
}
/** Il testo si scrive anche dal pannello (come nel Bottone): resta testo semplice, con a capo. */
function applyText(){
  if(busy||!card) return; const el=selNode(); if(!el||sel.sym) return;
  el.querySelector('.bb-mn-tx').innerHTML=toHtml(q('bb-mn-text').value);
  render(el); changed(); refreshList();
}
function fillFonts(){
  const s=q('bb-mn-font'), keep=s.value;
  s.innerHTML='<option value="">Come il documento</option>'+(State.fonts||[]).map(x=>'<option value="'+escapeHtml(x)+'">'+escapeHtml(x)+'</option>').join('');
  s.value=keep;
}
function outputs(c){
  q('bb-mn-tsz-o').textContent=c.tsz+' px'; q('bb-mn-tsw-o').textContent=c.tsw+' px'; q('bb-mn-fo-o').textContent=c.fo+' %'; q('bb-mn-bw-o').textContent=c.bw+' px';
}
function renderSlots(c){
  const box=q('bb-mn-tg'); box.textContent='';
  c.tg.forEach((col,i)=>{
    const w=document.createElement('span'); w.className='bb-mn-slot';
    const inp=document.createElement('input'); inp.type='color'; inp.value=col; inp.setAttribute('aria-label','Colore del testo '+(i+1));
    inp.addEventListener('input',()=>slotEdit(i,inp.value)); w.appendChild(inp);
    if(c.tg.length>1){ const x=document.createElement('button'); x.type='button'; x.className='bb-mini-btn'; x.textContent='×'; x.title='Rimuovi colore'; x.setAttribute('aria-label','Rimuovi colore'); x.addEventListener('click',()=>slotRemove(i)); w.appendChild(x); }
    box.appendChild(w);
  });
  if(c.tg.length<5){ const a=document.createElement('button'); a.type='button'; a.className='bb-mini-btn'; a.textContent='+ Colore'; a.title='Aggiunge un colore alla sfumatura del testo'; a.addEventListener('click',slotAdd); box.appendChild(a); }
}
function slotEdit(i,v){ const el=selNode(); if(!el) return; const c=read(el); c.tg[i]=v; write(el,c); render(el); changed(); }
function slotAdd(){ const el=selNode(); if(!el) return; const c=read(el); if(c.tg.length>=5) return; c.tg.push(c.tg[c.tg.length-1]); write(el,c); render(el); changed(true); renderSlots(c); }
function slotRemove(i){ const el=selNode(); if(!el) return; const c=read(el); if(c.tg.length<2) return; c.tg.splice(i,1); write(el,c); render(el); changed(true); renderSlots(c); }
function applySym(){
  if(busy||!card||!sel.sym) return; const {el,i}=sel.sym, c=read(el), s=c.sym[i]; if(!s) return;
  s.p=q('bb-mn-sp').value; s.s=q('bb-mn-ss').value; s.bg=q('bb-mn-sbg').value; s.tc=q('bb-mn-stc').value; s.bc=q('bb-mn-sbc').value; s.bw=num(q('bb-mn-sbw').value,2,0,10);
  write(el,c); render(el,true); changed(); q('bb-mn-sbw-o').textContent=s.bw+' px';
}
function applyEdge(){
  if(busy||!card) return; const ce=curEdge(); if(!ce) return;
  ce.e.c=q('bb-mn-ec').value; ce.e.s=q('bb-mn-es').value==='dashed'?'dashed':'solid';
  writeEdges(sel.edge.content,ce.list); drawLayer(sel.edge.content); BB.Autosave.mark(); BB.History.scheduleSnapshot(); syncRibbon();
}
function reverseEdge(){
  const ce=curEdge(); if(!ce) return;
  const t=ce.e.f; ce.e.f=ce.e.t; ce.e.t=t; writeEdges(sel.edge.content,ce.list); drawLayer(sel.edge.content);
  BB.Autosave.mark(); BB.History.snapshot();
}
function deleteEdge(){
  const ce=curEdge(); if(!ce) return;
  const c=sel.edge.content; ce.list.splice(sel.edge.i,1); sel.edge=null; writeEdges(c,ce.list); drawLayer(c);
  BB.Autosave.mark(); BB.Stats.update(); BB.History.snapshot(); sync();
}
function fillPanel(){
  if(!card||card.hidden) return;
  busy=true;
  const el=selNode(), sy=!!(el&&sel.sym), ed=curEdge();
  q('bb-mn-node').hidden=!(el&&!sy); q('bb-mn-sym').hidden=!sy; q('bb-mn-edge').hidden=!ed; q('bb-mn-none').hidden=!!(el||ed);
  if(el&&!sy){
    const c=read(el);
    q('bb-mn-shapes').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.shape===c.type));
    fillFonts();
    if(c.font&&![...q('bb-mn-font').options].some(o=>o.value===c.font)){ const o=document.createElement('option'); o.value=o.textContent=c.font; q('bb-mn-font').appendChild(o); }
    q('bb-mn-font').value=c.font; q('bb-mn-bold').checked=c.wt>=600; q('bb-mn-italic').checked=!!c.italic; q('bb-mn-under').checked=!!c.under;
    q('bb-mn-tsz-l').textContent=c.auto?'Dimensione':'Dimensione massima';
    if(document.activeElement!==q('bb-mn-text')) q('bb-mn-text').value=toText(el.querySelector('.bb-mn-tx').innerHTML);
    q('bb-mn-auto').checked=!!c.auto; q('bb-mn-tsz').value=c.tsz; q('bb-mn-tso').value=c.tso; q('bb-mn-tsw').value=c.tsw; q('bb-mn-sh').value=c.sh;
    q('bb-mn-fill').value=c.fill; q('bb-mn-fo').value=c.fo; q('bb-mn-bc').value=c.bc; q('bb-mn-bw').value=c.bw; q('bb-mn-bs').value=c.bs;
    outputs(c); renderSlots(c);
  } else if(sy){
    const s=read(el).sym[sel.sym.i];
    if(s){ q('bb-mn-sp').value=s.p; q('bb-mn-ss').value=s.s; q('bb-mn-sbg').value=s.bg; q('bb-mn-stc').value=s.tc; q('bb-mn-sbc').value=s.bc; q('bb-mn-sbw').value=s.bw; q('bb-mn-sbw-o').textContent=s.bw+' px'; }
  }
  if(ed){ q('bb-mn-ec').value=ed.e.c; q('bb-mn-es').value=ed.e.s; }
  busy=false;
  refreshList();
}
function refreshList(){
  if(!card||card.hidden) return;
  const ul=q('bb-mn-list'); ul.textContent='';
  let n=0; const cur=selNode();
  State.pages.forEach((p,pi)=>p.content.querySelectorAll(':scope>.bb-mnode').forEach(el=>{
    n++; const c=read(el), li=document.createElement('li'), b=document.createElement('button');
    b.type='button'; b.dataset.nid=ensureId(el); b.className='bb-mn-li'+(el===cur?' on':'');
    const sw=document.createElement('span'); sw.className='bb-mn-sw'; sw.style.background=c.fill; sw.style.borderColor=c.bc;
    const tx=document.createElement('span'); tx.className='bb-mn-lt bb-no-i18n'; tx.textContent=plain(el.querySelector('.bb-mn-tx')?el.querySelector('.bb-mn-tx').innerHTML:'')||'Blocco senza testo';
    const pg=document.createElement('span'); pg.className='bb-small bb-no-i18n'; pg.textContent='p. '+(pi+1);
    b.appendChild(sw); b.appendChild(tx); b.appendChild(pg); li.appendChild(b); ul.appendChild(li);
  }));
  if(!n){ const li=document.createElement('li'); li.className='bb-mn-empty'; li.textContent='Nessun blocco: inseriscine uno dalla scheda Mappe Semplici.'; ul.appendChild(li); }
  q('bb-mn-lcount').textContent=n?'('+n+')':'';
}
function goToNode(id){
  for(let pi=0;pi<State.pages.length;pi++){
    const el=nodeIn(State.pages[pi].content,id);
    if(el){ Pages.focusPage(pi); Media.select(el); el.scrollIntoView({block:'center',behavior:'smooth'}); return; }
  }
}
const mapsTab=()=>{ const t=$('.bb-tab.active'); return !!t&&t.dataset.tab==='maps'; };
function openPanel(){
  build(); if(!card) return;
  card.hidden=false;
  const side=$('#bb-sidebar'); if(side&&side.classList.contains('bb-hidden')) side.classList.remove('bb-hidden');
  fillPanel();
}
function closePanel(){ if(card) card.hidden=true; }

/* ------------------------------------------------------------------ scheda del ribbon */
const rb=id=>document.getElementById(id);
function buildRibbon(){
  const panel=$('.bb-panel[data-panel="maps"]'); if(!panel) return;
  const group=(label,bodyHtml)=>{ const g=document.createElement('div'); g.className='bb-group'; g.innerHTML='<div class="bb-group-body">'+bodyHtml+'</div><div class="bb-group-label">'+label+'</div>'; panel.appendChild(g); return g; };
  BBUI.icon('ico-mn-link','<circle cx="6" cy="12" r="3"/><circle cx="18" cy="12" r="3"/><line x1="9" y1="12" x2="15" y2="12"/>');
  BBUI.icon('ico-mn-swap','<polyline points="7 7 3 11 7 15"/><line x1="3" y1="11" x2="21" y2="11"/><polyline points="17 9 21 13 17 17" transform="translate(0 -2)"/><line x1="3" y1="15" x2="21" y2="15" transform="translate(0 0)"/>');
  BBUI.icon('ico-mn-edit','<path d="M4 20h4L19 9l-4-4L4 16z"/><line x1="13" y1="7" x2="17" y2="11"/>');
  BBUI.icon('ico-mn-props','<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2" fill="var(--chrome-2)"/><circle cx="15" cy="12" r="2" fill="var(--chrome-2)"/><circle cx="8" cy="17" r="2" fill="var(--chrome-2)"/>');
  BBUI.icon('ico-mn-list','<line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>');
  const big=(id,label,icon,title)=>'<button type="button" class="bb-btn big" id="'+id+'" title="'+escapeHtml(title)+'"><svg class="bb-ico bb-big-ico"><use href="#'+icon+'"></use></svg>'+escapeHtml(label)+'</button>';
  const row=(label,inner)=>'<div class="bb-group-row"><span class="bb-small bb-mn-rl">'+label+'</span>'+inner+'</div>';
  group('Blocchi','<div class="bb-mn-shapes-grid" role="group" aria-label="Blocchi">'+SHAPES.map(([id,n])=>
    '<button type="button" class="bb-mn-shape-btn" draggable="true" data-shape="'+id+'" title="'+escapeHtml(n)+' — clic per inserire, oppure trascinalo sulla pagina" aria-label="'+escapeHtml(n)+'">'+shapeIcon(id,30,20)+'<span>'+escapeHtml(n==='Parallelogramma'?'Parallelog.':n)+'</span></button>').join('')+'</div>');
  group('Simboli','<div class="bb-mn-sym-grid" role="group" aria-label="Simboli">'+SYMBOLS.map(s=>'<button type="button" class="bb-mn-sym-btn" data-sym="'+s+'" title="Aggiunge «'+s+'» al blocco selezionato (massimo '+MAX_SYM+')">'+s+'</button>').join('')+'</div>');
  group('Collegamenti',
    big('bb-mn-link-btn','Collega','ico-mn-link','Collega il blocco selezionato a un altro: clicca poi il blocco di destinazione (o trascina il cerchio + accanto al blocco)')+
    big('bb-mn-rev-btn','Inverti','ico-mn-swap','Inverte la direzione del collegamento selezionato')+
    '<div class="bb-group-rows">'+
      row('Colore','<input type="color" id="bb-mn-r-ec" class="bb-mn-rcolor" aria-label="Colore del collegamento">')+
      row('Linea','<select id="bb-mn-r-es" class="bb-select" aria-label="Tipo di linea"><option value="solid">Continua</option><option value="dashed">Tratteggiata</option></select>')+
    '</div>');
  group('Testo',
    big('bb-mn-edit-btn','Modifica testo','ico-mn-edit','Scrive dentro il blocco selezionato (anche con doppio clic o Invio)')+
    '<div class="bb-group-rows">'+
      '<div class="bb-group-row"><select id="bb-mn-r-font" class="bb-select bb-mn-rfont" aria-label="Font del testo del blocco"></select>'+
      '<input type="number" id="bb-mn-r-sz" class="bb-input bb-mn-rsz" min="6" max="120" step="1" aria-label="Dimensione del testo del blocco" title="Dimensione del testo"></div>'+
      '<div class="bb-group-row"><button type="button" class="bb-btn bb-mn-tg" id="bb-mn-r-b" title="Grassetto" aria-label="Grassetto"><b>B</b></button>'+
      '<button type="button" class="bb-btn bb-mn-tg" id="bb-mn-r-i" title="Corsivo" aria-label="Corsivo"><i>I</i></button>'+
      '<button type="button" class="bb-btn bb-mn-tg" id="bb-mn-r-u" title="Sottolineato" aria-label="Sottolineato"><u>U</u></button>'+
      '<input type="color" id="bb-mn-r-tc" class="bb-mn-rcolor" aria-label="Colore del testo del blocco" title="Colore del testo"></div>'+
    '</div>');
  group('Blocco',
    '<div class="bb-group-rows">'+
      row('Sfondo','<input type="color" id="bb-mn-r-fill" class="bb-mn-rcolor" aria-label="Sfondo del blocco">')+
      row('Bordo','<input type="color" id="bb-mn-r-bc" class="bb-mn-rcolor" aria-label="Bordo del blocco">')+
    '</div><div class="bb-group-rows">'+
      row('Ombra','<select id="bb-mn-r-sh" class="bb-select" aria-label="Ombra del blocco">'+opts(SHADOWS,'soft')+'</select>')+
    '</div>');
  group('Pannelli',
    big('bb-mn-props-btn','Proprietà','ico-mn-props','Apre il pannello con tutte le proprietà del blocco, del simbolo o del collegamento selezionato')+
    big('bb-mn-listbtn','Elenco','ico-mn-list','Elenco di tutti i blocchi della mappa: un clic porta al blocco'));
  // inserimento: clic o trascinamento
  panel.querySelectorAll('.bb-mn-shape-btn').forEach(b=>{
    b.addEventListener('click',()=>insert(b.dataset.shape));
    b.addEventListener('dragstart',e=>{ e.dataTransfer.setData('application/x-bb-mnode',b.dataset.shape); e.dataTransfer.setData('text/plain',''); e.dataTransfer.effectAllowed='copy'; });
  });
  panel.querySelectorAll('.bb-mn-sym-btn').forEach(b=>b.addEventListener('click',()=>addSymbol(b.dataset.sym)));
  rb('bb-mn-link-btn').addEventListener('click',()=>startLinkMode());
  rb('bb-mn-rev-btn').addEventListener('click',reverseEdge);
  rb('bb-mn-edit-btn').addEventListener('click',()=>startEdit());
  rb('bb-mn-props-btn').addEventListener('click',()=>{ openPanel(); });
  rb('bb-mn-listbtn').addEventListener('click',()=>{ openPanel(); const l=rb('bb-mn-lsec'); if(l) l.scrollIntoView({block:'start'}); });
  const rnode=(id,key)=>{ const e=rb(id); const h=()=>{ const el=selNode(); if(!el) return; const c=read(el); if(key==='tc') c.tg=[e.value]; else c[key]=e.value; write(el,c); render(el); changed(); if(card&&!card.hidden) fillPanel(); }; e.addEventListener('input',h); e.addEventListener('change',h); };
  rnode('bb-mn-r-fill','fill'); rnode('bb-mn-r-bc','bc'); rnode('bb-mn-r-tc','tc'); rnode('bb-mn-r-sh','sh'); rnode('bb-mn-r-font','font');
  const rsz=rb('bb-mn-r-sz'); const hsz=()=>{ const el=selNode(); if(!el||rsz.value==='') return; const c=read(el); c.tsz=num(rsz.value,c.tsz,6,120); write(el,c); render(el); changed(); if(card&&!card.hidden) fillPanel(); };
  rsz.addEventListener('input',hsz); rsz.addEventListener('change',()=>{ hsz(); syncRibbon(); });
  [['bb-mn-r-b','bold'],['bb-mn-r-i','italic'],['bb-mn-r-u','under']].forEach(([id,k])=>rb(id).addEventListener('click',()=>toggleFlag(k)));
  const redge=()=>{ const ce=curEdge(); if(!ce) return; ce.e.c=rb('bb-mn-r-ec').value; ce.e.s=rb('bb-mn-r-es').value==='dashed'?'dashed':'solid'; writeEdges(sel.edge.content,ce.list); drawLayer(sel.edge.content); BB.Autosave.mark(); BB.History.scheduleSnapshot(); if(card&&!card.hidden) fillPanel(); };
  ['bb-mn-r-ec','bb-mn-r-es'].forEach(id=>{ rb(id).addEventListener('input',redge); rb(id).addEventListener('change',redge); });
  syncRibbon();
}
/** Abilita solo i comandi che servono alla selezione attuale e ne mostra i valori. */
function toggleFlag(k){
  const el=selNode(); if(!el) return; const c=read(el); if(k==='bold') c.wt=c.wt>=600?400:700; else c[k]=c[k]?0:1; write(el,c); render(el); changed(true); syncRibbon(); if(card&&!card.hidden) fillPanel();
}
function fillRibbonFonts(){
  const s=rb('bb-mn-r-font'); if(!s) return; const keep=s.value, c=selNode()?read(selNode()):null;
  s.innerHTML='<option value="">Come il documento</option>'+(State.fonts||[]).map(x=>'<option value="'+escapeHtml(x)+'">'+escapeHtml(x)+'</option>').join('');
  if(c&&c.font&&![...s.options].some(o=>o.value===c.font)){ const o=document.createElement('option'); o.value=o.textContent=c.font; s.appendChild(o); }
  s.value=c?c.font:keep;
}
function syncRibbon(){
  if(!rb('bb-mn-link-btn')) return;
  const el=selNode(), ed=curEdge();
  document.querySelectorAll('.bb-mn-sym-btn').forEach(b=>{ b.disabled=!el; });
  ['bb-mn-link-btn','bb-mn-edit-btn','bb-mn-r-fill','bb-mn-r-bc','bb-mn-r-tc','bb-mn-r-sh','bb-mn-r-font','bb-mn-r-sz','bb-mn-r-b','bb-mn-r-i','bb-mn-r-u'].forEach(id=>{ rb(id).disabled=!el; });
  ['bb-mn-rev-btn','bb-mn-r-ec','bb-mn-r-es'].forEach(id=>{ rb(id).disabled=!ed; });
  if(el){ const c=read(el); fillRibbonFonts(); if(document.activeElement!==rb('bb-mn-r-sz')) rb('bb-mn-r-sz').value=Math.round(c.tsz);
    [['bb-mn-r-b',c.bold],['bb-mn-r-i',c.italic],['bb-mn-r-u',c.under]].forEach(([id,v])=>{ rb(id).classList.toggle('on',!!v); rb(id).setAttribute('aria-pressed',v?'true':'false'); });
    rb('bb-mn-r-fill').value=c.fill; rb('bb-mn-r-bc').value=c.bc; rb('bb-mn-r-tc').value=c.tg[0]; rb('bb-mn-r-sh').value=c.sh; }
  if(ed){ rb('bb-mn-r-ec').value=ed.e.c; rb('bb-mn-r-es').value=ed.e.s; }
}
function sync(open){
  syncRibbon(); placeLink();
  if(open&&mapsTab()&&(selNode()||curEdge())) openPanel();
  else fillPanel();
}

/* ------------------------------------------------------------------ collegare: cerchio «+» accanto al blocco e modalità «Collega» */
let linkEl=null, tempSvg=null, linkMode=null;
function ensureLinkUi(){
  if(linkEl) return;
  linkEl=document.createElement('div'); linkEl.id='bb-mn-link'; linkEl.className='bb-chrome'; linkEl.textContent='+'; linkEl.setAttribute('role','button');
  linkEl.title='Trascina su un altro blocco per collegarli'; linkEl.setAttribute('aria-label','Collega a un altro blocco: trascina su un altro blocco'); linkEl.hidden=true;
  document.body.appendChild(linkEl);
  tempSvg=el$('svg',{id:'bb-mn-temp'}); tempSvg.appendChild(el$('path',{fill:'none',stroke:ACCENT,'stroke-width':3,'stroke-dasharray':'6,5'})); document.body.appendChild(tempSvg); tempSvg.style.display='none';
  linkEl.addEventListener('mousedown',e=>{ if(e.button!==0) return; e.preventDefault(); e.stopPropagation(); const el=selNode(); if(el) beginDrag(el,e); });
}
function placeLink(){
  ensureLinkUi();
  const el=selNode();
  if(!el||editing||!el.isConnected){ linkEl.hidden=true; return; }
  const r=el.getBoundingClientRect(), ar=document.getElementById('bb-editor-area').getBoundingClientRect();
  const x=r.right+20, y=r.top+r.height/2;
  linkEl.hidden=!(y>ar.top&&y<ar.bottom&&x>ar.left&&x<ar.right);
  linkEl.style.left=(x-11)+'px'; linkEl.style.top=(y-11)+'px';
}
function nodeAt(x,y,not){
  return document.elementsFromPoint(x,y).map(e=>e.closest&&e.closest('.bb-mnode')).find(n=>n&&n!==not&&n.closest('#bb-pages-scaler'))||null;
}
function beginDrag(src,e0){
  const r=src.getBoundingClientRect(), x0=r.left+r.width/2, y0=r.top+r.height/2;
  const path=tempSvg.firstChild; tempSvg.style.display='block'; document.body.classList.add('bb-mn-connecting');
  let over=null;
  const move=ev=>{
    path.setAttribute('d','M'+x0+' '+y0+'L'+ev.clientX+' '+ev.clientY);
    const n=nodeAt(ev.clientX,ev.clientY,src);
    if(n!==over){ if(over) over.classList.remove('bb-mn-target'); over=n; if(over) over.classList.add('bb-mn-target'); }
  };
  const up=ev=>{
    document.removeEventListener('mousemove',move); document.removeEventListener('mouseup',up);
    tempSvg.style.display='none'; document.body.classList.remove('bb-mn-connecting'); if(over) over.classList.remove('bb-mn-target');
    const n=nodeAt(ev.clientX,ev.clientY,src);
    if(n) connect(src,n);
  };
  document.addEventListener('mousemove',move); document.addEventListener('mouseup',up); move(e0);
}
/** Il clic che segue un mousedown già gestito qui (simbolo, linea, destinazione del collegamento) non deve selezionare altro. */
function swallowClick(){
  const h=ev=>{ ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener('click',h,true);
  // il clic (se c'è) arriva subito dopo il rilascio del mouse: poi il filtro si toglie
  document.addEventListener('mouseup',()=>setTimeout(()=>document.removeEventListener('click',h,true),0),{capture:true,once:true});
}
function startLinkMode(){
  const el=selNode(); if(!el){ toast('Seleziona prima il blocco da cui parte il collegamento','warn'); return; }
  linkMode={src:el}; document.body.classList.add('bb-mn-linking','bb-mn-connecting');
  toast('Clicca il blocco di destinazione (Esc per annullare)','ok');
}
function endLinkMode(){ linkMode=null; document.body.classList.remove('bb-mn-linking','bb-mn-connecting'); }

/* ------------------------------------------------------------------ eventi */
const origSelect=Media.select;
Media.select=function(o){
  const tb=document.getElementById('bb-img-toolbar');
  tb.classList.remove('bb-mn-tb');
  origSelect.call(this,o);
  if(!isNode(o)) return;
  // barra piccola e ordinata per i blocchi della mappa: scrivere, collegare, ruotare, duplicare, eliminare (la misura si cambia dalle maniglie)
  tb.classList.add('bb-mn-tb'); tb.textContent='';
  const mk=(label,fn,title,cls)=>{ const b=document.createElement('button'); b.type='button'; b.textContent=label; if(title){ b.title=title; b.setAttribute('aria-label',title); } if(cls) b.className=cls; b.onclick=e=>{ e.preventDefault(); e.stopPropagation(); fn(); }; return b; };
  const sep=()=>{ const x=document.createElement('span'); x.className='bb-mn-tb-sep'; return x; };
  tb.appendChild(mk('✎ Testo',()=>startEdit(o),'Scrive dentro il blocco'));
  tb.appendChild(mk('🔗 Collega',()=>startLinkMode(),'Collega questo blocco a un altro'));
  tb.appendChild(mk('⚙',()=>openPanel(),'Proprietà'));
  tb.appendChild(sep());
  tb.appendChild(mk('↶',()=>Media.rotateBy(-90),'Ruota di 90° a sinistra'));
  tb.appendChild(mk('↷',()=>Media.rotateBy(90),'Ruota di 90° a destra'));
  tb.appendChild(mk('⧉',()=>duplicate(o),'Duplica'));
  tb.appendChild(sep());
  tb.appendChild(mk('🗑',()=>Media.remove(),'Elimina','danger'));
  Media._positionToolbar();
};
const origUpd=Media._updateHandles;
Media._updateHandles=function(){ const r=origUpd.apply(this,arguments); try{ placeLink(); }catch(e){} return r; };
const origAfter=Media._after;
Media._after=function(){ try{ reconcile(); drawAll(); }catch(e){ console.error(e); } return origAfter.apply(this,arguments); };

BB.on('mediaSelect',o=>{
  if(editing&&editing!==o) endEdit();
  clearSym(); if(sel.edge){ const c=sel.edge.content; sel.edge=null; if(c.isConnected) drawLayer(c); }
  if(isNode(o)){ o._mnc=o.closest('.bb-page-content'); sync(true); } else { sync(); }
});
BB.on('mediaDeselect',()=>{ endEdit(); clearSym(); sync(); });
BB.on('floatMove',o=>{
  if(!isNode(o)) return;
  const c=o.closest('.bb-page-content');
  if(o._mnc&&o._mnc!==c&&o._mnc.isConnected) drawLayer(o._mnc);
  o._mnc=c; if(c) drawLayer(c);
  placeLink();
});
BB.on('floatResize',o=>{
  if(!isNode(o)) return;
  const c=read(o); if(c.auto){ c.auto=0; write(o,c); }           // ridimensionato a mano: da ora il testo si adatta al blocco
  render(o); if(card&&!card.hidden) fillPanel();
});
['deserialized','restyle','ready'].forEach(ev=>BB.on(ev,()=>{ endEdit(); sel.sym=null; sel.edge=null; renderAll(); }));
BB.on('renumber',()=>{ try{ reconcile(); drawAll(); }catch(e){} });
if(document.fonts&&document.fonts.ready) document.fonts.ready.then(()=>{ try{ renderAll(); }catch(e){} });

BB.on('init',()=>{
  buildRibbon();
  const area=document.getElementById('bb-editor-area');
  // il testo del blocco si scrive in loco: a ogni lettera il blocco si adatta e i collegamenti lo seguono
  area.addEventListener('input',e=>{
    const tx=e.target.closest&&e.target.closest('.bb-mn-tx'); if(!tx||!editing) return;
    render(editing,false); placeLink(); Media._positionToolbar(); Media._updateHandles();
    if(card&&!card.hidden&&document.activeElement!==q('bb-mn-text')){ busy=true; q('bb-mn-text').value=toText(editing.querySelector('.bb-mn-tx').innerHTML); busy=false; }
  });
  area.addEventListener('dblclick',e=>{
    const sy=e.target.closest&&e.target.closest('.bb-mn-sym'); if(sy) return;
    const n=e.target.closest&&e.target.closest('.bb-mnode'); if(n){ e.preventDefault(); startEdit(n); }
  });
  // catturati prima di quelli di Media: simboli, collegamenti, scrittura nel blocco
  area.addEventListener('mousedown',e=>{
    const t=e.target; if(!t||!t.closest) return;
    if(linkMode&&e.button===0){
      const n=nodeAt(e.clientX,e.clientY,linkMode.src); const src=linkMode.src; endLinkMode();
      if(n){ e.preventDefault(); e.stopPropagation(); swallowClick(); connect(src,n); }
      return;
    }
    const tx=t.closest('.bb-mn-tx');
    if(tx&&editing&&editing.contains(tx)){ e.stopPropagation(); return; }              // dentro il testo in modifica: caret normale
    const sy=t.closest('.bb-mn-sym');
    if(sy){ e.preventDefault(); e.stopPropagation(); swallowClick(); const n=sy.closest('.bb-mnode'); selectSym(n,parseInt(sy.dataset.bbSi,10)||0); return; }
    const hit=t.closest('.bb-medge-hit');
    if(hit){ e.preventDefault(); e.stopPropagation(); swallowClick(); const g=hit.closest('.bb-medge'), c=hit.closest('.bb-page-content'); endEdit(); selectEdge(c,parseInt(g.dataset.i,10)||0); return; }
    if(sel.edge) clearEdge();
    if(editing&&!t.closest('.bb-mnode')) endEdit();
  },true);
  // clic fuori dal testo in modifica (non sul ribbon, che deve poter applicare grassetto/corsivo alla selezione)
  document.addEventListener('mousedown',e=>{
    if(!editing) return; const t=e.target;
    if(editing.contains(t)||(t.closest&&t.closest('#bb-ribbon,#bb-sidebar,#bb-menubar,.bb-modal'))) return;
    endEdit();
  },true);
  // trascinamento dalla scheda: il blocco si crea dove lo si lascia
  area.addEventListener('dragover',e=>{ if(e.dataTransfer&&[...e.dataTransfer.types].includes('application/x-bb-mnode')){ e.preventDefault(); e.dataTransfer.dropEffect='copy'; } });
  area.addEventListener('drop',e=>{
    if(!e.dataTransfer||![...e.dataTransfer.types].includes('application/x-bb-mnode')) return;
    e.preventDefault(); e.stopPropagation();
    const type=e.dataTransfer.getData('application/x-bb-mnode'), pel=Media._pageAt(e.clientX,e.clientY,null);
    if(!pel){ toast('Lascia il blocco sopra una pagina','warn'); return; }
    insert(type,{page:State.pages.find(p=>p.el===pel),x:e.clientX,y:e.clientY});
  },true);
  // dentro il testo del blocco i tasti sono solo del testo (niente a capo di pagina, niente selezione di tutto il documento);
  // le scorciatoie con Ctrl restano a BlaBla; l'incolla è sempre testo semplice
  area.addEventListener('keydown',e=>{
    if(!editing||!e.target.closest||!e.target.closest('.bb-mn-tx')) return;
    if(!e.ctrlKey&&!e.metaKey) e.stopPropagation();
  },true);
  area.addEventListener('paste',e=>{
    if(!editing||!e.target.closest||!e.target.closest('.bb-mn-tx')) return;
    e.preventDefault(); e.stopPropagation();
    const t=strip((e.clipboardData&&e.clipboardData.getData('text/plain'))||'').slice(0,MAX_CHARS);
    if(t) document.execCommand('insertText',false,t);
  },true);
  area.addEventListener('scroll',placeLink,{passive:true});
  window.addEventListener('resize',placeLink);
  document.querySelectorAll('.bb-tab').forEach(t=>t.addEventListener('click',()=>{ if(t.dataset.tab==='maps'&&(selNode()||curEdge())) openPanel(); }));
});
// tastiera: prima del gestore generale (che con Canc eliminerebbe tutto il blocco)
window.addEventListener('keydown',e=>{
  if(document.body.classList.contains('bb-presenting')) return;
  const t=e.target;
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key||'').toLowerCase()==='a'&&editing&&t&&t.closest&&t.closest('.bb-mn-tx')){
    // «Seleziona tutto» dentro il blocco = tutto il testo del blocco (non l'intero documento)
    e.preventDefault(); e.stopPropagation();
    const r=document.createRange(); r.selectNodeContents(editing.querySelector('.bb-mn-tx')); const sl=window.getSelection(); sl.removeAllRanges(); sl.addRange(r);
    return;
  }
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&editing&&t&&t.closest&&t.closest('.bb-mn-tx')&&['b','i','u'].includes((e.key||'').toLowerCase())){
    // grassetto, corsivo e sottolineato valgono per tutto il testo del blocco
    e.preventDefault(); e.stopPropagation(); toggleFlag({b:'bold',i:'italic',u:'under'}[e.key.toLowerCase()]); return;
  }
  if(e.key==='Escape'){
    if(linkMode){ endLinkMode(); e.preventDefault(); e.stopPropagation(); return; }
    if(editing){ e.preventDefault(); e.stopPropagation(); const el=editing; endEdit(); if(Media.selected!==el) Media.select(el); return; }
    if(sel.edge){ clearEdge(); return; }
    if(sel.sym){ clearSym(); sync(); return; }
  }
  if(t&&t.closest&&t.closest('input,textarea,select,[contenteditable="true"]:not(.bb-page-content)')) return;
  if($('#bb-modal-back')&&$('#bb-modal-back').classList.contains('open')) return;
  if((e.key==='Delete'||e.key==='Backspace')&&!e.ctrlKey&&!e.metaKey){
    if(sel.sym){ e.preventDefault(); e.stopPropagation(); removeSymbol(); return; }
    if(sel.edge){ e.preventDefault(); e.stopPropagation(); deleteEdge(); return; }
  }
  if((e.key==='Enter'||e.key==='F2')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&selNode()&&!editing){
    e.preventDefault(); e.stopPropagation(); startEdit();
  }
},true);

BB.Maps={SHAPES,SYMBOLS,POS,TYPES,DEF,read,write,render,renderAll,cleanHtml,create,insert,duplicate,connect,edgesOf,addSymbol,removeSymbol,
  startEdit,endEdit,openPanel,closePanel,exitPoint,shapePath,reconcile,drawAll,selectEdge,isNode,sel,layerOf};
})();
