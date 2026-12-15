"""PDF senza bottoni: in «Salva come» l'opzione «Includi i bottoni nel PDF» (spenta per default, solo per i formati PDF, ricordata)
e lo stato di stampa che nasconde i bottoni senza spostare il resto della pagina."""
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
    pg = b.new_context(viewport={"width": 1400, "height": 900}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append((str(e) + " | " + str(getattr(e, "stack", "")))[:500]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)
    ev = pg.evaluate

    ev("()=>{const c=BB.State.pages[0].content; c.innerHTML='<p>Prima</p>'; const b=BB.Buttons.insert(); }")
    time.sleep(0.4)
    ok("c'è un bottone nella pagina", ev("document.querySelectorAll('.bb-page-content .bb-cbtn').length") >= 1)
    top = lambda: ev("()=>Math.round(document.querySelector('.bb-page-content p').getBoundingClientRect().top)")
    vis = lambda: ev("()=>getComputedStyle(document.querySelector('.bb-page-content .bb-cbtn')).visibility")
    t0 = top()
    ok("normalmente il bottone si vede", vis() == "visible")

    # stato di stampa
    ev("()=>{window.__r=BB.ExportFile._printState({buttons:false});}")
    ok("PDF senza bottoni: nascosto", vis() == "hidden" and ev("document.documentElement.classList.contains('bb-pdf-nobtn')"))
    ok("e il resto della pagina non si sposta", top() == t0)
    ev("()=>window.__r()")
    ok("dopo l'esportazione torna tutto come prima", vis() == "visible" and not ev("document.documentElement.classList.contains('bb-pdf-nobtn')"))
    ev("()=>{window.__r=BB.ExportFile._printState({buttons:true});}")
    ok("con «Includi i bottoni» restano visibili", vis() == "visible")
    ev("()=>window.__r()")
    ev("()=>{window.__r=BB.ExportFile._printState();}")
    ok("senza opzioni i bottoni sono tolti (default)", vis() == "hidden")
    ev("()=>window.__r()")

    # pannello Salva come
    ev("()=>BB.SaveAs.open()")
    time.sleep(0.4)
    opt = lambda: ev("()=>!document.getElementById('bb-saveas-pdfopt').classList.contains('bb-hidden')")
    ok("formato .blab: l'opzione non compare", not opt())
    pg.check('input[name="bb-saveas-fmt"][value="pdf"]')
    ok("formato PDF: l'opzione compare", opt())
    ok("spenta per default", not ev("document.getElementById('bb-saveas-btns').checked"))
    pg.check('input[name="bb-saveas-fmt"][value="blab"]')
    ok("tornando a .blab sparisce", not opt())
    pg.check('input[name="bb-saveas-fmt"][value="pdf"]')
    pg.check('#bb-saveas-btns')
    # intercetta l'esportazione per vedere con quali opzioni parte
    ev("()=>{window.__o=null; BB.ExportFile.pdf=(n,o)=>{window.__o=o;};}")
    pg.click("#bb-modal-ok")
    time.sleep(0.4)
    ok("l'esportazione parte con buttons:true", ev("window.__o&&window.__o.buttons===true"), str(ev("window.__o")))
    ok("la scelta viene ricordata", ev("BB.SaveAs.keepButtons()"))
    ev("()=>BB.SaveAs.open()")
    time.sleep(0.4)
    pg.check('input[name="bb-saveas-fmt"][value="pdf"]')
    ok("riaprendo, la casella è come l'ultima volta", ev("document.getElementById('bb-saveas-btns').checked"))
    pg.uncheck('#bb-saveas-btns')
    pg.click("#bb-modal-ok")
    time.sleep(0.4)
    ok("senza spunta: buttons:false", ev("window.__o&&window.__o.buttons===false"), str(ev("window.__o")))

    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
