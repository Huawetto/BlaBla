"""Immagini libere: si spostano (anche di poco e tra le pagine), si ruotano, si ridimensionano su un solo asse, restano
dentro la pagina; la barra della tabella non compare sulle foto; i margini non fanno uscire il contenuto."""
import os, time, math
from playwright.sync_api import sync_playwright
from PIL import Image

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
HERE = os.path.dirname(os.path.abspath(__file__))
fails = []


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


IMG = os.path.join(HERE, "fl_img.png")
TALL = os.path.join(HERE, "fl_tall.png")
Image.new("RGB", (300, 200), (80, 140, 220)).save(IMG)
Image.new("RGB", (400, 3200), (220, 140, 80)).save(TALL)

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_context(viewport={"width": 1500, "height": 1000}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append((str(e) + " | " + str(getattr(e, "stack", "")))[:600]))
    pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "404" not in m.text and "font" not in m.text.lower() else None)

    def fresh():
        pg.goto(URL)
        pg.wait_for_selector(pc)
        pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
        pg.reload()
        pg.wait_for_selector(pc)
        time.sleep(1)

    def state(sel="img"):
        return pg.evaluate("""(sel)=>{const o=document.querySelector('.bb-page-content '+sel); if(!o) return null; const page=o.closest('.bb-page'), pr=page.getBoundingClientRect(), s=pr.width/page.offsetWidth;
          const th=(parseFloat((/rotate\\((-?[\\d.]+)deg\\)/.exec(o.style.transform||'')||[0,0])[1])||0)*Math.PI/180, w=o.offsetWidth, h=o.offsetHeight;
          const bw=Math.abs(w*Math.cos(th))+Math.abs(h*Math.sin(th)), bh=Math.abs(w*Math.sin(th))+Math.abs(h*Math.cos(th));
          const cx=(parseFloat(o.style.left)||0)+w/2, cy=(parseFloat(o.style.top)||0)+h/2;
          return {left:parseFloat(o.style.left)||0, top:parseFloat(o.style.top)||0, w, h, rot:th*180/Math.PI, abs:o.style.position==='absolute',
            direct:o.parentNode.classList.contains('bb-page-content'), page:BB.State.pages.findIndex(x=>x.el===page), scale:s,
            inside: cx-bw/2>=-1 && cx+bw/2<=page.offsetWidth+1 && cy-bh/2>=-1 && cy+bh/2<=page.offsetHeight+1, pw:page.offsetWidth, ph:page.offsetHeight}}""", sel)

    def center(sel="img"):
        return pg.eval_on_selector(pc + " " + sel, "e=>{const r=e.getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2]}")

    def handle(pos):
        return pg.evaluate("(p)=>{const h=document.querySelector('#bb-img-handles .bb-img-handle[data-pos='+p+']'); if(!h||h.style.display==='none') return null; const r=h.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}", pos)

    def drag(a, bpt, steps=10):
        pg.mouse.move(a[0], a[1])
        pg.mouse.down()
        pg.mouse.move(bpt[0], bpt[1], steps=steps)
        pg.mouse.up()
        time.sleep(0.25)

    fresh()
    pg.click(pc)
    pg.keyboard.type("Testo di prova sopra l'immagine")
    pg.evaluate("()=>BB.Zoom.set(80)")
    pg.set_input_files("#bb-file-img", IMG)
    time.sleep(1.2)

    # ---- selezione: solo la barra dell'immagine, mai quella della tabella
    c = center()
    pg.mouse.click(*c)
    time.sleep(0.3)
    ok("clic sull'immagine: barra immagine aperta", pg.evaluate("()=>document.getElementById('bb-img-toolbar').classList.contains('open')"))
    ok("clic sull'immagine: barra tabella chiusa", not pg.evaluate("()=>document.getElementById('bb-table-toolbar').classList.contains('open')"))
    ok("maniglia di rotazione visibile", handle("rot") is not None)

    # ---- spostamento libero
    pr0 = pg.evaluate("()=>{const r=document.querySelector('.bb-page').getBoundingClientRect(); return [r.left,r.top]}")
    r0 = pg.eval_on_selector(pc + " img", "e=>{const r=e.getBoundingClientRect(); return [r.left,r.top]}")
    sc0 = state()["scale"]
    s0left, s0top = (r0[0] - pr0[0]) / sc0, (r0[1] - pr0[1]) / sc0
    drag(center(), [c[0] + 120, c[1] + 80])
    s1 = state()
    ok("trascinando diventa libera (assoluta, figlia della pagina)", s1["abs"] and s1["direct"], s1)
    ok("spostata di circa +120/+80 (in pixel di pagina: /scala)", abs(s1["left"] - s0left - 120 / s1["scale"]) < 8 and abs(s1["top"] - s0top - 80 / s1["scale"]) < 8, (s0left, s0top, s1))

    # ---- con lo zoom il movimento resta 1:1 col mouse
    pg.evaluate("()=>{BB.Zoom.set(150); document.querySelector('.bb-page-content img').scrollIntoView({block:'center'});}")
    time.sleep(0.6)
    c = center()
    a = state()
    drag(c, [c[0] - 150, c[1] + 0])
    z = state()
    ok("zoom 150%: 150 px di mouse = 100 px di pagina", abs((a["left"] - z["left"]) - 100) < 5, (a["left"], z["left"]))
    pg.evaluate("()=>{BB.Zoom.set(80); document.querySelector('.bb-page').scrollIntoView({block:'start'});}")
    time.sleep(0.5)

    # ---- frecce: 1 px, Maiusc 10 px
    pg.mouse.click(*center())
    a = state()
    pg.keyboard.press("ArrowRight")
    pg.keyboard.press("ArrowRight")
    pg.keyboard.press("Shift+ArrowDown")
    time.sleep(0.2)
    n = state()
    ok("frecce: destra x2 = +2 px, Maiusc+giu' = +10 px", abs(n["left"] - a["left"] - 2) < 0.6 and abs(n["top"] - a["top"] - 10) < 0.6, (a, n))
    ok("la barra e le maniglie seguono", handle("se") is not None)

    # ---- rotazione con il pulsante
    pg.evaluate("()=>[...document.querySelectorAll('#bb-img-toolbar button')].find(b=>b.textContent==='↷').click()")
    time.sleep(0.2)
    r = state()
    ok("ruota di 90°", abs(r["rot"] - 90) < 0.2 and r["inside"], r)
    # maniglia est ruotata: ora sta in basso rispetto al centro
    ce, he = center(), handle("e")
    ok("a 90° la maniglia 'est' sta sotto il centro", he and abs(he[0] - ce[0]) < 4 and he[1] > ce[1] + 20, (ce, he))
    # ridimensiono la larghezza (asse x dell'oggetto) trascinando la maniglia verso il basso di 40 px: cambia solo la larghezza
    before = state()
    drag(he, [he[0], he[1] + 40])
    after = state()
    ok("a 90°: la maniglia 'est' cambia SOLO la larghezza", abs((after["w"] - before["w"]) - 40 / after["scale"]) < 4 and after["h"] == before["h"], (before["w"], after["w"], before["h"], after["h"]))
    # centro che si sposta di metà: il lato opposto resta fermo
    # rotazione libera con la maniglia tonda
    hr, cc = handle("rot"), center()
    ang = math.radians(30)
    tgt = [cc[0] + 200 * math.sin(ang), cc[1] - 200 * math.cos(ang)]
    drag(hr, tgt)
    ok("maniglia tonda: ruota a 30° (calamita 15° con Maiusc non richiesta)", abs(state()["rot"] - 30) < 3.5, state()["rot"])
    pg.mouse.move(*handle("rot"))
    pg.keyboard.down("Shift")
    pg.mouse.down()
    pg.mouse.move(cc[0] + 200 * math.sin(math.radians(37)), cc[1] - 200 * math.cos(math.radians(37)), steps=6)
    pg.mouse.up()
    pg.keyboard.up("Shift")
    time.sleep(0.2)
    ok("con Maiusc ruota a scatti di 15°", abs(state()["rot"] - 30) < 0.6 or abs(state()["rot"] - 45) < 0.6, state()["rot"])
    pg.evaluate("()=>{BB.Media.selected&&BB.Media._setRot(BB.Media.selected,0); BB.Media._updateHandles();}")

    # ---- un solo asse (senza rotazione): maniglia nord cambia solo l'altezza
    b0 = state()
    hn = handle("n")
    drag(hn, [hn[0], hn[1] - 30])
    b1 = state()
    ok("maniglia nord: cambia solo l'altezza", abs((b1["h"] - b0["h"]) - 30 / b1["scale"]) < 4 and b1["w"] == b0["w"], (b0, b1))
    he = handle("e")
    drag(he, [he[0] + 40, he[1]])
    b2 = state()
    ok("maniglia est: cambia solo la larghezza", abs((b2["w"] - b1["w"]) - 40 / b2["scale"]) < 4 and b2["h"] == b1["h"], (b1, b2))

    # ---- non esce dalla pagina
    c = center()
    pr = pg.evaluate("()=>{const r=document.querySelector('.bb-page').getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]}")
    drag(c, [pr[0] - 250, pr[1] - 200])
    ok("trascinata oltre il bordo alto-sinistro resta dentro la pagina", state()["inside"] and state()["left"] >= -1 and state()["top"] >= -1, state())
    pg.evaluate("()=>{BB.Media.selected&&BB.Media._setRot(BB.Media.selected,40); BB.Media._clampIn(BB.Media.selected);}")
    pg.keyboard.press("ArrowLeft")
    ok("ruotata e spostata ai bordi: bounding box dentro la pagina", state()["inside"], state())
    pg.evaluate("()=>{BB.Media.selected&&BB.Media._setRot(BB.Media.selected,0); BB.Media._clampIn(BB.Media.selected); BB.Media._updateHandles();}")

    # ---- tra le pagine
    pg.evaluate("()=>{BB.Pages.addPage(); BB.Zoom.set(50);}")
    time.sleep(0.6)
    pg.evaluate("()=>document.querySelectorAll('.bb-page')[0].scrollIntoView({block:'start'})")
    time.sleep(0.3)
    pg.evaluate("()=>{const i=document.querySelector('.bb-page-content img'); BB.Media.select(i);}")
    time.sleep(0.2)
    c = center()
    rects = pg.evaluate("()=>[...document.querySelectorAll('.bb-page')].map(p=>{const r=p.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]})")
    target = [(rects[1][0] + rects[1][2]) / 2, min(rects[1][1] + 120, 860)]
    drag(c, target, steps=14)
    m = state()
    ok("trascinata sulla pagina 2: ora appartiene alla seconda pagina", m["page"] == 1 and m["direct"] and m["abs"], m)
    ok("e sta dentro la pagina", m["inside"], m)
    ok("la prima pagina non ha piu' l'immagine", pg.evaluate("()=>BB.State.pages[0].content.querySelectorAll('img').length") == 0)
    # il reflow non la sposta
    pg.evaluate("()=>BB.Pages.reflow()")
    ok("dopo il reflow resta sulla pagina 2", state()["page"] == 1)

    # ---- Canc elimina l'oggetto selezionato
    pg.evaluate("()=>BB.Media.select(document.querySelector('.bb-page-content img'))")
    pg.keyboard.press("Delete")
    time.sleep(0.2)
    ok("Canc elimina l'immagine selezionata", pg.evaluate("()=>document.querySelectorAll('.bb-page-content img').length") == 0)
    pg.keyboard.press("Control+z")
    time.sleep(0.5)
    ok("annulla la ripristina", pg.evaluate("()=>document.querySelectorAll('.bb-page-content img').length") == 1)

    # ---- immagine alta piu' della pagina: si riduce, non resta tagliata
    fresh()
    pg.click(pc)
    pg.set_input_files("#bb-file-img", TALL)
    time.sleep(1.8)
    h = pg.evaluate("()=>{const i=document.querySelector('.bb-page-content img'); const c=i.closest('.bb-page'); return [i.offsetHeight, parseFloat(c.style.getPropertyValue('--content-h')), i.offsetWidth, i.naturalWidth/i.naturalHeight]}")
    ok("immagine molto alta: entra nell'altezza utile della pagina", h[0] <= h[1] and h[0] > 200, h)
    ok("proporzioni conservate", abs(h[2] / h[0] - h[3]) < 0.02, h)
    ok("al piu' una pagina in piu' per l'immagine alta (il paragrafo dopo)", pg.evaluate("()=>BB.State.pages.length") <= 2)

    # ---- tabella con foto (documenti gia' esistenti): nessuna barra della tabella sull'immagine
    fresh()
    pg.evaluate("""async()=>{const c=document.createElement('canvas'); c.width=300; c.height=200; const x=c.getContext('2d'); x.fillStyle='#39c'; x.fillRect(0,0,300,200);
      const u=c.toDataURL('image/png'); BB.Pages.deserialize({pages:['<table data-bb-src="photos"><tbody><tr><td><img src="'+u+'" style="width:200px"></td><td>b</td></tr></tbody></table><p>testo</p>']}); BB.Pages.reflow();}""")
    time.sleep(0.8)
    pg.mouse.click(*center())
    time.sleep(0.3)
    ok("immagine in tabella di foto: barra tabella NON visibile", not pg.evaluate("()=>document.getElementById('bb-table-toolbar').classList.contains('open')"))
    ok("immagine in tabella: barra immagine visibile", pg.evaluate("()=>document.getElementById('bb-img-toolbar').classList.contains('open')"))
    pg.click(pc + " td:nth-child(2)")
    time.sleep(0.3)
    ok("clic su una cella di una tabella di foto: nessuna barra tabella", not pg.evaluate("()=>document.getElementById('bb-table-toolbar').classList.contains('open')"))
    # una tabella normale con immagine: clic sull'immagine = solo barra immagine; clic nella cella = barra tabella
    pg.evaluate("""async()=>{const c=document.createElement('canvas'); c.width=300; c.height=200; const x=c.getContext('2d'); x.fillStyle='#c93'; x.fillRect(0,0,300,200);
      const u=c.toDataURL('image/png'); BB.Pages.deserialize({pages:['<table><tbody><tr><td><img src="'+u+'" style="width:160px"></td><td>b</td></tr></tbody></table><p>testo</p>']}); BB.Pages.reflow();}""")
    time.sleep(0.8)
    pg.mouse.click(*center())
    time.sleep(0.3)
    ok("tabella normale: clic sull'immagine mostra solo la barra immagine", pg.evaluate("()=>document.getElementById('bb-img-toolbar').classList.contains('open')") and not pg.evaluate("()=>document.getElementById('bb-table-toolbar').classList.contains('open')"))
    pg.click(pc + " td:nth-child(2)")
    time.sleep(0.3)
    ok("tabella normale: clic nella cella mostra la barra tabella e nasconde quella immagine", pg.evaluate("()=>document.getElementById('bb-table-toolbar').classList.contains('open')") and not pg.evaluate("()=>document.getElementById('bb-img-toolbar').classList.contains('open')"))

    # ---- margini: niente valori che fanno uscire il contenuto
    fresh()
    pg.click('[data-tab="layout"]')
    pg.fill("#bb-m-left", "200")
    time.sleep(0.2)
    ok("margine 200 mm limitato a 60", pg.evaluate("()=>BB.State.margins.left")  <= 60 and pg.input_value("#bb-m-left") == str(pg.evaluate("()=>BB.State.margins.left")))
    pg.fill("#bb-m-left", "60")
    pg.fill("#bb-m-right", "60")
    pg.fill("#bb-m-top", "-5")
    time.sleep(0.2)
    ok("margine negativo → 0", pg.evaluate("()=>BB.State.margins.top") == 0)
    pg.select_option("#bb-pagesize", "A5")
    time.sleep(0.5)
    m = pg.evaluate("()=>BB.State.margins")
    ok("A5 con margini grandi: resta spazio per il testo (≥ 40 mm)", 148 - m["left"] - m["right"] >= 39.9, m)
    cw = pg.evaluate("()=>{const c=document.querySelector('.bb-page-content'); const cs=getComputedStyle(c); return c.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)}")
    ok("larghezza utile del testo almeno 40 mm", cw >= 40 * 96 / 25.4 - 2, cw)
    pg.select_option("#bb-orient", "landscape")
    pg.fill("#bb-m-top", "60")
    pg.fill("#bb-m-bottom", "60")
    time.sleep(0.4)
    m = pg.evaluate("()=>BB.State.margins")
    ok("orizzontale A5 (210 mm di altezza... 148): sopra+sotto lasciano 40 mm", 148 - m["top"] - m["bottom"] >= 39.9, m)
    pg.click(pc)
    pg.keyboard.type("Testo lungo per verificare che resti dentro il foglio con i margini limitati " * 8)
    time.sleep(1)
    ok("il testo non esce dal foglio", pg.evaluate("()=>BB.State.pages.every(p=>p.content.scrollWidth<=p.content.clientWidth+1)"))

    ok("nessun errore JS", not errs, errs[:3])
    b.close()
os.remove(IMG)
os.remove(TALL)
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
