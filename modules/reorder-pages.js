/* Riordina pagine: pannello con le miniature di tutte le pagine del documento per
   - SPOSTARE le pagine (trascinando, con le frecce o indicando la posizione: «prima/dopo la pagina N»);
   - UNIRE il contenuto di una o piu' pagine dentro un'altra pagina esistente (spostandolo o copiandolo, in cima o in fondo);
   - duplicare ed eliminare pagine.
   Si lavora su una copia: nulla cambia nel documento finche' non si preme «Applica» (e si puo' annullare con Ctrl+Z). */
(function(){
'use strict';
const {State,Pages,toast,MM2PX,PAGE_MM}=BB;
const esc=s=>BB.escapeHtml(String(s));

let root=null, items=[], sel=new Set(), uid=0, undoStack=[], dragUid=null, lastIdx=-1, io=null, dirty=false;
const $q=id=>root&&root.querySelector('#'+id);
const plural=(n,one,many)=>n+' '+(n===1?one:many);
const en=()=>BB.uiLang&&BB.uiLang()==='en';

/* ---------------------------------------------------------------- dati */
function stripBreak(html){ return html.replace(/\sdata-bb-pgstart="[^"]*"/g,''); }
function isEmptyHtml(html){
  const d=document.createElement('div'); d.innerHTML=html;
  return !d.querySelector('img,table') && d.textContent.replace(/\s+/g,'').length===0;
}
function load(){
  items=State.pages.map((p,i)=>({uid:++uid,html:p.content.innerHTML,bg:p.bg,orig:[i+1],copy:false}));
  undoStack=[]; sel=new Set(); lastIdx=-1; dirty=false;
}
const snapshot=()=>{ undoStack.push({items:items.slice(),sel:new Set(sel)}); if(undoStack.length>60) undoStack.shift(); dirty=true; };
const indexOf=u=>items.findIndex(x=>x.uid===u);
const selectedItems=()=>items.filter(x=>sel.has(x.uid));
function numField(id){ const v=parseInt($q(id).value,10); return isFinite(v)?v:NaN; }

/* ---------------------------------------------------------------- operazioni */
function moveTo(target,where){
  const s=selectedItems(); if(!s.length){ toast('Seleziona almeno una pagina','err'); return; }
  if(!(target>=1&&target<=items.length)){ toast('Indica una pagina tra 1 e '+items.length,'err'); return; }
  const t=items[target-1];
  if(sel.has(t.uid)){ toast('La pagina di destinazione è tra quelle selezionate','err'); return; }
  snapshot();
  const rest=items.filter(x=>!sel.has(x.uid)), ti=rest.indexOf(t)+(where==='after'?1:0);
  rest.splice(ti,0,...s); items=rest; render();
}
function moveStep(dir){
  if(!sel.size) return; snapshot();
  if(dir<0){ for(let i=1;i<items.length;i++) if(sel.has(items[i].uid)&&!sel.has(items[i-1].uid)) [items[i-1],items[i]]=[items[i],items[i-1]]; }
  else { for(let i=items.length-2;i>=0;i--) if(sel.has(items[i].uid)&&!sel.has(items[i+1].uid)) [items[i+1],items[i]]=[items[i],items[i+1]]; }
  items=items.slice(); render();
}
function moveEdge(end){
  const s=selectedItems(); if(!s.length) return; snapshot();
  const rest=items.filter(x=>!sel.has(x.uid)); items=end?rest.concat(s):s.concat(rest); render();
}
function dropBefore(targetUid){
  if(dragUid==null) return;
  const moving=sel.has(dragUid)?selectedItems():items.filter(x=>x.uid===dragUid);
  if(moving.some(x=>x.uid===targetUid)){ dragUid=null; return; }
  snapshot();
  const ids=new Set(moving.map(x=>x.uid)), rest=items.filter(x=>!ids.has(x.uid));
  const ti=targetUid===-1?rest.length:rest.findIndex(x=>x.uid===targetUid);
  rest.splice(ti<0?rest.length:ti,0,...moving); items=rest; sel=new Set(moving.map(x=>x.uid)); dragUid=null; render();
}
/** Unisce il contenuto delle pagine selezionate nella pagina esistente `target`. */
function merge(target,mode,where){
  const s=selectedItems(); if(!s.length){ toast('Seleziona le pagine da unire','err'); return; }
  if(!(target>=1&&target<=items.length)){ toast('Indica una pagina tra 1 e '+items.length,'err'); return; }
  const t=items[target-1];
  if(sel.has(t.uid)){ toast('La pagina di destinazione è tra quelle selezionate','err'); return; }
  snapshot();
  const add=s.map(x=>stripBreak(x.html)).filter(h=>!isEmptyHtml(h)).join('');
  let html=t.html;
  if(add){
    const base=isEmptyHtml(t.html)?'':t.html;
    html=where==='start'?add+(base||''):(base||'')+add;
  }
  const merged={uid:t.uid,html,bg:t.bg,orig:t.orig.concat(...s.map(x=>x.orig)),copy:t.copy,merged:true};
  items=items.map(x=>x.uid===t.uid?merged:x);
  if(mode==='move'){ const ids=new Set(s.map(x=>x.uid)); items=items.filter(x=>!ids.has(x.uid)); sel=new Set(); }
  render();
  const n=indexOf(t.uid)+1;
  toast((mode==='move'?'Contenuto spostato':'Contenuto copiato')+' nella pagina '+n,'ok');
}
function duplicate(){
  const s=selectedItems(); if(!s.length){ toast('Seleziona almeno una pagina','err'); return; }
  snapshot();
  const out=[]; items.forEach(x=>{ out.push(x); if(sel.has(x.uid)) out.push({uid:++uid,html:x.html,bg:x.bg,orig:x.orig,copy:true}); });
  items=out; render();
}
function removeSel(){
  const s=selectedItems(); if(!s.length) return;
  if(s.length>=items.length){ toast('Il documento deve avere almeno una pagina','err'); return; }
  snapshot(); items=items.filter(x=>!sel.has(x.uid)); sel=new Set(); render();
}
function undo(){ const u=undoStack.pop(); if(!u) return; items=u.items; sel=u.sel; dirty=undoStack.length>0; render(); }
function reset(){ if(!undoStack.length) return; snapshot(); items=State.pages.map((p,i)=>({uid:++uid,html:p.content.innerHTML,bg:p.bg,orig:[i+1],copy:false})); sel=new Set(); render(); }

/* ---------------------------------------------------------------- applicazione */
function changed(){
  if(items.length!==State.pages.length) return true;
  return items.some((it,i)=>it.merged||it.copy||it.orig.length!==1||it.orig[0]!==i+1);
}
function apply(){
  if(!changed()){ close(); return; }
  const before=State.pages.length;
  BB.emit('beforeReplace','Prima di riordinare le pagine');
  State.pages=items.map(it=>Pages.createEl(it.html));
  if(BB.PageBg) State.pages.forEach((p,i)=>BB.PageBg.set(p,items[i].bg));
  // ogni pagina riordinata resta una pagina a se': il primo blocco porta il marcatore di inizio pagina
  State.pages.forEach((p,i)=>{
    let c=p.content.firstElementChild; while(c&&c.style.position==='absolute') c=c.nextElementSibling;
    if(!c) return;
    if(i===0) c.removeAttribute('data-bb-pgstart'); else c.setAttribute('data-bb-pgstart','1');
  });
  State.active=0; Pages.mount();
  Pages.reflow();
  if(BB.Toc&&BB.Toc.update) { try{ BB.Toc.update(true); Pages.reflow(); }catch(e){} }
  BB.Stats.update(); BB.Autosave.mark(); BB.History.snapshot();
  const after=State.pages.length;
  close();
  Pages.focusPage(0);
  toast('Pagine riordinate: '+plural(after,'pagina','pagine')+(after>items.length?' (il contenuto unito non entrava: prosegue nella pagina dopo)':''),'ok');
}

/* ---------------------------------------------------------------- interfaccia */
function build(){
  if(root) return;
  root=document.createElement('div'); root.id='bb-reorder'; root.className='bb-chrome';
  root.setAttribute('role','dialog'); root.setAttribute('aria-modal','true'); root.setAttribute('aria-label','Riordina pagine');
  root.innerHTML=
   '<div class="bb-rp-card">'+
    '<div class="bb-rp-head"><b>Riordina pagine</b><span class="bb-rp-sub">Sposta le pagine o unisci il contenuto di una pagina dentro un\'altra</span><button type="button" class="bb-mini-btn" id="bb-rp-close" title="Chiudi">✕</button></div>'+
    '<div class="bb-rp-body">'+
     '<section class="bb-rp-pages">'+
       '<div class="bb-rp-tools"><button type="button" class="bb-mini-btn" id="bb-rp-all" title="Seleziona tutte le pagine">Tutte</button><button type="button" class="bb-mini-btn" id="bb-rp-none" title="Deseleziona">Nessuna</button><span class="bb-hint" id="bb-rp-selcount"></span></div>'+
       '<div id="bb-rp-grid" class="bb-rp-grid" tabindex="0" aria-label="Pagine del documento"></div>'+
       '<div class="bb-hint">Clic per scegliere una pagina; Ctrl+clic o Maiusc+clic per sceglierne più d\'una. Trascina le pagine per spostarle.</div>'+
     '</section>'+
     '<section class="bb-rp-actions">'+
       '<h4>Sposta le pagine selezionate</h4>'+
       '<div class="bb-rp-row"><button type="button" class="bb-mini-btn" id="bb-rp-up" title="Una posizione indietro">▲ Prima</button><button type="button" class="bb-mini-btn" id="bb-rp-down" title="Una posizione avanti">▼ Dopo</button><button type="button" class="bb-mini-btn" id="bb-rp-first" title="All\'inizio del documento">⤒ In cima</button><button type="button" class="bb-mini-btn" id="bb-rp-last" title="In fondo al documento">⤓ In fondo</button></div>'+
       '<div class="bb-rp-row"><label>Sposta<select id="bb-rp-where"><option value="before">prima della pagina</option><option value="after">dopo la pagina</option></select></label><input type="number" id="bb-rp-target" min="1" value="1" aria-label="Numero di pagina"><button type="button" class="bb-mini-btn accent" id="bb-rp-move">Sposta</button></div>'+
       '<h4>Unisci in una pagina esistente</h4>'+
       '<div class="bb-hint">Il contenuto delle pagine selezionate viene incollato dentro un\'altra pagina.</div>'+
       '<div class="bb-rp-row"><label>Nella pagina<input type="number" id="bb-rp-mtarget" min="1" value="1" aria-label="Pagina di destinazione"></label><label>Posizione<select id="bb-rp-mwhere"><option value="end">in fondo alla pagina</option><option value="start">in cima alla pagina</option></select></label></div>'+
       '<div class="bb-rp-row"><label>Contenuto<select id="bb-rp-mmode"><option value="move">Sposta (la pagina di origine viene tolta)</option><option value="copy">Copia (la pagina di origine resta)</option></select></label></div>'+
       '<div class="bb-rp-row"><button type="button" class="bb-mini-btn accent" id="bb-rp-merge">Unisci</button></div>'+
       '<h4>Altro</h4>'+
       '<div class="bb-rp-row"><button type="button" class="bb-mini-btn" id="bb-rp-dup" title="Aggiunge una copia di ogni pagina selezionata subito dopo">Duplica</button><button type="button" class="bb-mini-btn danger" id="bb-rp-del" title="Toglie le pagine selezionate">Elimina</button><button type="button" class="bb-mini-btn" id="bb-rp-undo" title="Annulla l\'ultima modifica fatta qui">Annulla modifica</button><button type="button" class="bb-mini-btn" id="bb-rp-reset" title="Torna all\'ordine con cui hai aperto il pannello">Ripristina ordine</button></div>'+
     '</section>'+
    '</div>'+
    '<div class="bb-rp-foot"><span id="bb-rp-summary"></span><span class="bb-rp-spacer"></span><button type="button" class="bb-mini-btn" id="bb-rp-cancel">Annulla</button><button type="button" class="bb-mini-btn accent" id="bb-rp-apply">Applica</button></div>'+
   '</div>';
  document.body.appendChild(root);
  const on=(id,fn)=>$q(id).addEventListener('click',fn);
  on('bb-rp-close',()=>close()); on('bb-rp-cancel',()=>close()); on('bb-rp-apply',apply);
  on('bb-rp-all',()=>{ sel=new Set(items.map(x=>x.uid)); render(); }); on('bb-rp-none',()=>{ sel=new Set(); render(); });
  on('bb-rp-up',()=>moveStep(-1)); on('bb-rp-down',()=>moveStep(1)); on('bb-rp-first',()=>moveEdge(false)); on('bb-rp-last',()=>moveEdge(true));
  on('bb-rp-move',()=>moveTo(numField('bb-rp-target'),$q('bb-rp-where').value));
  on('bb-rp-merge',()=>merge(numField('bb-rp-mtarget'),$q('bb-rp-mmode').value,$q('bb-rp-mwhere').value));
  on('bb-rp-dup',duplicate); on('bb-rp-del',removeSel); on('bb-rp-undo',undo); on('bb-rp-reset',reset);
  const grid=$q('bb-rp-grid');
  grid.addEventListener('click',e=>{
    const c=e.target.closest('.bb-rp-page'); if(!c) return;
    const idx=indexOf(+c.dataset.uid);
    if(e.shiftKey&&lastIdx>=0){ const a=Math.min(lastIdx,idx), b=Math.max(lastIdx,idx); sel=new Set(e.ctrlKey||e.metaKey?sel:[]); for(let i=a;i<=b;i++) sel.add(items[i].uid); }
    else if(e.ctrlKey||e.metaKey){ const u=+c.dataset.uid; if(sel.has(u)) sel.delete(u); else sel.add(u); lastIdx=idx; }
    else { sel=new Set([+c.dataset.uid]); lastIdx=idx; }
    render();
  });
  grid.addEventListener('dblclick',e=>{ const c=e.target.closest('.bb-rp-page'); if(c){ const i=indexOf(+c.dataset.uid); $q('bb-rp-mtarget').value=i+1; $q('bb-rp-target').value=i+1; } });
  grid.addEventListener('dragstart',e=>{ const c=e.target.closest('.bb-rp-page'); if(!c) return; dragUid=+c.dataset.uid; e.dataTransfer.effectAllowed='move'; try{ e.dataTransfer.setData('text/plain',String(dragUid)); }catch(_){} });
  grid.addEventListener('dragover',e=>{ if(dragUid!=null){ e.preventDefault(); const c=e.target.closest('.bb-rp-page'); grid.querySelectorAll('.bb-rp-over').forEach(x=>x.classList.remove('bb-rp-over')); if(c) c.classList.add('bb-rp-over'); } });
  grid.addEventListener('dragleave',e=>{ if(e.target===grid) grid.querySelectorAll('.bb-rp-over').forEach(x=>x.classList.remove('bb-rp-over')); });
  grid.addEventListener('drop',e=>{ e.preventDefault(); const c=e.target.closest('.bb-rp-page'); dropBefore(c?+c.dataset.uid:-1); });
  grid.addEventListener('dragend',()=>{ dragUid=null; grid.querySelectorAll('.bb-rp-over').forEach(x=>x.classList.remove('bb-rp-over')); });
  root.addEventListener('mousedown',e=>{ if(e.target===root) close(); });
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'){ e.stopPropagation(); close(); }
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&e.target.tagName!=='INPUT'){ e.preventDefault(); e.stopPropagation(); undo(); }
  });
  window.addEventListener('resize',()=>{ if(root.classList.contains('open')) layoutMinis(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&root.classList.contains('open')){ e.stopPropagation(); close(); } },true);
}
function pageSizePx(){
  let [w,h]=PAGE_MM[State.pageSize]||PAGE_MM.A4; if(State.orient==='landscape') [w,h]=[h,w];
  return [w*MM2PX,h*MM2PX];
}
function fill(card){
  const it=items.find(x=>x.uid===+card.dataset.uid); if(!it) return;
  const mini=card.querySelector('.bb-thumb-mini'); if(!mini||mini.dataset.filled) return;
  mini.dataset.filled='1'; mini.innerHTML=it.html;
  const [pw,ph]=pageSizePx(), m=State.margins;
  mini.style.width=pw+'px'; mini.style.height=ph+'px';
  mini.style.padding=(m.top*MM2PX)+'px '+(m.right*MM2PX)+'px '+(m.bottom*MM2PX)+'px '+(m.left*MM2PX)+'px';
  const cs=getComputedStyle(State.pages[0].content);          // stessi carattere e interlinea delle pagine vere
  mini.style.boxSizing='border-box'; mini.style.fontSize=cs.fontSize; mini.style.fontFamily=cs.fontFamily; mini.style.lineHeight=cs.lineHeight;
  mini.style.transform='scale('+(card.clientWidth/pw)+')';
}
function layoutMinis(){ root.querySelectorAll('.bb-rp-page').forEach(c=>{ const m=c.querySelector('.bb-thumb-mini'); if(m&&m.dataset.filled){ const [pw]=pageSizePx(); m.style.transform='scale('+(c.clientWidth/pw)+')'; } }); }
function render(){
  const grid=$q('bb-rp-grid'); if(!grid) return;
  const [pw,ph]=pageSizePx();
  if(io) io.disconnect();
  io=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ fill(e.target); io.unobserve(e.target); } }),{root:grid,rootMargin:'300px'}):null;
  grid.innerHTML=items.map((it,i)=>{
    const tag=it.merged?'<span class="bb-rp-tag">'+esc(en()?'merged':'unita')+'</span>':(it.copy?'<span class="bb-rp-tag">'+esc(en()?'copy':'copia')+'</span>':'');
    const from=(it.orig.length===1&&it.orig[0]===i+1&&!it.copy&&!it.merged)?'':'<span class="bb-rp-from">'+esc((en()?'from p. ':'da pag. ')+it.orig.filter((v,k,a)=>a.indexOf(v)===k).join('+'))+'</span>';
    return '<div class="bb-rp-cell"><div class="bb-rp-page'+(sel.has(it.uid)?' on':'')+'" draggable="true" data-uid="'+it.uid+'" title="'+esc((en()?'Page ':'Pagina ')+(i+1))+'" style="aspect-ratio:'+pw+'/'+ph+'">'+
      '<div class="bb-thumb-mini"></div>'+tag+'</div><div class="bb-rp-num">'+(i+1)+'</div>'+from+'</div>';
  }).join('')+'<div class="bb-rp-end" data-end="1" title="Sposta qui, in fondo"></div>';
  grid.querySelectorAll('.bb-rp-page').forEach(c=>{ if(io) io.observe(c); else fill(c); });
  const k=sel.size;
  $q('bb-rp-selcount').textContent=k?(k+(k===1?' pagina selezionata':' pagine selezionate')):'';
  const n=items.length, was=State.pages.length;
  $q('bb-rp-summary').textContent=changed()?('Modifiche da applicare: '+plural(was,'pagina','pagine')+' → '+plural(n,'pagina','pagine')):('Nessuna modifica ('+plural(n,'pagina','pagine')+')');
  $q('bb-rp-apply').disabled=!changed();
  $q('bb-rp-undo').disabled=!undoStack.length;
  $q('bb-rp-reset').disabled=!undoStack.length;
  ['bb-rp-target','bb-rp-mtarget'].forEach(id=>{ $q(id).max=n; if(+$q(id).value>n) $q(id).value=n; });
  ['bb-rp-up','bb-rp-down','bb-rp-first','bb-rp-last','bb-rp-move','bb-rp-merge','bb-rp-dup','bb-rp-del'].forEach(id=>{ $q(id).disabled=!k; });
}
// zona di rilascio "in fondo"
function open(){
  build(); load(); root.classList.add('open'); render();
  setTimeout(()=>{ const g=$q('bb-rp-grid'); if(g) g.focus(); },30);
}
function close(){ if(root){ root.classList.remove('open'); items=[]; undoStack=[]; sel=new Set(); } }

BB.on('init',()=>{
  BBUI.icon('ico-reorder','<rect x="3" y="3" width="7" height="9" rx="1.2"/><rect x="14" y="12" width="7" height="9" rx="1.2"/><path d="M13 6h5a2 2 0 0 1 2 2v1"/><polyline points="18 7 20 9 22 7"/><path d="M11 18H6a2 2 0 0 1-2-2v-1"/><polyline points="6 17 4 15 2 17"/>');
  const btn={id:'bb-ins-reorder',label:'Riordina pagine',icon:'ico-reorder',title:'Sposta le pagine o unisci il contenuto di una pagina in un\'altra',onClick:open};
  if(!BBUI.addToGroup('insert','PDF / Pagina',[btn])) BBUI.group('insert','Pagine',[btn]);
});
BB.ReorderPages={open,close,get items(){ return items; },get sel(){ return sel; },select:ids=>{ sel=new Set(items.filter((x,i)=>ids.includes(i+1)).map(x=>x.uid)); render(); },moveTo,merge,duplicate,removeSel,undo,reset,apply};
})();
