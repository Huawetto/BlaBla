"""Immagine importata da PDF (in un paragrafo che la distanzia dal testo) con il testo sotto: selezionarla, cliccare una
maniglia, ridimensionarla, spostarla o ruotarla non deve far salire il testo al suo posto."""
import time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []
GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs="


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

    def load(extra=""):
        pg.evaluate("""(a)=>{const g=a[0], x=a[1]; BB.Pages.deserialize({meta:{pageSize:'A4',orient:'portrait'},pages:[
          '<p data-bb-src="pdf" style="margin:20px 0 0 30px;line-height:0"><img data-bb-extract="image" src="'+g+'" alt="Figura" style="width:300px;height:200px"></p><p data-bb-src="pdf" style="margin:10px 0 0 0">Testo sotto</p>'+x]}); BB.Pages.markPageStarts();}""", [GIF, extra])
        time.sleep(0.5)

    P = "#bb-pages-scaler .bb-page-content"
    top = lambda: pg.evaluate("()=>Math.round([...document.querySelectorAll('%s p')].find(p=>p.textContent.includes('Testo sotto')).getBoundingClientRect().top)" % P)
    pos = lambda: pg.evaluate("()=>document.querySelector('%s img').style.position||'static'" % P)
    imgh = lambda: pg.evaluate("()=>document.querySelector('%s img').offsetHeight" % P)
    center = lambda: pg.evaluate("()=>{const r=document.querySelector('%s img').getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}" % P)
    handle = lambda q: pg.evaluate("(q)=>{const h=document.querySelector('#bb-img-handles .bb-img-handle[data-pos='+q+']').getBoundingClientRect(); return [h.x+h.width/2,h.y+h.height/2]}", q)

    def sel():
        c = center()
        pg.mouse.click(c[0], c[1])
        time.sleep(0.3)

    load()
    t0 = top()
    sel()
    ok("selezionare l'immagine non muove il testo", top() == t0 and pos() == "static", (t0, top(), pos()))
    for q in ("se", "nw", "e", "s", "rot"):
        h = handle(q)
        pg.mouse.move(h[0], h[1])
        pg.mouse.down()
        pg.mouse.up()
        time.sleep(0.2)
        ok("clic sulla maniglia '%s' senza trascinare: tutto fermo" % q, top() == t0 and pos() == "static", (q, t0, top(), pos()))
    # toolbar: non cambia nulla finche' non si agisce
    # ridimensionare resta nel testo: il testo sotto segue l'immagine
    h0 = imgh()
    h = handle("se")
    pg.mouse.move(h[0], h[1])
    pg.mouse.down()
    pg.mouse.move(h[0] - 40, h[1] - 30, steps=5)
    pg.mouse.up()
    time.sleep(0.3)
    ok("ridimensionare da una maniglia resta nel testo (non diventa libera)", pos() == "static" and imgh() < h0, (pos(), h0, imgh()))
    ok("...e il testo sotto segue (sale solo quanto l'immagine si e' ridotta)", abs((t0 - top()) - (h0 - imgh())) <= 2, (t0, top(), h0, imgh()))
    pg.keyboard.press("Control+z")
    # pulsanti +/- 10% restano nel testo
    load()
    t0 = top()
    sel()
    pg.click("#bb-img-toolbar button:has-text('+ 10%')")
    time.sleep(0.3)
    ok("+10% resta nel testo e il testo scende", pos() == "static" and top() > t0, (pos(), t0, top()))

    # spostare: l'immagine diventa libera ma il testo NON sale
    load()
    t0 = top()
    sel()
    c = center()
    pg.mouse.move(c[0], c[1])
    pg.mouse.down()
    pg.mouse.move(c[0] + 150, c[1] + 40, steps=6)
    pg.mouse.up()
    time.sleep(0.3)
    ok("spostare: l'immagine diventa libera", pos() == "absolute")
    ok("...e il testo resta dov'era", top() == t0, (t0, top()))
    # ruotare dalla maniglia (trascinando)
    load()
    t0 = top()
    sel()
    h = handle("rot")
    pg.mouse.move(h[0], h[1])
    pg.mouse.down()
    pg.mouse.move(h[0] + 80, h[1] + 60, steps=6)
    pg.mouse.up()
    time.sleep(0.3)
    ok("ruotare trascinando: libera e testo fermo", pos() == "absolute" and top() == t0, (pos(), t0, top()))
    # pulsanti di rotazione e frecce
    load()
    t0 = top()
    sel()
    pg.click("#bb-img-toolbar button[title='Ruota di 90° a destra']")
    time.sleep(0.3)
    ok("pulsante ruota: testo fermo", top() == t0, (t0, top()))
    load()
    t0 = top()
    sel()
    pg.keyboard.press("ArrowDown")
    time.sleep(0.2)
    ok("freccia: testo fermo", top() == t0 and pos() == "absolute", (t0, top(), pos()))
    load()
    t0 = top()
    sel()
    pg.click("#bb-img-toolbar button:has-text('Centro')")
    time.sleep(0.3)
    ok("allinea al centro: testo fermo", top() == t0, (t0, top()))
    # un'immagine dentro una riga di testo lascia il posto alle parole (nessuno spazio fantasma)
    pg.evaluate("""(g)=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'portrait'},pages:['<p>Parola <img src="'+g+'" style="width:60px;height:60px"> altra parola</p><p>Sotto</p>']}); BB.Pages.markPageStarts();}""", GIF)
    time.sleep(0.4)
    a = pg.evaluate("()=>Math.round([...document.querySelectorAll('%s p')].find(p=>p.textContent.trim()==='Sotto').getBoundingClientRect().top)" % P)
    c = center()
    pg.mouse.click(c[0], c[1])
    pg.mouse.move(c[0], c[1])
    pg.mouse.down()
    pg.mouse.move(c[0] + 80, c[1] + 10, steps=5)
    pg.mouse.up()
    time.sleep(0.3)
    bb = pg.evaluate("()=>Math.round([...document.querySelectorAll('%s p')].find(p=>p.textContent.trim()==='Sotto').getBoundingClientRect().top)" % P)
    ok("immagine dentro una riga: le parole si richiudono (nessun vuoto fantasma)", bb < a, (a, bb))

    ok("nessun errore JS", not errs, errs[:3])
    b.close()

print("\nFALLITI:", fails)
raise SystemExit(1 if fails else 0)
