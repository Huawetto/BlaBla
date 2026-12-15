/* Correttore ortografico (si può spegnere). La lingua del documento è sempre l'italiano: il menu di scelta è stato tolto
   perché non cambiava nulla di visibile. */
(function(){
'use strict';
const {State}=BB;
const LANGS=[['it','Italiano']];
let cfg={code:'it',spell:true};

function apply(){
  State.pages.forEach(p=>{
    const c=p.content;
    if(c.getAttribute('lang')!==cfg.code) c.setAttribute('lang',cfg.code);
    const sp=cfg.spell?'true':'false'; if(c.getAttribute('spellcheck')!==sp) c.setAttribute('spellcheck',sp);
  });
}
function set(next,quiet){
  cfg=Object.assign({},cfg,next); apply();
  const chk=document.getElementById('bb-spell-chk');
  if(chk) chk.checked=cfg.spell;
  if(!quiet){ BB.Autosave.mark(); BB.History.snapshot(); }
}

BB.on('init',()=>{
  const layout=document.querySelector('.bb-panel[data-panel="layout"]'); if(!layout) return;
  const g=document.createElement('div'); g.className='bb-group';
  g.innerHTML='<div class="bb-group-body"><div class="bb-group-rows"><div class="bb-group-row"><label class="bb-small" style="display:flex;align-items:center;gap:6px;cursor:pointer" title="Sottolinea le parole sbagliate mentre scrivi, con i dizionari installati nel sistema"><input type="checkbox" id="bb-spell-chk" checked> Correttore ortografico</label></div></div></div><div class="bb-group-label">Correzione</div>';
  layout.appendChild(g);
  document.getElementById('bb-spell-chk').addEventListener('change',e=>set({spell:e.target.checked}));
});
BB.extension('lang',()=>cfg.spell?undefined:{code:'it',spell:false},v=>{ cfg={code:'it',spell:!(v&&v.spell===false)}; });
BB.on('renumber',apply); BB.on('deserialized',()=>set({},true)); BB.on('ready',()=>set({},true));
BB.Language={get:()=>Object.assign({},cfg),set,LANGS};
})();
