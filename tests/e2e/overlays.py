"""Barre e maniglie dell'immagine: restano dentro l'area di scrittura, la pagina dell'app non scorre mai da sola."""
import time, io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


Image.new("RGB", (900, 700), (200, 220, 240)).save("ov.png")
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_context(viewport={"width": 1500, "height": 800}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)
    pg.click(pc)
    pg.keyboard.press("Control+A")
    pg.keyboard.press("Delete")
    for _ in range(14):
        pg.keyboard.type("Riga di testo per spingere l'immagine in basso nella pagina")
        pg.keyboard.press("Enter")
    pg.set_input_files("#bb-file-img", "ov.png")
    time.sleep(1.5)

    def doc_scroll():
        return pg.evaluate("()=>({sy:window.scrollY, sh:document.scrollingElement.scrollHeight, ih:window.innerHeight, sw:document.scrollingElement.scrollWidth, iw:window.innerWidth})")

    def geometry():
        return pg.evaluate("""()=>{
          const a=document.getElementById('bb-editor-area').getBoundingClientRect();
          const tb=document.getElementById('bb-img-toolbar'), tr=tb.getBoundingClientRect();
          const hs=[...document.querySelectorAll('#bb-img-handles .bb-img-handle')].filter(h=>h.style.display!=='none').map(h=>h.getBoundingClientRect());
          const inside=(r,m)=>r.left>=a.left-m&&r.right<=a.right+m&&r.top>=a.top-m&&r.bottom<=a.bottom+m;
          return {tbOpen:tb.classList.contains('open'), tbVisible:getComputedStyle(tb).visibility!=='hidden', tbInside:inside(tr,1), handlesInside:hs.every(r=>inside({left:r.left+5,right:r.right-5,top:r.top+5,bottom:r.bottom-5},1)), nHandles:hs.length}}""")

    pg.eval_on_selector(pc + " img", "e=>e.scrollIntoView({block:'end'})")
    time.sleep(0.4)
    bx = pg.eval_on_selector(pc + " img", "e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,Math.min(r.y+r.height/2, window.innerHeight-40)]}")
    pg.mouse.click(bx[0], bx[1])
    time.sleep(0.5)
    d = doc_scroll()
    ok("selezione: la pagina dell'app non scorre", d["sy"] == 0 and d["sh"] <= d["ih"] + 1 and d["sw"] <= d["iw"] + 1, d)
    g = geometry()
    ok("barra e maniglie dentro l'area di scrittura", g["tbOpen"] and g["tbInside"] and g["handlesInside"], g)

    # immagine mezza fuori dal bordo basso: le maniglie esterne spariscono, la pagina non scorre
    pg.evaluate("()=>{const a=document.getElementById('bb-editor-area'); a.scrollTop=a.scrollTop+120;}")
    time.sleep(0.5)
    pg.mouse.click(bx[0], bx[1])
    time.sleep(0.4)
    d = doc_scroll()
    ok("immagine tagliata dal bordo: nessuno scroll della pagina", d["sy"] == 0 and d["sh"] <= d["ih"] + 1, d)
    g = geometry()
    ok("maniglie e barra restano nell'area", g["handlesInside"] and (g["tbInside"] or not g["tbVisible"]), g)

    # spostamento verso il basso trascinando
    pg.eval_on_selector(pc + " img", "e=>e.scrollIntoView({block:'center'})")
    time.sleep(0.3)
    bx = pg.eval_on_selector(pc + " img", "e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}")
    pg.mouse.move(bx[0], bx[1])
    pg.mouse.down()
    pg.mouse.move(bx[0], bx[1] + 400, steps=10)
    pg.mouse.up()
    time.sleep(0.5)
    d = doc_scroll()
    ok("dopo il trascinamento nessuno scroll della pagina", d["sy"] == 0 and d["sh"] <= d["ih"] + 1, d)

    # zoom: le maniglie seguono e restano dentro
    pg.click('[data-tab="view"]')
    pg.click("#bb-zoom-in2")
    time.sleep(0.5)
    d = doc_scroll()
    g = geometry()
    ok("dopo lo zoom ancora nessuno scroll", d["sy"] == 0 and d["sh"] <= d["ih"] + 1, d)
    ok("dopo lo zoom maniglie dentro l'area", g["handlesInside"], g)

    # tabella: stessa regola
    pg.click(pc)
    pg.keyboard.press("Control+End")
    pg.evaluate("()=>{ const f=[...document.querySelectorAll('[id]')].find(e=>e.id==='bb-tbl-rows'); }")
    ok("nessun errore JS", not errs, errs[:3])
    b.close()
import os

os.remove("ov.png")
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
