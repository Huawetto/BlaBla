"""Componente Bottone: inserimento, forme, colori, bordo, testo che resta dentro, logica «vai a pagina N» (solo se esiste),
spostamento/rotazione/ridimensionamento come le immagini, salvataggio nel documento."""
import os, time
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
    pg = b.new_context(viewport={"width": 1500, "height": 1000}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append((str(e) + " | " + str(getattr(e, "stack", "")))[:500]))
    pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "404" not in m.text and "font" not in m.text.lower() else None)

    def fresh():
        pg.goto(URL)
        pg.wait_for_selector(pc)
        pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
        pg.reload()
        pg.wait_for_selector(pc)
        time.sleep(1)

    def btn():
        return pg.evaluate("""()=>{const o=document.querySelector('.bb-page-content .bb-cbtn'); if(!o) return null; const d=o.dataset;
          return {shape:d.bbShape, fill:d.bbFill, bc:d.bbBc, bw:d.bbBw, goto:d.bbGoto||'', text:o.querySelector('.bb-cbtn-tx').textContent, w:o.offsetWidth, h:o.offsetHeight,
            left:parseFloat(o.style.left), top:parseFloat(o.style.top), abs:o.style.position==='absolute', direct:o.parentNode.classList.contains('bb-page-content'),
            page:BB.State.pages.findIndex(p=>p.content.contains(o)), clip:o.querySelector('.bb-cbtn-shape').style.clipPath.slice(0,22),
            shapeBg:o.querySelector('.bb-cbtn-shape').style.background, inBg:o.querySelector('.bb-cbtn-in').style.background, fs:parseFloat(o.querySelector('.bb-cbtn-tx').style.fontSize),
            ce:o.getAttribute('contenteditable')}}""")

    def fits():
        """Il testo sta dentro il riquadro utile della forma (e quindi dentro il bottone)."""
        return pg.evaluate("""()=>{const o=document.querySelector('.bb-page-content .bb-cbtn'); const t=o.querySelector('.bb-cbtn-t').getBoundingClientRect(), x=o.querySelector('.bb-cbtn-tx').getBoundingClientRect(), r=o.getBoundingClientRect(), sc=o.querySelector('.bb-cbtn-t');
          const e=1.5; return {inT:x.left>=t.left-e&&x.right<=t.right+e&&x.top>=t.top-e&&x.bottom<=t.bottom+e, inBtn:x.left>=r.left-e&&x.right<=r.right+e&&x.top>=r.top-e&&x.bottom<=r.bottom+e, sw:sc.scrollWidth<=sc.clientWidth+1, fs:parseFloat(o.querySelector('.bb-cbtn-tx').style.fontSize)}}""")

    def setv(sel, v):
        pg.evaluate("([s,v])=>{const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));}", [sel, v])
        time.sleep(0.15)

    def drag(a, c, steps=10):
        pg.mouse.move(a[0], a[1])
        pg.mouse.down()
        pg.mouse.move(c[0], c[1], steps=steps)
        pg.mouse.up()
        time.sleep(0.25)

    fresh()
    pg.evaluate("()=>BB.Zoom.set(70)")
    pg.click('[data-tab="insert"]')
    ok("il bottone 'Bottone' e' nella scheda Inserisci", pg.evaluate("()=>!!document.getElementById('bb-ins-button')"))
    pg.click("#bb-ins-button")
    time.sleep(0.6)
    d = btn()
    ok("inserito: oggetto libero sulla pagina, non modificabile come testo", d and d["abs"] and d["direct"] and d["ce"] == "false", d)
    ok("pannello Bottone visibile nella barra laterale", pg.evaluate("()=>{const c=document.getElementById('bb-btn-card'); return !!c&&!c.hidden&&c.getBoundingClientRect().height>100}"))
    ok("barra dell'oggetto con Proprieta' e Duplica", pg.evaluate("()=>{const t=[...document.querySelectorAll('#bb-img-toolbar button')].map(b=>b.textContent); return t.some(x=>/Propriet/.test(x))&&t.some(x=>/Duplica/.test(x))&&!t.some(x=>/Ritaglia|Disposizione|Didascalia/.test(x))}"))
    ok("barra tabella non visibile", not pg.evaluate("()=>document.getElementById('bb-table-toolbar').classList.contains('open')"))

    # ---- personalizzazione
    pg.click('#bb-bt-shapes button[data-shape="trapezoid"]')
    time.sleep(0.2)
    d = btn()
    ok("forma: trapezio", d["shape"] == "trapezoid" and d["clip"].startswith("path("), d)
    setv("#bb-bt-fill", "#ff8800")
    setv("#bb-bt-bc", "#112233")
    setv("#bb-bt-bw", "9")
    d = btn()
    ok("sfondo, colore e spessore del bordo", d["fill"] == "#ff8800" and d["bc"] == "#112233" and d["bw"] == "9" and "17, 34, 51" in d["shapeBg"] and "255, 136, 0" in d["inBg"], d)
    inset = pg.evaluate("()=>{const o=document.querySelector('.bb-cbtn-in'); return [o.style.left,o.style.width]}")
    ok("il bordo e' spesso 9 px (riquadro interno rientrato)", inset[0] == "9px" and inset[1] == "202px", inset)
    setv("#bb-bt-tc", "#00ff00")
    setv("#bb-bt-tsc", "#ff0000")
    setv("#bb-bt-tsw", "2")
    tstyle = pg.evaluate("()=>{const t=document.querySelector('.bb-cbtn-tx'); return [t.style.color, t.style.webkitTextStroke||t.style.getPropertyValue('-webkit-text-stroke'), t.style.paintOrder]}")
    ok("colore e contorno del testo", "0, 255, 0" in tstyle[0] and "255, 0, 0" in tstyle[1] and tstyle[2].startswith("stroke"), tstyle)

    # ---- il testo sta sempre dentro i bordi (anche con forme strette e testi lunghi)
    long_text = "Questo e' un testo molto lungo che deve restare dentro il bottone e ridursi"
    setv("#bb-bt-text", long_text)
    f = fits()
    ok("testo lungo: resta dentro il riquadro e il bottone", f["inT"] and f["inBtn"] and f["sw"], f)
    big = f["fs"]
    setv("#bb-bt-text", "Ok")
    ok("testo corto: usa una dimensione piu' grande", fits()["fs"] > big, (big, fits()["fs"]))
    setv("#bb-bt-text", long_text)
    # ridimensionamento: il testo si adatta (responsive)
    pg.evaluate("()=>{const o=document.querySelector('.bb-cbtn'); BB.Media.select(o); BB.Media._setSize(o,90,44); }")
    time.sleep(0.2)
    f2 = fits()
    ok("bottone piccolo (90x44): il testo si rimpicciolisce e non esce", f2["inT"] and f2["inBtn"] and f2["fs"] <= big, f2)
    pg.evaluate("()=>{const o=document.querySelector('.bb-cbtn'); BB.Media._setSize(o,420,160); }")
    time.sleep(0.2)
    f3 = fits()
    ok("bottone grande: il testo si ingrandisce di nuovo", f3["inT"] and f3["fs"] > f2["fs"], (f2, f3))
    # parola lunghissima
    setv("#bb-bt-text", "Supercalifragilistichespiralidoso " * 2)
    pg.evaluate("()=>{const o=document.querySelector('.bb-cbtn'); BB.Media._setSize(o,160,60); }")
    time.sleep(0.2)
    f4 = fits()
    ok("parola molto lunga: nessuna uscita dai bordi", f4["inT"] and f4["inBtn"] and f4["sw"], f4)
    # tutte le forme, con testo di prova
    setv("#bb-bt-text", "Vai alla pagina successiva")
    pg.evaluate("()=>{const o=document.querySelector('.bb-cbtn'); BB.Media._setSize(o,240,90); }")
    bad = []
    for sid in [s[0] for s in pg.evaluate("()=>BB.Buttons.SHAPES")]:
        pg.click('#bb-bt-shapes button[data-shape="%s"]' % sid)
        time.sleep(0.12)
        fz = fits()
        d = btn()
        if not (fz["inT"] and fz["inBtn"] and fz["sw"] and d["shape"] == sid and d["clip"].startswith("path(")):
            bad.append((sid, fz, d["shape"]))
    ok("tutte le 15 forme: tracciato valido e testo dentro", not bad, bad[:3])
    pg.click('#bb-bt-shapes button[data-shape="circle"]')
    time.sleep(0.2)
    d = btn()
    ok("cerchio: il bottone diventa quadrato", d["w"] == d["h"], d)
    pg.click('#bb-bt-shapes button[data-shape="round"]')
    pg.evaluate("()=>{BB.Media._setSize(document.querySelector('.bb-cbtn'),240,80)}")

    # ---- logica: pagina di destinazione solo se esiste
    pg.select_option("#bb-bt-act", "goto")
    time.sleep(0.2)
    ok("campo pagina visibile con «Vai alla pagina»", pg.is_visible("#bb-bt-goto"))
    setv("#bb-bt-goto", "5")
    ok("pagina 5 con una sola pagina: rifiutata", btn()["goto"] == "" and "non esiste" in pg.inner_text("#bb-bt-msg"), (btn()["goto"], pg.inner_text("#bb-bt-msg")))
    ok("il campo e' segnato come errore", pg.evaluate("()=>document.getElementById('bb-bt-goto').classList.contains('bad')"))
    pg.evaluate("()=>{BB.Pages.addPage(); BB.Pages.addPage();}")
    time.sleep(0.5)
    pg.evaluate("()=>{BB.Media.select(document.querySelector('.bb-cbtn')); BB.Buttons.openPanel(document.querySelector('.bb-cbtn'));}")
    ok("il pannello conosce il numero di pagine (3)", "di 3" in pg.inner_text("#bb-bt-of"), pg.inner_text("#bb-bt-of"))
    pg.select_option("#bb-bt-act", "goto")
    time.sleep(0.2)
    setv("#bb-bt-goto", "3")
    ok("pagina 3 (esiste): accettata", btn()["goto"] == "3", btn())
    setv("#bb-bt-goto", "2")
    ok("modificabile: ora pagina 2", btn()["goto"] == "2")
    setv("#bb-bt-goto", "0")
    ok("pagina 0: rifiutata, resta la 2", btn()["goto"] == "2")
    setv("#bb-bt-goto", "2.5")
    ok("pagina 2.5: rifiutata, resta la 2", btn()["goto"] == "2")
    setv("#bb-bt-goto", "-1")
    ok("pagina -1: rifiutata", btn()["goto"] == "2")
    setv("#bb-bt-goto", "3")
    ok("di nuovo la 3", btn()["goto"] == "3")
    ok("il bottone con destinazione valida e' contrassegnato", pg.evaluate("()=>document.querySelector('.bb-cbtn').classList.contains('bb-cbtn-go')"))
    # Ctrl+clic nell'editor
    pg.evaluate("()=>BB.Pages.focusPage(0)")
    time.sleep(0.6)
    pg.evaluate("()=>document.querySelector('.bb-cbtn').scrollIntoView({block:'center'})")
    time.sleep(0.3)
    r = pg.eval_on_selector(".bb-cbtn", "e=>{const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}")
    pg.keyboard.down("Control")
    pg.mouse.click(*r)
    pg.keyboard.up("Control")
    time.sleep(1)
    ok("Ctrl+clic: va alla pagina 3", pg.evaluate("()=>BB.State.active") == 2, pg.evaluate("()=>BB.State.active"))
    # la pagina 3 viene eliminata: la destinazione non esiste piu'
    pg.evaluate("()=>{BB.Pages.focusPage(0); BB.Media.select(document.querySelector('.bb-cbtn'));}")
    pg.evaluate("()=>{BB.State.pages.pop().el.remove(); BB.Pages.renumber();}")
    time.sleep(0.3)
    ok("pagina di destinazione eliminata: il bottone non e' piu' attivo", not pg.evaluate("()=>document.querySelector('.bb-cbtn').classList.contains('bb-cbtn-go')"))
    pg.evaluate("()=>BB.Pages.addPage()")
    time.sleep(0.3)
    pg.select_option("#bb-bt-act", "none")
    time.sleep(0.2)
    ok("«Nessuna azione» toglie la destinazione", btn()["goto"] == "")

    # ---- movimento come le immagini
    pg.evaluate("()=>{BB.Zoom.set(70); BB.Pages.focusPage(0);}")
    time.sleep(0.8)
    pg.evaluate("()=>{const o=document.querySelector('.bb-cbtn'); BB.Media.select(o);}")
    r = pg.eval_on_selector(".bb-cbtn", "e=>{const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}")
    s0 = btn()
    drag(r, [r[0] - 60, r[1] + 40])
    s1 = btn()
    ok("trascinato con il mouse", s1["left"] != s0["left"] and s1["abs"] and s1["direct"], (s0["left"], s1["left"]))
    pg.keyboard.press("ArrowRight")
    pg.keyboard.press("Shift+ArrowUp")
    s2 = btn()
    ok("frecce: 1 px a destra, 10 px in alto", abs(s2["left"] - s1["left"] - 1) < 0.6 and abs(s1["top"] - s2["top"] - 10) < 0.6, (s1, s2))
    pg.evaluate("()=>[...document.querySelectorAll('#bb-img-toolbar button')].find(b=>b.textContent==='↷').click()")
    time.sleep(0.2)
    ok("ruotato di 90°", "rotate(90deg)" in pg.evaluate("()=>document.querySelector('.bb-cbtn').style.transform"))
    pg.evaluate("()=>BB.Media.rotateBy(-90)")
    # tra le pagine
    pg.evaluate("()=>{BB.Zoom.set(45); BB.Pages.focusPage(0);}")
    time.sleep(0.8)
    pg.evaluate("()=>{BB.Media.select(document.querySelector('.bb-cbtn'));}")
    r = pg.eval_on_selector(".bb-cbtn", "e=>{const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}")
    rects = pg.evaluate("()=>[...document.querySelectorAll('.bb-page')].map(p=>{const r=p.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]})")
    drag(r, [(rects[1][0] + rects[1][2]) / 2, rects[1][1] + 150], steps=16)
    ok("portato sulla pagina 2", btn()["page"] == 1 and btn()["direct"], btn())
    ok("la pagina 1 non lo contiene piu'", pg.evaluate("()=>BB.State.pages[0].content.querySelectorAll('.bb-cbtn').length") == 0)

    # ---- duplica, elimina, annulla
    pg.evaluate("()=>BB.Media.select(document.querySelector('.bb-cbtn'))")
    pg.click("#bb-bt-dup")
    time.sleep(0.3)
    ok("duplicato", pg.evaluate("()=>document.querySelectorAll('.bb-page-content .bb-cbtn').length") == 2)
    pg.click("#bb-bt-del")
    time.sleep(0.3)
    ok("eliminato", pg.evaluate("()=>document.querySelectorAll('.bb-page-content .bb-cbtn').length") == 1)
    pg.keyboard.press("Control+z")
    time.sleep(0.5)
    ok("annulla riporta il bottone eliminato", pg.evaluate("()=>document.querySelectorAll('.bb-page-content .bb-cbtn').length") == 2)
    pg.evaluate("()=>{BB.Media.select(document.querySelectorAll('.bb-page-content .bb-cbtn')[1]); BB.Media.remove();}")

    # ---- salvataggio: serializzazione e riapertura
    snap = pg.evaluate("()=>BB.Pages.serialize()")
    ok("nel .blab e' semplice HTML (classi e data-bb-*)", any("bb-cbtn" in h and "data-bb-shape" in h for h in snap["pages"]))
    before = btn()
    pg.evaluate("(d)=>{BB.Pages.deserialize(d); BB.Pages.reflow();}", snap)
    time.sleep(0.6)
    after = btn()
    ok("dopo la riapertura il bottone e' identico", after and all(after[k] == before[k] for k in ("shape", "fill", "bc", "bw", "text", "w", "h", "left", "top", "clip", "page")), (before, after))
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1.5)
    ok("dopo il ricaricamento (salvataggio automatico) il bottone c'e'", btn() is not None and btn()["clip"].startswith("path("), btn())

    # ---- HTML ostile: valori di colore/font non validi non finiscono negli stili
    pg.evaluate("""()=>{const c=BB.State.pages[0].content; c.insertAdjacentHTML('beforeend','<div class="bb-cbtn" data-bb-btn="1" data-bb-fill="red;background:url(x)" data-bb-font="a\\'};x" style="position:absolute;left:10px;top:10px;width:100px;height:40px"></div>'); const o=c.lastElementChild; BB.Buttons.render(o);}""")
    bad_style = pg.evaluate("()=>{const o=BB.State.pages[0].content.lastElementChild; return o.outerHTML.includes('url(')||o.outerHTML.includes('};x')}")
    ok("valori non validi nei data-* non entrano negli stili", not bad_style)

    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
