"""Sfondo pagina: colore o sfumatura (fino a 3 colori, rotazione, intensità 0-100 per colore), per una pagina o per tutte;
persistenza, annulla, pagine nuove, «Seleziona tutto»+Canc, valori ostili; e selezione di una foto vicino al testo."""
import time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs="

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_context(viewport={"width": 1500, "height": 950}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)

    def fresh(n=3):
        pg.evaluate("(n)=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'portrait'},pages:Array.from({length:n},(_,i)=>'<p>Pagina '+(i+1)+'</p>')}); BB.Pages.markPageStarts();}", n)
        time.sleep(0.4)

    bgs = lambda: pg.evaluate("()=>BB.State.pages.map(p=>p.el.style.background)")
    has = lambda: pg.evaluate("()=>BB.State.pages.map(p=>p.el.hasAttribute('data-bb-bg'))")

    def modal(mode, cols=None, alphas=None, rot=None, n=None, scope="all"):
        pg.evaluate("()=>{BB.State.active=1}")
        pg.click('[data-tab="layout"]')
        time.sleep(0.2)
        pg.click("#bb-pagebg-btn")
        time.sleep(0.3)
        pg.select_option("#bb-pbg-mode", mode)
        if n:
            pg.select_option("#bb-pbg-n", str(n))
        for i, c in enumerate(cols or []):
            pg.evaluate("([i,c])=>{const e=document.querySelectorAll('.bb-pbg-col')[i]; e.value=c; e.dispatchEvent(new Event('input',{bubbles:true}));}", [i, c])
        for i, a in enumerate(alphas or []):
            pg.evaluate("([i,a])=>{const e=document.querySelectorAll('.bb-pbg-an')[i]; e.value=a; e.dispatchEvent(new Event('input',{bubbles:true}));}", [i, a])
        if rot is not None:
            pg.evaluate("(r)=>{const e=document.getElementById('bb-pbg-rn'); e.value=r; e.dispatchEvent(new Event('input',{bubbles:true}));}", rot)
        pg.click('input[name="bb-pbg-scope"][value="%s"]' % scope)
        prev = pg.evaluate("()=>document.getElementById('bb-pbg-prev').style.background")
        pg.click("#bb-modal-ok")
        time.sleep(0.4)
        return prev

    fresh()
    ok("nessuno sfondo all'inizio", not any(has()))
    ok("pulsante «Sfondo pagina» nella scheda Layout", pg.evaluate("()=>!!document.getElementById('bb-pagebg-btn')"))

    # colore pieno a tutte le pagine
    prev = modal("solid", ["#336699"], [100])
    v = bgs()
    ok("colore pieno su tutte le pagine", all("#336699 100%" in x for x in v), str(v[:1]))
    ok("attributo data-bb-bg su tutte", all(has()))
    ok("l'anteprima mostra lo stesso sfondo", "#336699 " in prev, prev)

    # intensità bassa = più trasparente
    modal("solid", ["#336699"], [30])
    ok("intensità 30 = trasparenza 0.3", all("#336699 30%" in x for x in bgs()), str(bgs()[:1]))
    modal("solid", ["#336699"], [0])
    ok("intensità 0 = del tutto trasparente", all("#336699 0%" in x for x in bgs()), str(bgs()[:1]))
    ok("il colore del foglio resta sotto (var(--page))", pg.evaluate("()=>BB.PageBg.css(BB.State.pages[0].bg).includes('var(--page)')"))

    # sfumatura 3 colori con rotazione e intensità diverse
    modal("grad", ["#ff0000", "#00ff00", "#0000ff"], [100, 50, 20], rot=45, n=3)
    v = bgs()[0]
    ok("sfumatura a 3 colori con rotazione 45°", "linear-gradient(45deg" in v and v.count("color-mix(") == 3, v)
    ok("intensità per colore (100, 50, 20)", "#ff0000 100%" in v and "#00ff00 50%" in v and "#0000ff 20%" in v, v)
    ok("posizioni 0%, 50%, 100%", "0%" in v and "50%" in v and "100%" in v, v)
    # sfumatura a 2 colori
    modal("grad", ["#ffffff", "#000000"], [100, 100], rot=270, n=2)
    v = bgs()[0]
    ok("sfumatura a 2 colori", "linear-gradient(270deg" in v and v.count("color-mix(") == 2, v)

    # una sola pagina
    fresh()
    modal("solid", ["#aa5500"], [100], scope="page")
    ok("solo la pagina attiva (la 2)", has() == [False, True, False], str(has()))
    # nuova pagina eredita
    pg.evaluate("()=>BB.Pages.addPage('<p>Nuova</p>',2)")
    time.sleep(0.3)
    ok("una pagina nuova eredita lo sfondo della precedente", has() == [False, True, True, False], str(has()))
    # tolto
    modal("none", scope="all")
    ok("«Nessuno» toglie lo sfondo da tutte", not any(has()) and all(x == "" for x in bgs()), str(bgs()))

    # salvataggio e ripristino
    fresh()
    modal("grad", ["#112233", "#445566"], [80, 60], rot=90, n=2, scope="page")
    data = pg.evaluate("()=>JSON.parse(JSON.stringify(BB.Pages.serialize()))")
    ok("salvato in meta.ext.pagebg (un valore per pagina)", isinstance(data["meta"]["ext"].get("pagebg"), list) and data["meta"]["ext"]["pagebg"][1] and data["meta"]["ext"]["pagebg"][0] is None, str(data["meta"]["ext"].get("pagebg")))
    fresh()
    ok("dopo un altro documento niente sfondo", not any(has()))
    pg.evaluate("(d)=>BB.Pages.deserialize(d)", data)
    time.sleep(0.3)
    ok("riaprendo il file lo sfondo torna alla pagina giusta", has() == [False, True, False], str(has()))
    ok("lo stesso aspetto", "linear-gradient(90deg" in bgs()[1], bgs()[1])

    # annulla / ripeti
    fresh()
    pg.evaluate("()=>BB.History.snapshot()")
    modal("solid", ["#00aa00"], [100])
    ok("applicato", all(has()))
    pg.keyboard.press("Escape")
    pg.evaluate("()=>BB.History.undo()")
    time.sleep(0.4)
    ok("Annulla toglie lo sfondo", not any(has()), str(has()))
    pg.evaluate("()=>BB.History.redo()")
    time.sleep(0.4)
    ok("Ripeti lo rimette", all(has()), str(has()))

    # Seleziona tutto + Canc non toglie lo sfondo
    pg.evaluate("()=>BB.State.pages[0].content.focus()")
    pg.keyboard.press("Control+a")
    pg.keyboard.press("Delete")
    time.sleep(0.5)
    ok("sfondo intatto dopo Seleziona tutto + Canc", all(has()) and "#00aa00 " in bgs()[0], str(bgs()))
    pg.keyboard.type("ciao")
    ok("e anche digitando", all(has()))

    # miniatura e presentazione
    time.sleep(0.5)
    th = pg.evaluate("()=>document.querySelector('#bb-thumbs .bb-thumb').style.background")
    ok("la miniatura ha lo sfondo", "#00aa00 " in th, th)
    pg.evaluate("()=>BB.Present.start('first')")
    time.sleep(0.8)
    pb = pg.evaluate("()=>{const e=document.querySelector('#bb-present .bb-page'); return e?e.style.background:''}")
    ok("la presentazione mostra lo sfondo", "#00aa00 " in pb, pb)
    pg.keyboard.press("Escape")
    time.sleep(0.4)

    # riordino: lo sfondo segue la pagina
    fresh()
    modal("solid", ["#ff00ff"], [100], scope="page")
    pg.evaluate("()=>{BB.State.pages.forEach(p=>{}); }")
    # valori ostili in un file di altri
    hostile = {"meta": {"pageSize": "A4", "orient": "portrait", "ext": {"pagebg": [
        {"m": "grad", "s": [{"c": "url(javascript:alert(1))", "a": 100}, {"c": "#ff0000", "a": "x"}], "r": "abc"},
        {"m": "solid", "s": [{"c": "#12345", "a": 100}]}, "evil", 5, {"m": "grad", "s": [{"c": "#00ff00", "a": 999}, {"c": "#0000ff", "a": -5}, {"c": "#ffffff", "a": 50}, {"c": "#000000", "a": 50}], "r": 725}]}},
        "pages": ["<p>a</p>", "<p>b</p>", "<p>c</p>", "<p>d</p>", "<p>e</p>"]}
    pg.evaluate("(d)=>BB.Pages.deserialize(d)", hostile)
    time.sleep(0.3)
    v = bgs()
    ok("valori ostili ignorati (nessun url/javascript)", not any("url(" in x or "javascript" in x for x in v), str(v))
    ok("colore non valido = nessuno sfondo", has()[1] is False and has()[2] is False and has()[3] is False, str(has()))
    ok("intensità fuori scala portata a 0-100 e massimo 3 colori", has()[4] and v[4].count("color-mix(") <= 3 and "#00ff00 100%" in v[4] and "#0000ff 0%" in v[4], v[4])
    ok("rotazione fuori scala riportata a 0-359", "linear-gradient(5deg" in v[4], v[4])

    # selezione della foto vicino al testo
    pg.evaluate("""(g)=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'portrait'},pages:[
      '<p style="position:absolute;left:60px;top:120px;width:620px;margin:0;font-size:14pt;white-space:nowrap">Testo breve</p>'+
      '<img src="'+g+'" alt="foto" style="position:absolute;left:300px;top:100px;width:200px;height:120px;margin:0;float:none">'+
      '<p style="margin:300px 0 0 0">Sotto</p>']});}""", GIF)
    time.sleep(0.5)
    r = pg.evaluate("""()=>{const page=BB.State.pages[0].el, pr=page.getBoundingClientRect(), s=pr.width/page.offsetWidth;
      const img=page.querySelector('img').getBoundingClientRect(), t=page.querySelector('p').getBoundingClientRect();
      const rg=document.createRange(); rg.selectNodeContents(page.querySelector('p').firstChild); const g=rg.getBoundingClientRect();
      return {img:[img.left,img.top,img.right,img.bottom], t:[t.left,t.top,t.right,t.bottom], g:[g.left,g.top,g.right,g.bottom]}}""")
    # il riquadro del testo (620px) copre la foto, ma le lettere no
    ok("il riquadro del testo copre la foto (situazione di prova)", r["t"][2] > r["img"][2] and r["t"][0] < r["img"][0])
    pg.evaluate("()=>BB.Media.deselect()")
    x = (r["img"][0] + r["img"][2]) / 2
    y = (r["img"][1] + r["img"][3]) / 2
    pg.mouse.click(x, y)
    time.sleep(0.3)
    ok("clic sulla foto sotto il riquadro del testo = seleziona la foto", pg.evaluate("()=>!!BB.Media.selected && BB.Media.selected.tagName==='IMG'"))
    pg.evaluate("()=>BB.Media.deselect()")
    pg.mouse.click((r["g"][0] + r["g"][2]) / 2, (r["g"][1] + r["g"][3]) / 2)
    time.sleep(0.3)
    ok("clic sulle lettere = resta il testo (nessuna foto selezionata)", pg.evaluate("()=>!BB.Media.selected"))
    # foto piccola davanti a una più grande: vince la piccola
    pg.evaluate("""(g)=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'portrait'},pages:[
      '<img src="'+g+'" alt="grande" style="position:absolute;left:100px;top:100px;width:400px;height:300px;margin:0;float:none">'+
      '<img src="'+g+'" alt="piccola" style="position:absolute;left:200px;top:150px;width:60px;height:60px;margin:0;float:none">'+
      '<p style="position:absolute;left:100px;top:100px;width:500px;height:400px;margin:0">&nbsp;</p><p>x</p>']});}""", GIF)
    time.sleep(0.5)
    r = pg.evaluate("()=>{const i=[...document.querySelectorAll('#bb-pages-scaler .bb-page img')].find(i=>i.alt==='piccola').getBoundingClientRect(); return [(i.left+i.right)/2,(i.top+i.bottom)/2]}")
    pg.mouse.click(r[0], r[1])
    time.sleep(0.3)
    ok("tra due foto sovrapposte vince la più piccola", pg.evaluate("()=>BB.Media.selected&&BB.Media.selected.alt==='piccola'"))

    ok("nessun errore JS", not errs, str(errs[:2]))
    b.close()

print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
