"""Intestazione, piè di pagina e numeri: interruttore per tutte le pagine (pannello e pulsante «Mostra/nascondi»),
i testi restano salvati, stato ricordato dopo il ricaricamento, nessun margine forzato da nascosti."""
import time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append((str(e) + " | " + str(getattr(e, "stack", "")))[:500]))
    pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "404" not in m.text and "font" not in m.text.lower() else None)
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)
    pg.evaluate("()=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'portrait',margins:{top:10,bottom:10,left:20,right:20}},pages:['<h1>Uno</h1>','<h1>Due</h1>','<h1>Tre</h1>']}); BB.Pages.markPageStarts();}")
    time.sleep(0.6)

    def shown():
        return pg.evaluate("()=>[...document.querySelectorAll('#bb-pages-scaler .bb-hf')].filter(e=>getComputedStyle(e).display!=='none'&&e.textContent.trim()).length")

    def btn_pressed():
        return pg.evaluate("()=>document.getElementById('bb-hf-toggle').getAttribute('aria-pressed')")

    def margins():
        return pg.evaluate("()=>JSON.stringify(BB.State.margins)")

    ok("pulsante «Mostra/nascondi» nella scheda Inserisci", pg.evaluate("()=>!!document.getElementById('bb-hf-toggle')"))
    # senza nulla di impostato: avvisa e apre il pannello
    pg.click('[data-tab="insert"]')
    pg.click("#bb-hf-toggle")
    time.sleep(0.4)
    ok("niente di impostato: il pulsante apre il pannello", pg.evaluate("()=>!!document.getElementById('bb-hf-on')"))
    ok("...con l'interruttore acceso di default", pg.evaluate("()=>document.getElementById('bb-hf-on').checked"))
    pg.fill('[data-z="hc"]', "Rapporto")
    pg.fill('[data-z="fl"]', "Riservato")
    pg.select_option("#bb-hf-numpos", "f-r")
    pg.click("#bb-modal-ok")
    time.sleep(0.5)
    ok("impostati: visibili su tutte le 3 pagine (intestazione + piè)", shown() == 6, shown())
    ok("pulsante premuto (acceso)", btn_pressed() == "true")
    m_on = margins()

    # ---------------- nascondi con il pulsante ----------------
    pg.click("#bb-hf-toggle")
    time.sleep(0.4)
    ok("nascosti in tutte le pagine", shown() == 0, shown())
    ok("pulsante non premuto", btn_pressed() == "false")
    cfg = pg.evaluate("()=>BB.HeaderFooter.get()")
    ok("i testi restano salvati", cfg["header"]["c"] == "Rapporto" and cfg["footer"]["l"] == "Riservato" and cfg["num"]["pos"] == "f-r" and cfg["on"] is False, cfg)
    ok("e nel documento (meta.ext.hf.on=false)", pg.evaluate("()=>BB.getExt().hf&&BB.getExt().hf.on===false&&BB.getExt().hf.header.c==='Rapporto'"))
    ok("una pagina nuova eredita lo stato nascosto", (pg.evaluate("()=>{BB.Pages.addPage(); return true}"), time.sleep(0.4), shown() == 0)[2])
    pg.evaluate("()=>BB.Pages.deletePage?BB.Pages.deletePage(BB.State.pages.length-1):0")
    # ---------------- ricarica: resta nascosto ----------------
    time.sleep(2.5)
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1.5)
    ok("dopo il ricaricamento resta nascosto, con i testi", shown() == 0 and pg.evaluate("()=>BB.HeaderFooter.get().header.c")=="Rapporto" and pg.evaluate("()=>BB.HeaderFooter.get().on")is False)
    pg.click('[data-tab="insert"]')
    ok("...e il pulsante lo mostra spento", btn_pressed() == "false")

    # ---------------- riattiva con il pulsante ----------------
    pg.click("#bb-hf-toggle")
    time.sleep(0.4)
    ok("riattivati: tornano uguali su tutte le pagine", shown() == 6 and pg.evaluate("()=>[...document.querySelectorAll('#bb-pages-scaler .bb-hf-header')].every(e=>e.textContent.includes('Rapporto'))"), shown())
    ok("pulsante di nuovo premuto", btn_pressed() == "true")

    # ---------------- interruttore nel pannello ----------------
    pg.click("#bb-ins-hf")
    time.sleep(0.4)
    ok("pannello: interruttore acceso e testi presenti", pg.evaluate("()=>document.getElementById('bb-hf-on').checked&&document.querySelector('[data-z=\"hc\"]').value==='Rapporto'"))
    pg.uncheck("#bb-hf-on")
    pg.click("#bb-modal-ok")
    time.sleep(0.4)
    ok("pannello: spegnere nasconde tutto", shown() == 0 and btn_pressed() == "false")
    pg.click("#bb-ins-hf")
    time.sleep(0.4)
    ok("riaperto: interruttore spento, testi ancora li'", pg.evaluate("()=>!document.getElementById('bb-hf-on').checked&&document.querySelector('[data-z=\"hc\"]').value==='Rapporto'"))
    pg.check("#bb-hf-on")
    pg.click("#bb-modal-ok")
    time.sleep(0.4)
    ok("pannello: riaccendere mostra tutto", shown() == 6)

    # ---------------- numeri di pagina mentre e' spento ----------------
    pg.click("#bb-hf-toggle")
    time.sleep(0.3)
    pg.click("#bb-ins-pn")
    time.sleep(0.3)
    pg.select_option("#bb-pn-pos", "f-c")
    pg.click("#bb-modal-ok")
    time.sleep(0.4)
    ok("scegliere dove mettere i numeri li riaccende", shown() > 0 and pg.evaluate("()=>BB.HeaderFooter.get().on") is True, shown())

    # ---------------- margini: nascosti non forzano nulla ----------------
    pg.evaluate("()=>{BB.HeaderFooter.set({on:false,header:{l:'',c:'Testo',r:''},footer:{l:'',c:'',r:''},num:{pos:'',fmt:'n'}}); BB.PdfMedia.applyMargins({top:10,bottom:10,left:20,right:20}); BB.Pages.restyleAll();}")
    time.sleep(0.4)
    pg.evaluate("()=>BB.HeaderFooter.set(Object.assign(BB.HeaderFooter.get(),{size:10}))")
    time.sleep(0.3)
    mg = pg.evaluate("()=>BB.State.margins")
    ok("nascosti: i margini restano quelli scelti (nessun aumento forzato)", mg["top"] == 10 and mg["bottom"] == 10, mg)
    ok("nessuna intestazione visibile", shown() == 0)

    ok("nessun errore JS", not errs, errs[:3])
    b.close()

print("\nFALLITI:", fails)
raise SystemExit(1 if fails else 0)
