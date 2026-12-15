/* Sfondo della pagina (Layout → Sfondo pagina): colore pieno oppure sfumatura fino a 3 colori, con rotazione e,
   per ogni colore, un'INTENSITÀ da 0 a 100 (100 = colore pieno, 0 = trasparente: si vede il foglio sotto).
   Lo sfondo è una proprietà della PAGINA, non un elemento del testo: «Seleziona tutto» + Canc o la cancellazione del
   contenuto non lo tolgono. Si può dare a una pagina o a tutte; le pagine nuove ereditano quello della precedente.
   Salvato nel .blab (meta.ext.pagebg: un valore per pagina), seguito da annulla/ripeti, riordino, miniature, presentazione,
   stampa ed esportazione PDF. */
(function(){
'use strict';
const {State,Pages}=BB;

const HEX=/^#[0-9a-f]{6}$/i;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const DEFAULT_STOPS=[{c:'#bfdbfe',a:100},{c:'#fbcfe8',a:100},{c:'#fde68a',a:100}];

/** Valida e normalizza uno sfondo (può arrivare da un file di altri): {m:'solid'|'grad', s:[{c:'#rrggbb',a:0..100}], r:0..359} o null. */
function clean(b){
  if(!b||typeof b!=='object') return null;
  const s=(Array.isArray(b.s)?b.s:[]).slice(0,3).map(x=>{
    if(!x||typeof x!=='object'||typeof x.c!=='string'||!HEX.test(x.c)) return null;
    const a=Math.round(+x.a);
    return {c:x.c.toLowerCase(),a:isFinite(a)?clamp(a,0,100):100};
  }).filter(Boolean);
  if(!s.length) return null;
  const grad=b.m==='grad'&&s.length>=2;
  const r=Math.round(+b.r);
  return {m:grad?'grad':'solid',s:grad?s:[s[0]],r:isFinite(r)?((r%360)+360)%360:0};
}
/** Colore `c` all'intensità `a` (0..100) sopra il colore del foglio. Si usa color-mix invece di un rgba() trasparente: nei PDF
    esportati un rgba() diventa una sfumatura con maschera di trasparenza (pdf.js, usato da BlaBla per riaprirli, la sbaglia);
    con colori pieni resta una normale sfumatura che tutti i lettori disegnano giusta. */
const mix=(c,a)=>'color-mix(in srgb,'+c+' '+Math.round(a)+'%,var(--page))';
/** Valore CSS di `background`: la sfumatura (o il colore) sopra il colore del foglio, così l'intensità bassa lo lascia vedere. */
function css(b){
  b=clean(b); if(!b) return '';
  if(b.m==='grad'){
    const n=b.s.length;
    return 'linear-gradient('+b.r+'deg,'+b.s.map((x,i)=>mix(x.c,x.a)+' '+Math.round(i*100/(n-1))+'%').join(',')+')';
  }
  return mix(b.s[0].c,b.s[0].a);
}

/** Imposta (o toglie, con null) lo sfondo di una pagina. */
function set(page,bg){
  if(!page||!page.el) return;
  const v=clean(bg);
  if(v){ page.bg=v; page.el.style.background=css(v); page.el.setAttribute('data-bb-bg','1'); }
  else { delete page.bg; page.el.style.background=''; page.el.removeAttribute('data-bb-bg'); }
}
function setAll(bg){ State.pages.forEach(p=>set(p,bg)); }
const get=page=>page&&page.bg?JSON.parse(JSON.stringify(page.bg)):null;
function refreshThumbs(){ if(BB.Navigator&&BB.Navigator.updateThumb) State.pages.forEach((_,i)=>BB.Navigator.updateThumb(i)); }

/* ---- salvataggio: un valore per pagina (null = nessuno sfondo) ---- */
let pending=null;
BB.extension('pagebg',()=>State.pages.some(p=>p.bg)?State.pages.map(p=>p.bg||null):undefined,v=>{ pending=Array.isArray(v)?v:null; });
BB.on('deserialized',()=>{ State.pages.forEach((p,i)=>set(p,pending&&pending[i])); pending=null; refreshThumbs(); });
BB.on('pageCreated',e=>{ if(e&&e.page&&e.prev&&e.prev.bg) set(e.page,e.prev.bg); });

/* ---- finestra ---- */
function open(){
  const cur=get(State.pages[State.active]);
  const draft={ mode:cur?cur.m:'none', n:cur&&cur.m==='grad'?cur.s.length:2,
    stops:DEFAULT_STOPS.map(x=>({...x})), r:cur?cur.r:135 };
  if(cur) cur.s.forEach((x,i)=>{ draft.stops[i]={...x}; });
  if(cur&&cur.m==='solid') draft.stops[0]={...cur.s[0]};
  const stopRow=i=>'<div class="bb-pbg-stop" data-i="'+i+'"><span class="bb-pbg-n">Colore '+(i+1)+'</span>'+
    '<input type="color" class="bb-pbg-col" aria-label="Colore '+(i+1)+'" value="'+draft.stops[i].c+'">'+
    '<label class="bb-pbg-lab">Intensità <input type="range" class="bb-pbg-a" min="0" max="100" step="1" aria-label="Intensità del colore '+(i+1)+'" value="'+draft.stops[i].a+'"></label>'+
    '<input type="number" class="bb-pbg-an" min="0" max="100" step="1" aria-label="Intensità del colore '+(i+1)+' (0-100)" value="'+draft.stops[i].a+'"></div>';
  const body='<div class="bb-pbg">'+
    '<div id="bb-pbg-prev" class="bb-pbg-prev" role="img" aria-label="Anteprima dello sfondo"></div>'+
    '<h4>Applica a</h4>'+
    '<label class="bb-check"><input type="radio" name="bb-pbg-scope" value="page"> Solo questa pagina</label>'+
    '<label class="bb-check"><input type="radio" name="bb-pbg-scope" value="all" checked> Tutte le pagine</label>'+
    '<h4>Sfondo</h4>'+
    '<div class="bb-row two"><div><label for="bb-pbg-mode">Tipo</label><select id="bb-pbg-mode">'+
      BBUI.options([['none','Nessuno'],['solid','Colore'],['grad','Sfumatura']],draft.mode)+'</select></div>'+
    '<div id="bb-pbg-nwrap"><label for="bb-pbg-n">Numero di colori</label><select id="bb-pbg-n">'+BBUI.options([[2,'2 colori'],[3,'3 colori']],draft.n)+'</select></div></div>'+
    '<div id="bb-pbg-stops">'+[0,1,2].map(stopRow).join('')+'</div>'+
    '<div id="bb-pbg-rot" class="bb-pbg-stop"><span class="bb-pbg-n">Rotazione</span>'+
      '<input type="range" id="bb-pbg-r" min="0" max="360" step="1" aria-label="Rotazione della sfumatura" value="'+draft.r+'">'+
      '<input type="number" id="bb-pbg-rn" min="0" max="360" step="1" aria-label="Rotazione della sfumatura (gradi)" value="'+draft.r+'"><span class="bb-small">°</span></div>'+
    '<div class="bb-hint" id="bb-pbg-hint">Intensità: 100 = colore pieno, più si abbassa più il colore diventa trasparente (0 = nessun colore).</div>'+
    '</div>';
  const g=id=>document.getElementById(id);
  const value=()=>{
    if(draft.mode==='none') return null;
    const n=draft.mode==='grad'?draft.n:1;
    return clean({m:draft.mode,s:draft.stops.slice(0,n),r:draft.r});
  };
  const sync=()=>{
    const grad=draft.mode==='grad', none=draft.mode==='none';
    g('bb-pbg-nwrap').style.display=grad?'':'none';
    document.querySelectorAll('#bb-pbg-stops .bb-pbg-stop').forEach((row,i)=>{ row.style.display=(none||i>=(grad?draft.n:1))?'none':''; row.querySelector('.bb-pbg-n').textContent=grad?'Colore '+(i+1):'Colore'; });
    g('bb-pbg-rot').style.display=grad?'':'none';
    g('bb-pbg-hint').style.display=none?'none':'';
    const v=value(); g('bb-pbg-prev').style.background=v?css(v):'var(--page)';
  };
  BB.Modal.open('Sfondo pagina',body,()=>{
    const v=value(), scope=(document.querySelector('input[name="bb-pbg-scope"]:checked')||{}).value;
    if(scope==='page') set(State.pages[State.active],v); else setAll(v);
    refreshThumbs(); BBUI.changed();
    BB.toast(v?'Sfondo applicato':'Sfondo tolto','ok');
  },'Applica',{wide:true});
  const root=g('bb-pbg-stops').closest('.bb-pbg');
  g('bb-pbg-mode').addEventListener('change',e=>{ draft.mode=e.target.value; sync(); });
  g('bb-pbg-n').addEventListener('change',e=>{ draft.n=+e.target.value===3?3:2; sync(); });
  root.querySelectorAll('#bb-pbg-stops .bb-pbg-stop').forEach(row=>{
    const i=+row.dataset.i, col=row.querySelector('.bb-pbg-col'), rg=row.querySelector('.bb-pbg-a'), nm=row.querySelector('.bb-pbg-an');
    col.addEventListener('input',()=>{ draft.stops[i].c=col.value; sync(); });
    const setA=v=>{ v=clamp(Math.round(+v),0,100); if(!isFinite(v)) v=100; draft.stops[i].a=v; rg.value=nm.value=v; sync(); };
    rg.addEventListener('input',()=>setA(rg.value));
    nm.addEventListener('input',()=>{ if(nm.value!=='') setA(nm.value); });
    nm.addEventListener('change',()=>setA(nm.value===''?100:nm.value));
  });
  const setR=v=>{ v=Math.round(+v); if(!isFinite(v)) v=0; v=((v%360)+360)%360; draft.r=v; g('bb-pbg-r').value=g('bb-pbg-rn').value=v; sync(); };
  g('bb-pbg-r').addEventListener('input',e=>setR(e.target.value));
  g('bb-pbg-rn').addEventListener('input',e=>{ if(e.target.value!=='') setR(e.target.value); });
  g('bb-pbg-rn').addEventListener('change',e=>setR(e.target.value===''?0:e.target.value));
  sync();
}

BB.on('init',()=>{
  BBUI.icon('ico-pagebg','<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 15l5-5 4 4 3-3 4 4" /><circle cx="15.5" cy="7.5" r="1.5"/>');
  BBUI.group('layout','Sfondo',[{id:'bb-pagebg-btn',label:'Sfondo pagina',icon:'ico-pagebg',title:'Colore o sfumatura (fino a 3 colori) dietro il testo della pagina',onClick:open}]);
});

BB.PageBg={get,set,setAll,css,clean,open};
})();
