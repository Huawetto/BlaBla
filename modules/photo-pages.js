/* Impagina foto: sotto-strumento per mettere piu' foto nelle pagine del documento (poi esportabili in PDF).
   Si scelgono le foto (da file o dalle immagini gia' nel documento), si seleziona quali usare, si sceglie la
   disposizione (1, 2, 3, 4... per pagina, o righe x colonne a piacere), margini, spazio tra le foto, adattamento,
   didascalie e qualita'; l'anteprima mostra le pagine; "Crea" costruisce le pagine con le foto come immagini LIBERE
   (si spostano, anche tra le pagine, si ruotano e si ridimensionano una per una); sono gia' alla dimensione reale con
   cui compaiono: documento e PDF restano leggeri. */
(function(){
'use strict';
const {State,Pages,toast,showLoading,hideLoading,setLoadingSub,MM2PX,PAGE_MM}=BB;
const esc=s=>BB.escapeHtml(String(s));
const KEY='bb-photos-cfg';

/* ---------------------------------------------------------------- disposizioni
   cells: [riga, colonna, righe occupate, colonne occupate] nella griglia rows x cols. */
const PRESETS=[
  {id:'1',  name:'1 per pagina',                rows:1,cols:1},
  {id:'2v', name:'2: una sopra l\'altra',       rows:2,cols:1},
  {id:'2h', name:'2: affiancate',               rows:1,cols:2},
  {id:'3v', name:'3 in colonna',                rows:3,cols:1},
  {id:'3h', name:'3 affiancate',                rows:1,cols:3},
  {id:'3a', name:'1 grande sopra + 2',          rows:2,cols:2,cells:[[0,0,1,2],[1,0,1,1],[1,1,1,1]]},
  {id:'3b', name:'2 sopra + 1 grande',          rows:2,cols:2,cells:[[0,0,1,1],[0,1,1,1],[1,0,1,2]]},
  {id:'3c', name:'1 grande a sinistra + 2',     rows:2,cols:2,cells:[[0,0,2,1],[0,1,1,1],[1,1,1,1]]},
  {id:'4',  name:'4 in griglia (2×2)',          rows:2,cols:2},
  {id:'4v', name:'4 in colonna',                rows:4,cols:1},
  {id:'4h', name:'4 affiancate',                rows:1,cols:4},
  {id:'6',  name:'6 in griglia (2×3)',          rows:3,cols:2},
  {id:'9',  name:'9 in griglia (3×3)',          rows:3,cols:3},
  {id:'custom',name:'Personalizzata',            custom:true}
];
const DEFAULTS={preset:'2v',rows:2,cols:2,pageSize:'A4',orient:'auto',margin:10,gap:6,fit:'contain',caption:'none',border:false,quality:'high',dest:'new'};
let cfg=Object.assign({},DEFAULTS);
try{ Object.assign(cfg,JSON.parse(localStorage.getItem(KEY)||'{}')); }catch(e){}
const saveCfg=()=>{ try{ localStorage.setItem(KEY,JSON.stringify(cfg)); }catch(e){} };

let photos=[];                  // {id,name,file,thumb,w,h,rot,sel,fromDoc}
let uid=0, cur=0, lastClicked=-1, root=null, dragId=null;

/* ---------------------------------------------------------------- geometria (condivisa da anteprima e creazione) */
function gridSpec(c){
  const p=PRESETS.find(x=>x.id===c.preset)||PRESETS[1];
  const rows=p.custom?Math.max(1,Math.min(6,+c.rows||1)):p.rows, cols=p.custom?Math.max(1,Math.min(6,+c.cols||1)):p.cols;
  let cells;
  if(p.cells) cells=p.cells.map(([r,cc,rs,cs])=>({r,c:cc,rs,cs}));
  else { cells=[]; for(let r=0;r<rows;r++) for(let k=0;k<cols;k++) cells.push({r,c:k,rs:1,cs:1}); }
  return {rows,cols,cells};
}
const sel=()=>photos.filter(p=>p.sel);
const dimsOf=p=>(p.rot%180===0)?[p.w,p.h]:[p.h,p.w];

function docEmpty(){
  return State.pages.length===1 && !State.pages[0].content.querySelector('img,table,.bb-cbtn,.bb-mnode') && State.pages[0].content.textContent.replace(/\s+/g,'').length<2;
}
/** Zona utile della pagina e margini, in mm/px, per la destinazione scelta. */
function pageGeom(c,orient){
  const append=c.dest==='append' && !docEmpty();
  let size=append?State.pageSize:c.pageSize, o=append?State.orient:orient;
  let [pw,ph]=PAGE_MM[size]||PAGE_MM.A4; if(o==='landscape') [pw,ph]=[ph,pw];
  let mt,mb,ml,mr;
  if(append){ ({top:mt,bottom:mb,left:ml,right:mr}=State.margins); }
  else { const m=Math.max(0,c.margin-c.gap/2); mt=mb=ml=mr=m; }
  return {append,size,orient:o,pw,ph,mt,mb,ml,mr,
    contentW:Math.floor((pw-ml-mr)*MM2PX), contentH:Math.floor((ph-mt-mb)*MM2PX)-6};
}
/** Piano d'impaginazione: per ogni pagina, le caselle con posizione, foto e dimensione con cui compare. */
function plan(c,list,orient){
  const g=pageGeom(c,orient), sp=gridSpec(c), per=sp.cells.length;
  const capH=c.caption!=='none'?16:0, P=Math.round(c.gap*MM2PX/2), borderPx=c.border?2:0;
  const colW=[], rowH=[];
  const cw=Math.floor(g.contentW/sp.cols), rh=Math.floor(g.contentH/sp.rows);
  for(let i=0;i<sp.cols;i++) colW.push(i===sp.cols-1?g.contentW-cw*(sp.cols-1):cw);
  for(let i=0;i<sp.rows;i++) rowH.push(rh);
  const pages=[];
  const nPages=Math.max(1,Math.ceil(list.length/per));
  for(let pi=0;pi<nPages;pi++){
    const slots=sp.cells.map((cell,k)=>{
      const x=colW.slice(0,cell.c).reduce((a,b)=>a+b,0), y=rowH.slice(0,cell.r).reduce((a,b)=>a+b,0);
      const w=colW.slice(cell.c,cell.c+cell.cs).reduce((a,b)=>a+b,0), h=rowH.slice(cell.r,cell.r+cell.rs).reduce((a,b)=>a+b,0);
      const photo=list[pi*per+k]||null;
      const innerW=Math.max(10,w-2*P-borderPx), innerH=Math.max(10,h-2*P-capH-borderPx);
      let dw=innerW, dh=innerH;
      if(photo && c.fit==='contain'){
        const [pw,ph]=dimsOf(photo), s=Math.min(innerW/pw,innerH/ph);
        dw=Math.max(1,Math.round(pw*s)); dh=Math.max(1,Math.round(ph*s));
      }
      return {cell,x,y,w,h,photo,innerW,innerH,dw,dh,index:pi*per+k};
    });
    pages.push({slots});
  }
  return {geom:g,sp,colW,rowH,P,capH,borderPx,per,pages};
}
/** Orientamento "automatico": quello in cui le foto della prima pagina occupano piu' spazio. */
function bestOrient(c,list){
  if(c.dest==='append'&&!docEmpty()) return State.orient;
  const first=list.slice(0,gridSpec(c).cells.length); if(!first.length) return 'portrait';
  const score=o=>plan(c,first,o).pages[0].slots.reduce((a,s)=>a+(s.photo?s.dw*s.dh:0),0);
  return score('landscape')>score('portrait')*1.02?'landscape':'portrait';
}
const orientFor=(c,list)=>c.orient==='auto'?bestOrient(c,list):c.orient;

/* ---------------------------------------------------------------- foto: lettura e miniature */
async function addFiles(files){
  const list=[...files].filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|gif|webp|bmp)$/i.test(f.name));
  if(!list.length){ toast('Scegli file immagine (JPG, PNG, WebP…)','err'); return; }
  let n=0;
  for(const f of list){
    try{ await addPhoto(f,f.name,false); n++; }catch(e){ console.warn('Foto non leggibile',f.name,e); }
    renderList(); renderPreview();
  }
  if(n<list.length) toast((list.length-n)+' file non letti (formato non supportato)','err');
}
/** Miniatura gia' ruotata (per elenco e anteprima): niente trasformazioni CSS che sbordano dal riquadro. */
async function refreshView(p){
  if(p.view&&p.view!==p.thumb){ try{ URL.revokeObjectURL(p.view); }catch(e){} }
  if(p.rot===0){ p.view=p.thumb; return; }
  const img=new Image(); img.src=p.thumb; await img.decode();
  const c=document.createElement('canvas'), r90=p.rot%180!==0; c.width=r90?img.naturalHeight:img.naturalWidth; c.height=r90?img.naturalWidth:img.naturalHeight;
  const x=c.getContext('2d'); x.translate(c.width/2,c.height/2); x.rotate(p.rot*Math.PI/180); x.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2);
  p.view=await new Promise(r=>c.toBlob(b=>r(URL.createObjectURL(b)),'image/jpeg',0.78));
}
async function addPhoto(blob,name,fromDoc){
  const bmp=await createImageBitmap(blob);
  const w=bmp.width, h=bmp.height;
  const k=Math.min(1,360/Math.max(w,h)), c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w*k)); c.height=Math.max(1,Math.round(h*k));
  const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(bmp,0,0,c.width,c.height);
  bmp.close&&bmp.close();
  const thumb=await new Promise(r=>c.toBlob(b=>r(URL.createObjectURL(b)),'image/jpeg',0.78));
  photos.push({id:++uid,name:String(name||'Foto').replace(/\.[a-z0-9]+$/i,''),file:blob,thumb,view:thumb,w,h,rot:0,sel:true,fromDoc:!!fromDoc});
}
async function addFromDocument(){
  const imgs=[]; State.pages.forEach((p,pi)=>p.content.querySelectorAll('img').forEach(im=>{ if(im.naturalWidth>=40&&im.naturalHeight>=40&&/^data:image/.test(im.src)) imgs.push({im,pi}); }));
  if(!imgs.length){ toast('Nel documento non ci sono immagini','err'); return; }
  showLoading('Lettura delle immagini del documento…','');
  try{
    let k=0;
    for(const {im,pi} of imgs){
      setLoadingSub('Immagine '+(++k)+' di '+imgs.length);
      const blob=await (await fetch(im.src)).blob();
      await addPhoto(blob,en()?'Image '+k+' (page '+(pi+1)+')':'Immagine '+k+' (pagina '+(pi+1)+')',true);
    }
  }catch(e){ console.warn(e); toast('Non sono riuscito a leggere alcune immagini','err'); }
  finally{ hideLoading(); }
  renderList(); renderPreview();
}

/* ---------------------------------------------------------------- creazione delle pagine */
async function renderPhoto(p,sl,c,q){
  const bmp=await createImageBitmap(p.file);
  try{
    const rot90=p.rot%180!==0;
    let ow=Math.max(1,Math.round(sl.dw*q)), oh=Math.max(1,Math.round(sl.dh*q));
    // casella nel sistema di riferimento della foto non ruotata
    const dW0=rot90?oh:ow, dH0=rot90?ow:oh;
    let sx=0,sy=0,sw=bmp.width,sh=bmp.height;
    if(c.fit==='cover'){                                   // ritaglio centrato con le proporzioni della casella
      const a=dW0/dH0, b=sw/sh;
      if(b>a){ const w=sh*a; sx=(sw-w)/2; sw=w; } else { const h=sw/a; sy=(sh-h)/2; sh=h; }
    }
    // mai oltre la risoluzione della foto: niente ingrandimenti inutili (file piu' pesante, foto non piu' nitida)
    const f=Math.min(1,sw/dW0,sh/dH0); ow=Math.max(1,Math.round(ow*f)); oh=Math.max(1,Math.round(oh*f));
    const cv=document.createElement('canvas'); cv.width=ow; cv.height=oh;
    const cx=cv.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,ow,oh); cx.imageSmoothingQuality='high';
    cx.translate(ow/2,oh/2); cx.rotate(p.rot*Math.PI/180);
    const dW=rot90?oh:ow, dH=rot90?ow:oh;
    cx.drawImage(bmp,sx,sy,sw,sh,-dW/2,-dH/2,dW,dH);
    const url=cv.toDataURL('image/jpeg',0.9);
    cv.width=cv.height=1;
    return url;
  }finally{ bmp.close&&bmp.close(); }
}
const en=()=>BB.uiLang&&BB.uiLang()==='en';
function captionText(p,i,c){ return c.caption==='number'?(en()?'Photo ':'Foto ')+(i+1):(c.caption==='name'?p.name:''); }
/** Ogni foto è un'immagine LIBERA (posizione assoluta sulla pagina): si può spostare anche di pochi pixel, portare su un'altra
    pagina, ruotare e ridimensionare (su un solo asse con le maniglie dei lati). Prima c'era una tabella a griglia fissa. */
async function buildPages(c,list,orient,progress){
  const pl=plan(c,list,orient), q={high:2,medium:1.5,low:1}[c.quality]||2, g=pl.geom;
  const ox=g.ml*MM2PX, oy=g.mt*MM2PX, stamp=Date.now().toString(36);
  const htmls=[];
  for(let pi=0;pi<pl.pages.length;pi++){
    const pg=pl.pages[pi];
    // un paragrafo vuoto in testa: la pagina resta scrivibile e il testo ha dove andare
    let html='<p><br></p>';
    for(const sl of pg.slots){
      if(!sl.photo) continue;
      if(progress) progress(sl.index+1,list.length);
      const url=await renderPhoto(sl.photo,sl,c,q);
      const bw=c.border?2:0, left=Math.round(ox+sl.x+(sl.w-sl.dw-bw)/2), top=Math.round(oy+sl.y+pl.P+(sl.h-2*pl.P-pl.capH-sl.dh-bw)/2);
      const id='ph'+stamp+'-'+sl.index;
      html+='<img src="'+url+'" alt="'+esc(sl.photo.name)+'" data-bb-src="photos"'+(c.caption!=='none'?' data-bb-cap="'+id+'"':'')+
        ' style="position:absolute;left:'+left+'px;top:'+top+'px;width:'+sl.dw+'px;height:'+sl.dh+'px;margin:0'+(c.border?';border:1px solid #9aa0a8':'')+'">';
      if(c.caption!=='none'){
        html+='<div data-bb-capof="'+id+'" style="position:absolute;left:'+left+'px;top:'+(top+sl.dh+bw)+'px;width:'+sl.dw+'px;height:16px;line-height:16px;font-size:9pt;color:#555;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">'+esc(captionText(sl.photo,sl.index,c))+'</div>';
      }
    }
    htmls.push(html);
    await new Promise(r=>setTimeout(r,0));          // lascia respirare l'interfaccia (PC lenti)
  }
  return {htmls,geom:g};
}

async function create(thenPdf){
  const list=sel();
  if(!list.length){ toast('Seleziona almeno una foto','err'); return; }
  const orient=orientFor(cfg,list);
  const append=cfg.dest==='append' && !docEmpty();
  showLoading('Creazione delle pagine…','Foto 0 di '+list.length);
  let built;
  try{
    built=await buildPages(cfg,list,orient,(i,n)=>setLoadingSub('Foto '+i+' di '+n));
  }catch(e){ console.error(e); hideLoading(); toast('Creazione non riuscita: '+e.message,'err'); return; }
  hideLoading();
  const g=built.geom;
  if(append){
    BB.emit('beforeReplace','Prima di aggiungere le foto');
    const first=State.pages.length;
    built.htmls.forEach(h=>State.pages.push(Pages.createEl(h)));
    Pages.mount();
    for(let i=first;i<State.pages.length;i++){ const c=State.pages[i].content.firstElementChild; if(c) c.setAttribute('data-bb-pgstart','1'); }   // il primo è il paragrafo vuoto (le foto sono libere)
  } else {
    BB.emit('beforeReplace','Prima di impaginare le foto');
    BB.History.suspended=true;
    try{
      Pages.deserialize({meta:{pageSize:g.size,orient:g.orient,margins:{top:g.mt,bottom:g.mb,left:g.ml,right:g.mr},title:en()?'Photos':'Foto'},pages:built.htmls});
    } finally { BB.History.suspended=false; }
    Pages.markPageStarts();
  }
  Pages.reflow();
  if(BB.Zoom&&BB.Zoom.refit) BB.Zoom.refit();
  BB.History.stack=[]; BB.History.idx=-1; BB.History.snapshot(); BB.Stats.update(); BB.Autosave.mark();
  State.active=append?State.pages.length-built.htmls.length:0; Pages.focusPage(State.active);
  const name=document.getElementById('bb-doc-title').value||(en()?'Photos':'Foto');
  toast(list.length+(list.length===1?' foto impaginata':' foto impaginate')+' in '+built.htmls.length+(built.htmls.length===1?' pagina':' pagine'),'ok');
  close(true);
  if(thenPdf && BB.ExportFile && BB.ExportFile.pdf) BB.ExportFile.pdf(name);
}

/* ---------------------------------------------------------------- interfaccia */
function layoutIcon(p){
  const sp=gridSpec(Object.assign({},cfg,{preset:p.id}));
  const W=36,H=46,pad=3,gap=2;
  const cw=(W-2*pad-(sp.cols-1)*gap)/sp.cols, ch=(H-2*pad-(sp.rows-1)*gap)/sp.rows;
  return '<svg viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'"><rect x="0.5" y="0.5" width="'+(W-1)+'" height="'+(H-1)+'" rx="2" fill="none" stroke="currentColor" opacity=".45"/>'+
    sp.cells.map(c=>'<rect x="'+(pad+c.c*(cw+gap))+'" y="'+(pad+c.r*(ch+gap))+'" width="'+(c.cs*cw+(c.cs-1)*gap)+'" height="'+(c.rs*ch+(c.rs-1)*gap)+'" rx="1" fill="currentColor" opacity=".75"/>').join('')+'</svg>';
}
function build(){
  if(root) return;
  root=document.createElement('div'); root.id='bb-photos'; root.className='bb-chrome';
  root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label','Impagina foto');
  const opt=(list)=>BBUI.options(list,'');
  root.innerHTML=
   '<div class="bb-ph-card">'+
    '<div class="bb-ph-head"><b>Impagina foto</b><span class="bb-ph-sub">Metti più foto nelle pagine del documento, poi salvale in PDF</span><button type="button" class="bb-mini-btn" id="bb-ph-close" title="Chiudi">✕</button></div>'+
    '<div class="bb-ph-body">'+
     '<section class="bb-ph-col bb-ph-photos">'+
       '<h4>Foto</h4>'+
       '<div class="bb-ph-tools">'+
         '<button type="button" class="bb-mini-btn accent" id="bb-ph-add">➕ Aggiungi foto…</button>'+
         '<button type="button" class="bb-mini-btn" id="bb-ph-fromdoc" title="Usa le immagini che sono già nel documento (anche gli spartiti importati)">Dal documento</button>'+
         '<input type="file" id="bb-ph-file" accept="image/*" multiple class="bb-hidden">'+
       '</div>'+
       '<div class="bb-ph-tools">'+
         '<button type="button" class="bb-mini-btn" id="bb-ph-all" title="Usa tutte le foto">Tutte</button>'+
         '<button type="button" class="bb-mini-btn" id="bb-ph-none" title="Non usare nessuna foto">Nessuna</button>'+
         '<button type="button" class="bb-mini-btn" id="bb-ph-rl" title="Ruota le foto selezionate a sinistra">↺</button>'+
         '<button type="button" class="bb-mini-btn" id="bb-ph-rr" title="Ruota le foto selezionate a destra">↻</button>'+
         '<button type="button" class="bb-mini-btn" id="bb-ph-up" title="Sposta le foto selezionate prima">▲</button>'+
         '<button type="button" class="bb-mini-btn" id="bb-ph-down" title="Sposta le foto selezionate dopo">▼</button>'+
         '<button type="button" class="bb-mini-btn danger" id="bb-ph-del" title="Toglie dall\'elenco le foto selezionate">🗑</button>'+
       '</div>'+
       '<div id="bb-ph-list" class="bb-ph-list" tabindex="0" aria-label="Elenco delle foto"></div>'+
       '<div class="bb-hint" id="bb-ph-count"></div>'+
     '</section>'+
     '<section class="bb-ph-col bb-ph-options">'+
       '<h4>Disposizione</h4>'+
       '<div class="bb-ph-presets" id="bb-ph-presets"></div>'+
       '<div class="bb-ph-custom" id="bb-ph-custom"><label>Righe <input type="number" id="bb-ph-rows" min="1" max="6"></label><label>Colonne <input type="number" id="bb-ph-cols" min="1" max="6"></label></div>'+
       '<h4>Pagina</h4>'+
       '<div class="bb-ph-grid">'+
         '<label>Destinazione<select id="bb-ph-dest">'+opt([['new','Nuovo documento con le foto'],['append','Aggiungi dopo l\'ultima pagina']])+'</select></label>'+
         '<label>Formato<select id="bb-ph-size">'+opt(Object.keys(PAGE_MM).map(k=>[k,k]))+'</select></label>'+
         '<label>Orientamento<select id="bb-ph-orient">'+opt([['auto','Automatico (il migliore per le foto)'],['portrait','Verticale'],['landscape','Orizzontale']])+'</select></label>'+
         '<label>Margini (mm)<input type="number" id="bb-ph-margin" min="0" max="40" step="1"></label>'+
         '<label>Spazio tra le foto (mm)<input type="number" id="bb-ph-gap" min="0" max="30" step="1"></label>'+
       '</div>'+
       '<h4>Foto</h4>'+
       '<div class="bb-ph-grid">'+
         '<label>Adattamento<select id="bb-ph-fit">'+opt([['contain','Intera foto (senza ritaglio)'],['cover','Riempi lo spazio (ritaglia)']])+'</select></label>'+
         '<label>Didascalia<select id="bb-ph-caption">'+opt([['none','Nessuna'],['number','Numero (Foto 1, Foto 2…)'],['name','Nome del file']])+'</select></label>'+
         '<label>Qualità<select id="bb-ph-quality">'+opt([['high','Alta (192 dpi)'],['medium','Media (144 dpi)'],['low','Bassa (96 dpi, file leggero)']])+'</select></label>'+
         '<label class="bb-ph-checkrow"><input type="checkbox" id="bb-ph-border"> Bordo sottile attorno alle foto</label>'+
       '</div>'+
     '</section>'+
     '<section class="bb-ph-col bb-ph-preview">'+
       '<h4>Anteprima</h4>'+
       '<div class="bb-ph-stage"><div id="bb-ph-page" class="bb-ph-page"></div></div>'+
       '<div class="bb-ph-nav"><button type="button" class="bb-mini-btn" id="bb-ph-prev" aria-label="Pagina precedente">◀</button><span id="bb-ph-pageno"></span><button type="button" class="bb-mini-btn" id="bb-ph-next" aria-label="Pagina successiva">▶</button></div>'+
     '</section>'+
    '</div>'+
    '<div class="bb-ph-foot"><span id="bb-ph-summary"></span><span class="bb-ph-spacer"></span>'+
      '<button type="button" class="bb-mini-btn" id="bb-ph-cancel">Annulla</button>'+
      '<button type="button" class="bb-mini-btn" id="bb-ph-pdf" title="Crea le pagine e apre il salvataggio in PDF">Crea e salva PDF</button>'+
      '<button type="button" class="bb-mini-btn accent" id="bb-ph-create">Crea le pagine</button></div>'+
   '</div>';
  document.body.appendChild(root);
  const $=id=>root.querySelector('#'+id);
  // disposizioni
  $('bb-ph-presets').innerHTML=PRESETS.map(p=>'<button type="button" class="bb-ph-preset" data-id="'+p.id+'" title="'+esc(p.name)+'" aria-label="'+esc(p.name)+'">'+(p.custom?'<span class="bb-ph-cust">n×m</span>':layoutIcon(p))+'<small>'+esc(p.name)+'</small></button>').join('');
  $('bb-ph-presets').addEventListener('click',e=>{ const b=e.target.closest('.bb-ph-preset'); if(!b) return; cfg.preset=b.dataset.id; cur=0; syncCfg(); changed(); });
  // opzioni
  const bind=(id,key,conv)=>{ $(id).addEventListener('change',e=>{ const t=e.target; cfg[key]=conv?conv(t):t.value; if(key==='dest'||key==='orient'||key==='fit') cur=0; syncCfg(); changed(); }); $(id).addEventListener('input',e=>{ if(e.target.type==='number'){ cfg[key]=conv?conv(e.target):e.target.value; changed(true); } }); };
  bind('bb-ph-rows','rows',t=>Math.max(1,Math.min(6,+t.value||1))); bind('bb-ph-cols','cols',t=>Math.max(1,Math.min(6,+t.value||1)));
  bind('bb-ph-dest','dest'); bind('bb-ph-size','pageSize'); bind('bb-ph-orient','orient');
  bind('bb-ph-margin','margin',t=>Math.max(0,Math.min(40,+t.value||0))); bind('bb-ph-gap','gap',t=>Math.max(0,Math.min(30,+t.value||0)));
  bind('bb-ph-fit','fit'); bind('bb-ph-caption','caption'); bind('bb-ph-quality','quality'); bind('bb-ph-border','border',t=>t.checked);
  // foto
  $('bb-ph-add').addEventListener('click',()=>$('bb-ph-file').click());
  $('bb-ph-file').addEventListener('change',e=>{ const f=[...e.target.files]; e.target.value=''; if(f.length) addFiles(f); });
  $('bb-ph-fromdoc').addEventListener('click',addFromDocument);
  $('bb-ph-all').addEventListener('click',()=>{ photos.forEach(p=>p.sel=true); renderList(); renderPreview(); });
  $('bb-ph-none').addEventListener('click',()=>{ photos.forEach(p=>p.sel=false); renderList(); renderPreview(); });
  $('bb-ph-rl').addEventListener('click',()=>rotateSel(-90)); $('bb-ph-rr').addEventListener('click',()=>rotateSel(90));
  $('bb-ph-up').addEventListener('click',()=>moveSel(-1)); $('bb-ph-down').addEventListener('click',()=>moveSel(1));
  $('bb-ph-del').addEventListener('click',removeSel);
  $('bb-ph-list').addEventListener('click',onListClick);
  const list=$('bb-ph-list');
  list.addEventListener('dragstart',e=>{ const it=e.target.closest('.bb-ph-item'); if(!it) return; dragId=+it.dataset.id; e.dataTransfer.effectAllowed='move'; try{ e.dataTransfer.setData('text/plain',String(dragId)); }catch(_){} });
  list.addEventListener('dragover',e=>{ if(dragId!=null||(e.dataTransfer&&[...e.dataTransfer.types].includes('Files'))){ e.preventDefault(); } });
  list.addEventListener('drop',e=>{
    e.preventDefault();
    if(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files.length){ addFiles(e.dataTransfer.files); return; }
    const over=e.target.closest('.bb-ph-item'); if(dragId==null) return;
    const from=photos.findIndex(p=>p.id===dragId); let to=over?photos.findIndex(p=>p.id===+over.dataset.id):photos.length-1;
    if(from>=0&&to>=0&&from!==to){ const [m]=photos.splice(from,1); photos.splice(to,0,m); }
    dragId=null; renderList(); renderPreview();
  });
  list.addEventListener('dragend',()=>{ dragId=null; });
  $('bb-ph-prev').addEventListener('click',()=>{ cur=Math.max(0,cur-1); renderPreview(); });
  $('bb-ph-next').addEventListener('click',()=>{ cur=cur+1; renderPreview(); });
  // chiusura / azioni
  $('bb-ph-close').addEventListener('click',()=>close(false)); $('bb-ph-cancel').addEventListener('click',()=>close(false));
  $('bb-ph-create').addEventListener('click',()=>create(false)); $('bb-ph-pdf').addEventListener('click',()=>create(true));
  root.addEventListener('mousedown',e=>{ if(e.target===root) close(false); });
  root.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(false); } });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&root.classList.contains('open')){ e.stopPropagation(); close(false); } },true);
  window.addEventListener('resize',()=>{ if(root.classList.contains('open')) renderPreview(); });
}
const $q=id=>root&&root.querySelector('#'+id);
function syncCfg(){
  root.querySelectorAll('.bb-ph-preset').forEach(b=>b.classList.toggle('on',b.dataset.id===cfg.preset));
  $q('bb-ph-custom').style.display=cfg.preset==='custom'?'flex':'none';
  $q('bb-ph-rows').value=cfg.rows; $q('bb-ph-cols').value=cfg.cols;
  $q('bb-ph-dest').value=cfg.dest; $q('bb-ph-size').value=cfg.pageSize; $q('bb-ph-orient').value=cfg.orient;
  $q('bb-ph-margin').value=cfg.margin; $q('bb-ph-gap').value=cfg.gap;
  $q('bb-ph-fit').value=cfg.fit; $q('bb-ph-caption').value=cfg.caption; $q('bb-ph-quality').value=cfg.quality; $q('bb-ph-border').checked=!!cfg.border;
  // aggiungendo in fondo, formato/orientamento/margini sono quelli del documento
  const app=cfg.dest==='append'&&!docEmpty();
  ['bb-ph-size','bb-ph-orient','bb-ph-margin'].forEach(id=>{ $q(id).disabled=app; });
}
function changed(quiet){ saveCfg(); if(!quiet) renderList(); renderPreview(); }

function renderList(){
  const list=$q('bb-ph-list'); if(!list) return;
  let n=0;
  list.innerHTML=photos.map(p=>{
    const order=p.sel?++n:'';
    return '<div class="bb-ph-item'+(p.sel?' on':'')+'" draggable="true" data-id="'+p.id+'" title="'+esc(p.name)+'">'+
      '<img src="'+p.view+'" alt="'+esc(p.name)+'" draggable="false">'+
      '<span class="bb-ph-badge">'+(p.sel?order:'')+'</span><span class="bb-ph-check">'+(p.sel?'✓':'')+'</span></div>';
  }).join('')||'<div class="bb-ph-empty">Aggiungi le foto con «Aggiungi foto…» oppure trascinale qui.</div>';
  const k=sel().length;
  $q('bb-ph-count').textContent=photos.length?(k+' di '+photos.length+' foto selezionate'):'';
}
function onListClick(e){
  const it=e.target.closest('.bb-ph-item'); if(!it) return;
  const idx=photos.findIndex(p=>p.id===+it.dataset.id); if(idx<0) return;
  if(e.shiftKey&&lastClicked>=0){
    const [a,b]=[Math.min(lastClicked,idx),Math.max(lastClicked,idx)], on=photos[lastClicked].sel;
    for(let i=a;i<=b;i++) photos[i].sel=on;
  } else photos[idx].sel=!photos[idx].sel;
  lastClicked=idx; renderList(); renderPreview();
}
function freeUrls(p){ try{ URL.revokeObjectURL(p.thumb); if(p.view&&p.view!==p.thumb) URL.revokeObjectURL(p.view); }catch(e){} }
async function rotateSel(d){ const ch=photos.filter(p=>p.sel); ch.forEach(p=>{ p.rot=((p.rot+d)%360+360)%360; }); await Promise.all(ch.map(refreshView)); renderList(); renderPreview(); }
function moveSel(dir){
  if(dir<0){ for(let i=1;i<photos.length;i++) if(photos[i].sel&&!photos[i-1].sel){ [photos[i-1],photos[i]]=[photos[i],photos[i-1]]; } }
  else { for(let i=photos.length-2;i>=0;i--) if(photos[i].sel&&!photos[i+1].sel){ [photos[i+1],photos[i]]=[photos[i],photos[i+1]]; } }
  renderList(); renderPreview();
}
function removeSel(){
  photos.filter(p=>p.sel).forEach(freeUrls);
  photos=photos.filter(p=>!p.sel); lastClicked=-1; renderList(); renderPreview();
}
function renderPreview(){
  const page=$q('bb-ph-page'); if(!page) return;
  const list=sel(), orient=orientFor(cfg,list), pl=plan(cfg,list,orient), g=pl.geom;
  cur=Math.max(0,Math.min(cur,pl.pages.length-1));
  const stage=page.parentElement, maxW=Math.max(120,stage.clientWidth-8), maxH=Math.max(160,stage.clientHeight-8);
  const pwPx=g.pw*MM2PX, phPx=g.ph*MM2PX, k=Math.min(maxW/pwPx,maxH/phPx);
  page.style.width=Math.round(pwPx*k)+'px'; page.style.height=Math.round(phPx*k)+'px';
  const ox=g.ml*MM2PX*k, oy=g.mt*MM2PX*k;
  page.innerHTML=pl.pages[cur].slots.map(sl=>{
    const x=ox+sl.x*k, y=oy+sl.y*k, w=sl.w*k, h=sl.h*k;
    let inner='';
    if(sl.photo){
      const P=pl.P*k, bw=sl.dw*k, bh=sl.dh*k, capH=pl.capH*k;
      const top=P+(sl.h*k-2*P-capH-bh)/2, left=(w-bw)/2;
      inner='<img src="'+sl.photo.view+'" alt="" style="position:absolute;left:'+left+'px;top:'+top+'px;width:'+bw+'px;height:'+bh+'px;object-fit:'+(cfg.fit==='cover'?'cover':'contain')+(cfg.border?';outline:1px solid #9aa0a8':'')+'">';
      if(cfg.caption!=='none') inner+='<div class="bb-ph-cap" style="left:'+left+'px;top:'+(top+bh)+'px;width:'+bw+'px;font-size:'+Math.max(6,9*k*1.3)+'px">'+esc(captionText(sl.photo,sl.index,cfg))+'</div>';
    }
    return '<div class="bb-ph-slot'+(sl.photo?'':' empty')+'" style="left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px">'+inner+'</div>';
  }).join('');
  $q('bb-ph-pageno').textContent=pl.pages.length&&list.length?('Pagina '+(cur+1)+' di '+pl.pages.length):'Nessuna foto selezionata';
  $q('bb-ph-prev').disabled=cur<=0; $q('bb-ph-next').disabled=cur>=pl.pages.length-1;
  const per=pl.per, orLabel=g.orient==='landscape'?'orizzontale':'verticale';
  $q('bb-ph-summary').textContent=list.length?(list.length+(list.length===1?' foto':' foto')+' → '+pl.pages.length+(pl.pages.length===1?' pagina':' pagine')+' ('+per+' per pagina, '+orLabel+')'):'Seleziona almeno una foto';
  $q('bb-ph-create').disabled=$q('bb-ph-pdf').disabled=!list.length;
}
function open(){
  build(); root.classList.add('open'); syncCfg(); renderList(); renderPreview();
  setTimeout(()=>{ renderPreview(); const b=$q('bb-ph-add'); if(b) b.focus(); },30);
}
function close(created){
  if(!root) return;
  root.classList.remove('open');
  if(created){ photos.forEach(freeUrls); photos=[]; lastClicked=-1; cur=0; }
}

BB.on('init',()=>{
  BBUI.icon('ico-photopages','<rect x="3" y="3" width="8" height="8" rx="1.2"/><rect x="13" y="3" width="8" height="8" rx="1.2"/><rect x="3" y="13" width="8" height="8" rx="1.2"/><rect x="13" y="13" width="8" height="8" rx="1.2"/>');
  BBUI.group('insert','Foto',[{id:'bb-ins-photos',label:'Impagina foto',icon:'ico-photopages',title:'Organizza più foto nelle pagine (1, 2, 3, 4 per pagina…) e salvale in PDF',onClick:open}]);
});
BB.PhotoPages={open,close,plan:(c,list,o)=>plan(Object.assign({},cfg,c||{}),list||sel(),o||'portrait'),gridSpec,PRESETS,get photos(){ return photos; },get cfg(){ return cfg; },addFiles,addFromDocument,create,buildPages};
})();
