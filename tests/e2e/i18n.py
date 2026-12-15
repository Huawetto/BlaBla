"""Interfaccia in inglese: nessun testo italiano residuo nelle schede, finestre e avvisi; ritorno all'italiano; contenuto intatto."""
import os, re, time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []

# parole tipicamente italiane (e lettere accentate): se compaiono in inglese, manca una traduzione
IT = re.compile(r"[àèéìòù]|\b(il|lo|la|le|gli|di|del|della|dei|delle|con|non|che|una|uno|sono|è|nel|nella|sul|sulla|alla|dal|dalla|stato|pagina|pagine|documento|apri|salva|testo|riga|righe|colonna|colonne|nuovo|nuova|elimina|modifica|aggiungi|inserisci|scegli|vuoi|puoi|mostra|tutti|tutte|della|questo|questa|sopra|sotto|dopo|prima|ogni|anche|solo|fatto|nessun|nessuna)\b", re.I)
# nomi di font e simili non vanno controllati
FONTISH = re.compile(r"^[A-Z][A-Za-z0-9 ]+$|^Català$|^Résumé / CV$")

JS = """()=>{
 const out=new Set(); const skip=e=>e.closest('.bb-page-content,.bb-no-i18n,.bb-thumb-mini,script,style,#bb-doc-title,.bb-fontlist-name,.bb-fonts,#bb-font-list,[data-font]');
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let n;
 while(n=w.nextNode()){ const p=n.parentElement; if(!p||skip(p)) continue; const t=n.nodeValue.replace(/\\s+/g,' ').trim(); if(t.length>1) out.add(t); }
 document.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e=>{ if(skip(e)) return; for(const a of ['title','placeholder','aria-label']){ const v=e.getAttribute(a); if(v) out.add(v.replace(/\\s+/g,' ').trim()); } });
 return [...out];
}"""


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    ctx = b.new_context(viewport={"width": 1600, "height": 950})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)
    before = pg.evaluate("()=>document.querySelector('.bb-page-content').innerHTML")
    title_it = pg.input_value("#bb-doc-title")
    seen = {}

    def collect(tag):
        for t in pg.evaluate(JS):
            if t in ("Català", "Résumé / CV") or "Benvenuto in BlaBla" in t:
                continue
            if IT.search(t) and not (FONTISH.match(t) and len(t.split()) <= 3 and not re.search(r"[àèéìòù]", t)):
                seen.setdefault(t, tag)

    pg.click("#bb-uilang")
    time.sleep(0.8)
    ok("pulsante passa a IT", pg.inner_text("#bb-uilang") == "IT")
    ok("lingua salvata", pg.evaluate("()=>localStorage.getItem('bb-ui-lang')") == "en" and pg.evaluate("()=>BB.uiLang()") == "en")
    ok("titolo predefinito tradotto", pg.input_value("#bb-doc-title") == "Untitled document", pg.input_value("#bb-doc-title"))
    ok("contenuto del documento intatto", pg.evaluate("()=>document.querySelector('.bb-page-content').innerHTML") == before)
    ok("alcune etichette in inglese", pg.evaluate("()=>document.body.innerText.includes('Templates')") and pg.evaluate("()=>document.body.innerText.includes('Save as')"))

    for t in pg.query_selector_all("[data-tab]"):
        t.click()
        time.sleep(0.3)
        collect("tab " + (t.inner_text() or ""))

    # Mappe Semplici: scheda, barra dell'oggetto e pannello (blocco, simbolo, collegamento, elenco)
    pg.click('[data-tab="maps"]')
    pg.evaluate("""()=>{const M=BB.Maps, a=M.insert('rect'), b=M.insert('circle'); a.style.left='40px'; a.style.top='60px'; b.style.left='300px'; b.style.top='200px'; M.render(a); M.render(b);
      BB.Media.select(a); M.addSymbol('!'); M.connect(a,b);}""")
    time.sleep(0.4)
    collect("mappe: collegamento")
    pg.evaluate("()=>{BB.Media.select(BB.State.pages[0].content.querySelector('.bb-mnode')); BB.Maps.openPanel();}")
    time.sleep(0.3)
    collect("mappe: blocco")
    pg.evaluate("()=>{const n=BB.State.pages[0].content.querySelector('.bb-mnode'); BB.Maps.sel.sym={el:n,i:0}; BB.Maps.openPanel(); BB.Maps.render(n,true);}")
    pg.evaluate("()=>{const s=document.querySelector('#bb-pages-scaler .bb-mn-sym'); s.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,clientX:s.getBoundingClientRect().left+5,clientY:s.getBoundingClientRect().top+5}));}")
    time.sleep(0.3)
    collect("mappe: simbolo")
    pg.evaluate("()=>{BB.Media.deselect(); BB.Maps.selectEdge(BB.State.pages[0].content,0);}")
    time.sleep(0.3)
    collect("mappe: collegamento selezionato")
    pg.evaluate("()=>{BB.Media.deselect(); BB.Maps.sel.edge=null; BB.State.pages[0].content.querySelectorAll('.bb-mnode,.bb-mlayer').forEach(n=>n.remove()); BB.Maps.closePanel();}")
    pg.click('[data-tab="home"]')

    def modal(name, js, wait=0.6, close="#bb-modal-cancel"):
        pg.evaluate(js)
        time.sleep(wait)
        collect(name)
        pg.evaluate("()=>{const c=document.querySelector('#bb-modal-back.open #bb-modal-cancel:not(.bb-hidden)')||document.querySelector('#bb-modal-back.open #bb-modal-ok'); if(c) c.click(); document.getElementById('bb-modal-back').classList.remove('open');}")
        time.sleep(0.3)

    pg.click(pc)
    pg.keyboard.press("F1")
    time.sleep(0.6)
    collect("scorciatoie")
    pg.evaluate("()=>document.getElementById('bb-modal-back').classList.remove('open')")
    modal("modelli", "()=>BB.Templates.openGallery()")
    modal("salva come", "()=>BB.SaveAs.open()")
    modal("intest/piè", "()=>document.getElementById('bb-ins-hf').click()")
    pg.evaluate("()=>BB.HeaderFooter.set({header:{l:'',c:'X',r:''}})")
    pg.evaluate("()=>document.getElementById('bb-hf-toggle').click()")
    time.sleep(0.3)
    collect("intest/piè nascosti")
    ok("avviso di intest/piè nascosti in inglese", pg.evaluate("()=>document.body.innerText.includes('Header and footer hidden')"))
    pg.evaluate("()=>BB.HeaderFooter.set({header:{l:'',c:'',r:''}})")
    modal("numeri pagina", "()=>document.getElementById('bb-ins-pn').click()")
    modal("nota", "()=>document.getElementById('bb-ins-fn').click()")
    modal("stili", "()=>document.getElementById('bb-cs-manage').click()")
    modal("nuovo stile", "()=>document.getElementById('bb-cs-add').click()")
    modal("cronologia", "()=>document.getElementById('bb-ver-open').click()")
    modal("aggiornamenti", "()=>BB.Update.show(null)")
    modal("conferma", "()=>{BB.Confirm.ask('Le modifiche non salvate andranno perse. Vuoi comunque creare un nuovo documento?',{title:'Creare un nuovo documento?',yesLabel:'Sì, crea nuovo'});}")
    # trova & sostituisci
    pg.keyboard.press("Control+F")
    time.sleep(0.5)
    collect("trova")
    pg.keyboard.press("Escape")
    # avvisi
    pg.evaluate("()=>{BB.toast('Seleziona del testo');BB.toast('Massimo 200 righe per tabella','err');BB.toast('3 sostituzioni','ok');}")
    time.sleep(0.4)
    collect("avvisi")

    # strumento «Impagina foto»
    from PIL import Image
    Image.new("RGB", (400, 300), (200, 60, 60)).save("i18n_a.png")
    Image.new("RGB", (300, 400), (60, 120, 200)).save("i18n_b.png")
    pg.click('[data-tab="insert"]')
    pg.click("#bb-ins-photos")
    pg.wait_for_selector("#bb-photos.open")
    pg.set_input_files("#bb-ph-file", ["i18n_a.png", "i18n_b.png"])
    time.sleep(1.5)
    collect("impagina foto")
    pg.click('.bb-ph-preset[data-id="custom"]')
    pg.select_option("#bb-ph-caption", "number")
    time.sleep(0.5)
    collect("impagina foto (personalizzata)")
    ok("Annulla dell'impaginazione diventa Cancel", pg.inner_text("#bb-ph-cancel") == "Cancel", pg.inner_text("#bb-ph-cancel"))
    ok("sommario dell'impaginazione in inglese", "photos" in pg.inner_text("#bb-ph-summary") and "page" in pg.inner_text("#bb-ph-summary"), pg.inner_text("#bb-ph-summary"))
    pg.keyboard.press("Escape")
    os.remove("i18n_a.png")
    os.remove("i18n_b.png")

    # strumento «Riordina pagine»
    pg.click('[data-tab="insert"]')
    pg.click("#bb-ins-reorder")
    pg.wait_for_selector("#bb-reorder.open")
    time.sleep(0.6)
    pg.locator("#bb-rp-grid .bb-rp-page").nth(0).click()
    pg.fill("#bb-rp-mtarget", "1")
    collect("riordina pagine")
    ok("Annulla del riordino diventa Cancel", pg.inner_text("#bb-rp-cancel") == "Cancel", pg.inner_text("#bb-rp-cancel"))
    ok("riepilogo del riordino in inglese", "No changes" in pg.inner_text("#bb-rp-summary"), pg.inner_text("#bb-rp-summary"))
    pg.keyboard.press("Escape")

    # componente «Bottone», barra dell'immagine e presentazione
    pg.evaluate("()=>BB.Pages.addPage()")
    pg.click('[data-tab="insert"]')
    pg.click("#bb-ins-button")
    time.sleep(0.6)
    pg.select_option("#bb-bt-act", "goto")
    pg.evaluate("()=>{const e=document.getElementById('bb-bt-goto'); e.value='9'; e.dispatchEvent(new Event('input',{bubbles:true}));}")
    time.sleep(0.3)
    collect("bottone (pannello)")
    ok("errore della destinazione in inglese", "does not exist" in pg.inner_text("#bb-bt-msg"), pg.inner_text("#bb-bt-msg"))
    ok("proprieta' e duplica in inglese", pg.evaluate("()=>[...document.querySelectorAll('#bb-img-toolbar button')].some(b=>/Properties/.test(b.textContent))"))
    pg.evaluate("()=>{const e=document.getElementById('bb-bt-goto'); e.value='2'; e.dispatchEvent(new Event('input',{bubbles:true}));}")
    time.sleep(0.2)
    collect("bottone (destinazione valida)")
    # bottone a 2 stati: pannello, elementi di ogni tipo, lista e scelta dell'elemento della pagina
    pg.select_option("#bb-bt-mode", "toggle")
    time.sleep(0.3)
    collect("bottone a 2 stati")
    for kind in ("dialog", "alert", "popup", "el"):
        pg.click("[data-add=%s]" % kind)
        time.sleep(0.2)
        collect("elemento: " + kind)
    pg.click("#bb-ui-list li[data-i='0'] .bb-ui-pick")
    pg.select_option("#bb-uif-act", "goto")
    pg.fill("#bb-uif-go", "9")
    time.sleep(0.2)
    collect("pulsante dell'elemento (pagina inesistente)")
    ok("errore della pagina del pulsante in inglese", "does not exist" in pg.inner_text("#bb-uif-gomsg"), pg.inner_text("#bb-uif-gomsg"))
    pg.fill("#bb-uif-go", "1")
    time.sleep(0.2)
    collect("pulsante dell'elemento (pagina valida)")
    ok("messaggio della pagina valida in inglese", pg.inner_text("#bb-uif-gomsg").startswith("On click it goes to page"), pg.inner_text("#bb-uif-gomsg"))
    pg.click("#bb-ui-list li[data-i='0'] [data-act=down]")
    pg.uncheck("#bb-bt-oauto")
    time.sleep(0.2)
    collect("bottone a 2 stati (aspetto da spento)")
    ok("lista elementi in inglese", "Dialog" in pg.inner_text("#bb-ui-list") and "Page element" in pg.inner_text("#bb-ui-list"), pg.inner_text("#bb-ui-list"))
    ok("transizione e velocita' in inglese", pg.evaluate("()=>{const t=document.getElementById('bb-present-trans'); return [...t.options].map(o=>o.textContent).join('|')}") == "None|Slide|Vertical slide|Fade|Zoom")
    pg.evaluate("()=>{BB.Media.deselect(); }")
    pg.evaluate("()=>{BB.Media.select(document.querySelector('.bb-page-content .bb-cbtn')); BB.Media.dims();}")
    time.sleep(0.4)
    collect("dimensioni e rotazione")
    pg.evaluate("()=>document.getElementById('bb-modal-cancel').click()")
    collect("barra oggetto")
    pg.evaluate("()=>BB.Present.start('first')")
    time.sleep(0.8)
    collect("presentazione")
    pg.keyboard.press("t")
    time.sleep(0.2)
    collect("presentazione (cambio transizione)")
    ok("avviso del cambio transizione in inglese", pg.inner_text("#bb-present .bb-pres-hint").startswith("Transition: "), pg.inner_text("#bb-present .bb-pres-hint"))
    ok("barra della presentazione in inglese", "Next" in pg.evaluate("()=>document.querySelector('#bb-present [data-a=next]').title"), pg.evaluate("()=>document.querySelector('#bb-present [data-a=next]').title"))
    pg.keyboard.press("Escape")
    time.sleep(0.3)

    print("--- testi italiani residui:", len(seen))
    for t, w in sorted(seen.items(), key=lambda kv: kv[1]):
        print("   [%s] %s" % (w, t[:160]))
    ok("nessun testo italiano residuo", not seen, len(seen))

    # ritorno all'italiano
    pg.click("#bb-uilang")
    time.sleep(0.8)
    ok("ritorno all'italiano: etichette originali", pg.evaluate("()=>document.body.innerText.includes('Modelli')") and not pg.evaluate("()=>document.body.innerText.includes('Templates')"))
    ok("titolo ripristinato", pg.input_value("#bb-doc-title") == title_it, pg.input_value("#bb-doc-title"))
    ok("tooltip originali", pg.evaluate("()=>document.getElementById('bb-new').title") == "Nuovo documento (Ctrl+N)", pg.evaluate("()=>document.getElementById('bb-new').title"))
    # la lingua resta dopo il ricaricamento
    pg.click("#bb-uilang")
    time.sleep(0.5)
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1.5)
    ok("la lingua inglese resta dopo il ricaricamento", pg.evaluate("()=>document.body.innerText.includes('Templates')"))
    # scrivere nel documento non viene tradotto
    pg.click(pc)
    pg.keyboard.type("Nuovo documento di prova")
    time.sleep(0.5)
    ok("il testo scritto nel documento resta com'è", "Nuovo documento di prova" in pg.evaluate("()=>document.querySelector('.bb-page-content').innerText"))
    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
