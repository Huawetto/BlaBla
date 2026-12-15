"""Sotto l'ultima pagina non resta spazio vuoto da scorrere (a nessuno zoom) e, ingrandendo, si raggiunge anche il lato sinistro."""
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
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    time.sleep(1)
    pg.evaluate("()=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'portrait'},pages:['<h1>1</h1>','<h1>2</h1>','<h1>3</h1>','<h1>4</h1>','<h1>5</h1>']}); BB.Pages.markPageStarts();}")
    time.sleep(0.6)
    for z in (50, 70, 100, 150, 200):
        pg.evaluate("(z)=>BB.Zoom.set(z)", z)
        time.sleep(0.3)
        r = pg.evaluate("""()=>{const a=document.getElementById('bb-editor-area'); a.scrollTop=a.scrollHeight;
          const ar=a.getBoundingClientRect(), last=BB.State.pages[BB.State.pages.length-1].el.getBoundingClientRect();
          const first=BB.State.pages[0].el;
          a.scrollLeft=0; const fl=first.getBoundingClientRect().left-ar.left;
          return {sotto:ar.bottom-last.bottom, sx:fl, sw:a.scrollWidth, cw:a.clientWidth}}""")
        ok("zoom %d%%: sotto l'ultima pagina solo il margine" % z, r["sotto"] < 60, str(round(r["sotto"])))
        ok("zoom %d%%: il lato sinistro della prima pagina si raggiunge" % z, r["sx"] >= -1, str(round(r["sx"])))
        ok("zoom %d%%: nessuno scorrimento orizzontale inutile" % z, z > 100 or r["sw"] <= r["cw"] + 1, "%s/%s" % (r["sw"], r["cw"]))
    ok("nessun errore JS", not errs, str(errs[:2]))
    b.close()

print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
