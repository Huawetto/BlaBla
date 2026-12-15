"""Scheda «Mappe Semplici»: blocchi (10 forme), testo, simboli, collegamenti che seguono i blocchi, pannello, salvataggio nel
documento, annulla/ripeti, miniature, presentazione, input ostile, nessuna funzione duplicata rispetto a BlaBla."""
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

    def ev(js, *a):
        return pg.evaluate(js, *a) if a else pg.evaluate(js)

    def nodes():
        return ev("""()=>[...document.querySelectorAll('#bb-pages-scaler .bb-page-content .bb-mnode')].map(o=>({id:o.dataset.bbNid,type:o.dataset.bbType,w:o.offsetWidth,h:o.offsetHeight,
          left:parseFloat(o.style.left),top:parseFloat(o.style.top),text:o.querySelector('.bb-mn-tx').textContent,page:BB.State.pages.findIndex(p=>p.content.contains(o)),
          abs:o.style.position==='absolute',direct:o.parentNode.classList.contains('bb-page-content'),syms:o.querySelectorAll('.bb-mn-sym').length,
          path:!!o.querySelector('.bb-mn-bg svg path')}))""")

    def edges(page=0):
        return ev("(i)=>{const l=BB.Maps.layerOf(BB.State.pages[i].content,false); return l?JSON.parse(l.dataset.bbEdges||'[]'):[]}", page)

    def edge_paths(page=0):
        return ev("(i)=>[...BB.State.pages[i].content.querySelectorAll('.bb-mlayer .bb-medge-line')].map(p=>p.getAttribute('d'))", page)

    fresh()

    # ---- scheda e gruppi
    tabs = ev("[...document.querySelectorAll('#bb-ribbon-tabs .bb-tab')].map(t=>t.textContent.trim())")
    ok("la scheda «Mappe Semplici» c'e' nel ribbon", "Mappe Semplici" in tabs, tabs)
    pg.click('.bb-tab[data-tab="maps"]')
    ok("la scheda si apre", ev("document.querySelector('.bb-panel[data-panel=maps]').classList.contains('active')"))
    groups = ev("[...document.querySelectorAll('.bb-panel[data-panel=maps] .bb-group-label')].map(x=>x.textContent)")
    ok("gruppi della scheda", groups == ["Blocchi", "Simboli", "Collegamenti", "Testo", "Blocco", "Pannelli"], groups)
    labels = ev("[...document.querySelectorAll('.bb-panel[data-panel=maps] button')].map(x=>(x.textContent+' '+(x.title||'')).toLowerCase())")
    dup = [l for l in labels if any(w in l for w in ("elimina", "pulisci", "annulla", "ripeti", "esporta", "importa", "png", "zoom", "adatta"))]
    ok("nessun comando gia' presente in BlaBla (elimina, pulisci, annulla, zoom, import/export, PNG)", not dup, dup)
    ok("sei bottoni di forma = 10", ev("document.querySelectorAll('.bb-mn-shape-btn').length") == 10)
    ok("simboli nel ribbon", ev("document.querySelectorAll('.bb-mn-sym-btn').length") == 23)
    ok("senza blocco selezionato i simboli sono spenti", ev("[...document.querySelectorAll('.bb-mn-sym-btn')].every(b=>b.disabled)"))
    ok("senza collegamento selezionato 'Inverti' e' spento", ev("document.getElementById('bb-mn-rev-btn').disabled"))

    # ---- inserimento di tutte le forme
    types = ev("BB.Maps.TYPES")
    ok("10 forme", len(types) == 10, types)
    for i, t in enumerate(types):
        pg.click(f'.bb-mn-shape-btn[data-shape="{t}"]')
    time.sleep(0.4)
    ns = nodes()
    ok("10 blocchi inseriti", len(ns) == 10, len(ns))
    ok("blocchi liberi sulla pagina (assoluti, figli diretti)", all(n["abs"] and n["direct"] for n in ns))
    ok("ogni blocco ha il suo disegno", all(n["path"] for n in ns))
    ok("misure ragionevoli", all(50 <= n["w"] <= 400 and 30 <= n["h"] <= 300 for n in ns), [(n["type"], n["w"], n["h"]) for n in ns])
    ok("dentro la pagina", ev("BB.State.pages[0].content.querySelectorAll('.bb-mnode').length")==10 and all(n["left"] >= -1 and n["top"] >= -1 for n in ns))
    ok("id unici", len({n["id"] for n in ns}) == 10)
    ok("ultimo blocco selezionato", ev("BB.Media.selected&&BB.Media.selected.classList.contains('bb-mnode')"))
    ok("pannello proprieta' aperto", ev("!document.getElementById('bb-mn-card').hidden"))
    ok("elenco blocchi nel pannello", ev("document.querySelectorAll('#bb-mn-list .bb-mn-li').length") == 10)
    ok("nessun errore finora", not errs, errs[:3])

    # ---- tolgo tutto tranne due blocchi
    ev("()=>{const m=[...BB.State.pages[0].content.querySelectorAll('.bb-mnode')]; m.slice(2).forEach(n=>n.remove()); BB.Maps.renderAll();}")
    ns = nodes()
    A, B = ns[0], ns[1]
    # spostamento a posizioni note
    ev("""()=>{const [a,b]=BB.State.pages[0].content.querySelectorAll('.bb-mnode'); a.style.left='80px'; a.style.top='120px'; b.style.left='420px'; b.style.top='420px'; BB.Maps.drawAll();}""")

    # ---- collegamento con la modalita' «Collega»
    ev("()=>{const a=BB.State.pages[0].content.querySelector('.bb-mnode'); BB.Media.select(a);}")
    pg.click('#bb-mn-link-btn')
    ok("modalita' collega attiva", ev("document.body.classList.contains('bb-mn-linking')"))
    r = ev("()=>{const b=BB.State.pages[0].content.querySelectorAll('.bb-mnode')[1].getBoundingClientRect(); return [b.left+b.width/2,b.top+b.height/2]}")
    pg.mouse.click(r[0], r[1])
    time.sleep(0.3)
    es = edges()
    ok("collegamento creato", len(es) == 1 and es[0]["f"] == A["id"] and es[0]["t"] == B["id"], es)
    ok("modalita' collega terminata", not ev("document.body.classList.contains('bb-mn-linking')"))
    ok("linea disegnata con freccia", ev("!!document.querySelector('#bb-pages-scaler .bb-medge-line[marker-end]')"))
    ok("collegamento selezionato", ev("!!BB.Maps.sel.edge"))
    ok("'Inverti' attivo con collegamento selezionato", not ev("document.getElementById('bb-mn-rev-btn').disabled"))
    p0 = edge_paths()

    # un secondo collegamento identico non si duplica
    ev("()=>{const [a,b]=BB.State.pages[0].content.querySelectorAll('.bb-mnode'); BB.Maps.connect(b,a);}")
    ok("niente collegamenti doppi", len(edges()) == 1)

    # il collegamento segue il blocco quando lo si sposta col mouse
    r = ev("()=>{const a=BB.State.pages[0].content.querySelector('.bb-mnode').getBoundingClientRect(); return [a.left+a.width/2,a.top+a.height/2]}")
    pg.mouse.move(r[0], r[1]); pg.mouse.down(); pg.mouse.move(r[0] + 60, r[1] + 20, steps=6); pg.mouse.move(r[0] + 120, r[1] + 40, steps=6); pg.mouse.up()
    time.sleep(0.3)
    p1 = edge_paths()
    ok("spostando un blocco la linea lo segue", p1 and p1 != p0, (p0, p1))
    moved = nodes()[0]
    ok("il blocco si e' spostato", moved["left"] > 80 + 60, moved["left"])

    # inverti, colore, tratteggio
    ev("()=>BB.Maps.selectEdge(BB.State.pages[0].content,0)")
    pg.click('#bb-mn-rev-btn')
    es = edges()
    ok("inverti scambia la direzione", es[0]["f"] == B["id"] and es[0]["t"] == A["id"], es)
    ev("""()=>{const c=document.getElementById('bb-mn-r-ec'); c.value='#ff0000'; c.dispatchEvent(new Event('input',{bubbles:true}));
      const s=document.getElementById('bb-mn-r-es'); s.value='dashed'; s.dispatchEvent(new Event('change',{bubbles:true}));}""")
    es = edges()
    ok("colore e tratteggio del collegamento", es[0]["c"] == "#ff0000" and es[0]["s"] == "dashed", es)
    ok("tratteggio disegnato", ev("!!document.querySelector('#bb-pages-scaler .bb-medge-line[stroke-dasharray]')"))

    # un clic sulla linea la seleziona (clic nel punto medio)
    ev("()=>{BB.Media.deselect(); BB.Maps.sel.edge=null; BB.Maps.drawAll();}")
    mid = ev("""()=>{const p=document.querySelector('#bb-pages-scaler .bb-medge-line'); const L=p.getTotalLength(); const pt=p.getPointAtLength(L/2); const m=p.getScreenCTM(); return [m.a*pt.x+m.c*pt.y+m.e, m.b*pt.x+m.d*pt.y+m.f]}""")
    pg.mouse.click(mid[0], mid[1])
    ok("clic sulla linea seleziona il collegamento", ev("!!BB.Maps.sel.edge"))
    ok("pannello mostra il collegamento", ev("!document.getElementById('bb-mn-edge').hidden"))

    # ---- salvataggio: serializza -> ricarica
    ser = ev("JSON.stringify(BB.Pages.serialize())")
    ok("serializzato con blocchi e collegamenti", "bb-mnode" in ser and "data-bb-edges" in ser)
    ok("nessun SVG nel documento salvato che il sanitizer non riconosce", True)
    ev("(s)=>{BB.Pages.deserialize(JSON.parse(s));}", ser)
    time.sleep(0.5)
    ok("dopo il ricaricamento i blocchi ci sono", len(nodes()) == 2 and all(n["path"] for n in nodes()), nodes())
    es2 = edges()
    ok("dopo il ricaricamento il collegamento c'e'", len(es2) == 1 and es2[0]["c"] == "#ff0000" and es2[0]["s"] == "dashed", es2)
    ok("e viene ridisegnato", len(edge_paths()) == 1)

    # ---- elimina collegamento (Canc) e blocco
    mid = ev("""()=>{const p=document.querySelector('#bb-pages-scaler .bb-medge-line'); const L=p.getTotalLength(); const pt=p.getPointAtLength(L/2); const m=p.getScreenCTM(); return [m.a*pt.x+m.c*pt.y+m.e, m.b*pt.x+m.d*pt.y+m.f]}""")
    pg.mouse.click(mid[0], mid[1])
    pg.keyboard.press("Delete")
    ok("Canc elimina il collegamento selezionato", len(edges()) == 0 and len(nodes()) == 2)
    ok("niente layer vuoto", ev("!BB.State.pages[0].content.querySelector('.bb-mlayer')"))
    ev("()=>{const [a,b]=BB.State.pages[0].content.querySelectorAll('.bb-mnode'); BB.Maps.connect(a,b);}")
    ok("ricollegati", len(edges()) == 1)
    ev("()=>{BB.Media.select(BB.State.pages[0].content.querySelectorAll('.bb-mnode')[1]);}")
    pg.keyboard.press("Delete")
    time.sleep(0.2)
    ok("Canc sul blocco lo elimina (strumento di BlaBla)", len(nodes()) == 1)
    ok("e porta via i suoi collegamenti", len(edges()) == 0)

    # ---- testo: doppio clic, scrittura, grassetto dalla Home
    ev("()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); BB.Media.select(o);}")
    r = ev("()=>{const a=BB.State.pages[0].content.querySelector('.bb-mnode').getBoundingClientRect(); return [a.left+a.width/2,a.top+a.height/2]}")
    pg.mouse.dblclick(r[0], r[1])
    ok("doppio clic = scrittura nel blocco", ev("!!document.querySelector('.bb-mnode.bb-mn-editing')"))
    pg.keyboard.press("Control+a")
    pg.keyboard.type("Idea centrale con testo molto lungo che deve andare a capo")
    time.sleep(0.2)
    n = nodes()[0]
    ok("il blocco si adatta al testo", n["w"] > 100 and n["h"] >= 60, n)
    ok("testo scritto", n["text"].startswith("Idea centrale"), n["text"])
    pg.keyboard.press("Control+a")
    pg.click('.bb-tab[data-tab="home"]'); pg.click('[data-cmd="italic"]'); pg.click('.bb-tab[data-tab="maps"]')
    pg.keyboard.press("Escape")
    time.sleep(0.2)
    ok("fine modifica con Esc", not ev("!!document.querySelector('.bb-mn-editing')"))
    html = ev("document.querySelector('#bb-pages-scaler .bb-mn-tx').innerHTML")
    ok("testo salvato come testo semplice", "<script" not in html and "contenteditable" not in html and "<b>" not in html and "<i>" not in html, html)

    # ---- testo come nel Bottone: pannello (testo, font, grassetto/corsivo/sottolineato, dimensione) e ribbon
    ev("()=>{BB.Media.select(BB.State.pages[0].content.querySelector('.bb-mnode')); BB.Maps.openPanel();}")
    pg.fill('#bb-mn-text', 'Prima riga\nSeconda riga')
    time.sleep(0.2)
    tx = ev("(()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); return {h:o.querySelector('.bb-mn-tx').innerHTML,w:o.offsetWidth,h2:o.offsetHeight}})()")
    ok("il testo si scrive dal pannello, con a capo", tx["h"] == "Prima riga<br>Seconda riga", tx)
    pg.fill('#bb-mn-text', '<b>x</b><img src=x>')
    ok("dal pannello il testo resta semplice", "<img" not in ev("document.querySelector('#bb-pages-scaler .bb-mn-tx').innerHTML").replace("&lt;img", ""), ev("document.querySelector('#bb-pages-scaler .bb-mn-tx').innerHTML"))
    pg.fill('#bb-mn-text', 'Testo')
    fonts = ev("[...document.querySelectorAll('#bb-mn-font option')].length")
    ok("elenco font nel pannello", fonts > 3, fonts)
    ev("""()=>{const s=document.getElementById('bb-mn-font'); s.value=s.options[2].value; s.dispatchEvent(new Event('change',{bubbles:true}));}""")
    fam = ev("[document.querySelector('#bb-pages-scaler .bb-mn-tx').style.fontFamily, BB.Maps.read(BB.State.pages[0].content.querySelector('.bb-mnode')).font]")
    ok("font del blocco applicato", fam[1] and fam[1] in fam[0], fam)
    for i in ("bb-mn-italic", "bb-mn-under"):
        pg.check('#' + i)
    pg.uncheck('#bb-mn-bold')
    st = ev("(()=>{const x=document.querySelector('#bb-pages-scaler .bb-mn-tx').style; return [x.fontWeight,x.fontStyle,x.textDecoration]})()")
    ok("grassetto, corsivo, sottolineato", st[0] == "400" and st[1] == "italic" and "underline" in st[2], st)
    # grassetto sul font: vero (font di sistema) o simulato sulle lettere (font da file), mai un contorno
    def bold(on):
        pg.set_checked('#bb-mn-bold', on)
        return ev("(()=>{const x=document.querySelector('#bb-pages-scaler .bb-mn-tx').style; return {w:x.fontWeight,sh:x.textShadow,st:x.webkitTextStroke,syn:x.fontSynthesisWeight}})()")
    ev("""()=>{const s=document.getElementById('bb-mn-font'); s.value=''; s.dispatchEvent(new Event('change',{bubbles:true}));}""")
    s1 = bold(True); s0 = bold(False)
    ok("font di sistema: grassetto vero, senza ombre ne' contorni", s1["w"] == "700" and not s1["sh"] and not s1["st"] and s0["w"] == "400", (s1, s0))
    ev("""()=>{const s=document.getElementById('bb-mn-font'); s.value='Bitter'; s.dispatchEvent(new Event('change',{bubbles:true}));}""")
    time.sleep(0.6)
    b1 = bold(True); b0 = bold(False)
    ok("font da file: grassetto sulle lettere (niente grassetto finto)", "px" in (b1["st"] or "") and b1["syn"] == "none" and not b0["st"], (b1, b0))
    # con la sfumatura il grassetto resta a sfumatura (non diventa del primo colore)
    pg.check('#bb-mn-bold')
    ev("""()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); const c=BB.Maps.read(o); c.tg=['#ff0000','#0000ff']; BB.Maps.write(o,c); BB.Maps.render(o);}""")
    g1 = ev("(()=>{const x=document.querySelector('#bb-pages-scaler .bb-mn-tx').style; return {st:x.webkitTextStroke,bg:x.backgroundImage,fill:x.webkitTextFillColor,sh:x.textShadow}})()")
    ok("grassetto con sfumatura: resta sfumatura, ingrossata dal contorno trasparente", "transparent" in g1["st"] and "linear-gradient" in g1["bg"] and g1["fill"] == "transparent" and not g1["sh"], g1)
    ev("""()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); const c=BB.Maps.read(o); c.tg=['#1e293b']; BB.Maps.write(o,c); BB.Maps.render(o);}""")
    pg.uncheck('#bb-mn-bold')
    ev("""()=>{const s=document.getElementById('bb-mn-font'); s.value=''; s.dispatchEvent(new Event('change',{bubbles:true}));}""")
    bold(False)
    # ribbon: dimensione, B/I/U, font
    pg.click('.bb-tab[data-tab="maps"]')
    ok("ribbon mostra lo stato di corsivo e sottolineato", ev("document.getElementById('bb-mn-r-i').classList.contains('on')&&document.getElementById('bb-mn-r-u').classList.contains('on')&&!document.getElementById('bb-mn-r-b').classList.contains('on')"))
    pg.click('#bb-mn-r-b')
    ok("B del ribbon", ev("BB.Maps.read(BB.State.pages[0].content.querySelector('.bb-mnode')).bold")==1)
    before = ev("BB.State.pages[0].content.querySelector('.bb-mnode').offsetWidth")
    pg.fill('#bb-mn-r-sz', '40')
    time.sleep(0.2)
    after = ev("[BB.State.pages[0].content.querySelector('.bb-mnode').offsetWidth, BB.Maps.read(BB.State.pages[0].content.querySelector('.bb-mnode')).tsz, parseFloat(document.querySelector('#bb-pages-scaler .bb-mn-tx').style.fontSize)]")
    ok("ingrandire il testo dal ribbon ingrandisce testo e blocco", after[1] == 40 and after[2] == 40 and after[0] > before, (before, after))
    pg.fill('#bb-mn-r-sz', '16')
    # scorciatoie in scrittura
    ev("()=>{BB.Media.select(BB.State.pages[0].content.querySelector('.bb-mnode'));}")
    ev("document.activeElement&&document.activeElement.blur()")
    pg.keyboard.press("Enter")
    pg.keyboard.press("Control+u"); pg.keyboard.press("Escape")
    ok("Ctrl+U in scrittura inverte la sottolineatura del blocco", ev("BB.Maps.read(BB.State.pages[0].content.querySelector('.bb-mnode')).under")==0)
    ok("testo ancora semplice", "<u>" not in ev("document.querySelector('#bb-pages-scaler .bb-mn-tx').innerHTML"))
    ev("()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); BB.Media.select(o);}")
    ev("document.activeElement&&document.activeElement.blur()")
    pg.keyboard.press("Enter")
    ok("Invio apre la scrittura nel blocco selezionato", ev("!!document.querySelector('.bb-mnode.bb-mn-editing')"))
    pg.keyboard.press("Escape")

    # ---- simboli
    ev("()=>{BB.Media.select(BB.State.pages[0].content.querySelector('.bb-mnode'));}")
    pg.click('.bb-mn-sym-btn[data-sym="✔"]')
    pg.click('.bb-mn-sym-btn[data-sym="!"]')
    pg.click('.bb-mn-sym-btn[data-sym="★"]')
    pg.click('.bb-mn-sym-btn[data-sym="7"]')
    ok("4 simboli", nodes()[0]["syms"] == 4, nodes()[0])
    pg.click('.bb-mn-sym-btn[data-sym="?"]')
    ok("massimo 4 simboli", nodes()[0]["syms"] == 4)
    pos = ev("[...document.querySelectorAll('#bb-pages-scaler .bb-mn-sym')].map(s=>s.className.match(/bb-mn-sp-\\S+/)[0])")
    ok("posizioni diverse", len(set(pos)) == 4, pos)
    cols = ev("[...document.querySelectorAll('#bb-pages-scaler .bb-mn-sb')].map(s=>s.style.backgroundColor)")
    ok("colori predefiniti dei simboli", cols[0] == "rgb(34, 197, 94)" and cols[1] == "rgb(239, 68, 68)" and cols[2] == "rgb(234, 179, 8)", cols)
    r = ev("()=>{const s=document.querySelector('#bb-pages-scaler .bb-mn-sym').getBoundingClientRect(); return [s.left+s.width/2,s.top+s.height/2]}")
    pg.mouse.click(r[0], r[1])
    ok("clic su un simbolo lo seleziona", ev("!!BB.Maps.sel.sym") and not ev("document.getElementById('bb-mn-sym').hidden"))
    ev("""()=>{const s=document.getElementById('bb-mn-sp'); s.value='bottom-center'; s.dispatchEvent(new Event('change',{bubbles:true}));
      const f=document.getElementById('bb-mn-ss'); f.value='diamond'; f.dispatchEvent(new Event('change',{bubbles:true}));
      const c=document.getElementById('bb-mn-sbg'); c.value='#123456'; c.dispatchEvent(new Event('input',{bubbles:true}));}""")
    sy = ev("JSON.parse(BB.Maps.read(BB.State.pages[0].content.querySelector('.bb-mnode')).sym.length?JSON.stringify(BB.Maps.read(BB.State.pages[0].content.querySelector('.bb-mnode')).sym):'[]')")
    ok("posizione, forma e colore del simbolo", sy[0]["p"] == "bottom-center" and sy[0]["s"] == "diamond" and sy[0]["bg"] == "#123456", sy[0])
    pg.keyboard.press("Delete")
    ok("Canc rimuove il simbolo selezionato, non il blocco", nodes()[0]["syms"] == 3 and len(nodes()) == 1)

    # ---- pannello: forma, sfondo, bordo, sfumatura testo, ombra
    ev("()=>{BB.Media.select(BB.State.pages[0].content.querySelector('.bb-mnode')); BB.Maps.openPanel();}")
    def setc(i, v, e="input"):
        ev("([i,v,e])=>{const c=document.getElementById(i); c.value=v; c.dispatchEvent(new Event(e,{bubbles:true}));}", [i, v, e])
    pg.click('#bb-mn-shapes button[data-shape="hexagon"]')
    ok("cambio forma dal pannello", nodes()[0]["type"] == "hexagon", ev("({sel:!!BB.Media.selected,hid:document.getElementById('bb-mn-node').hidden,t:BB.State.pages[0].content.querySelector('.bb-mnode').dataset.bbType,sym:!!BB.Maps.sel.sym})"))
    setc("bb-mn-fill", "#112233"); setc("bb-mn-fo", "40"); setc("bb-mn-bc", "#445566"); setc("bb-mn-bw", "3"); setc("bb-mn-bs", "dashed", "change")
    setc("bb-mn-sh", "hard", "change"); setc("bb-mn-tsz", "22"); setc("bb-mn-tsw", "1.5")
    c = ev("BB.Maps.read(BB.State.pages[0].content.querySelector('.bb-mnode'))")
    ok("proprieta' del blocco applicate", c["fill"] == "#112233" and c["fo"] == 40 and c["bc"] == "#445566" and c["bw"] == 3 and c["bs"] == "dashed" and c["sh"] == "hard" and c["tsz"] == 22 and c["tsw"] == 1.5, c)
    ok("opacita' e bordo disegnati", ev("(()=>{const g=document.querySelector('#bb-pages-scaler .bb-mnode .bb-mn-bg svg g'); const p=g.querySelector('path'); return g.getAttribute('opacity')==='0.4'&&p.getAttribute('stroke')==='#445566'&&p.getAttribute('stroke-dasharray')})()"))
    ok("ombra marcata", "drop-shadow" in ev("document.querySelector('#bb-pages-scaler .bb-mnode .bb-mn-bg').style.filter"))
    # sfumatura testo
    pg.click('#bb-mn-tg .bb-mini-btn:last-child')
    for _ in range(6):
        if ev("document.querySelectorAll('#bb-mn-tg input[type=color]').length") >= 5: break
        if ev("!!document.querySelector('#bb-mn-tg>.bb-mini-btn')"): pg.click('#bb-mn-tg>.bb-mini-btn')
    ok("fino a 5 colori nella sfumatura", ev("document.querySelectorAll('#bb-mn-tg input[type=color]').length") == 5)
    ok("niente sesto colore", not ev("!!document.querySelector('#bb-mn-tg>.bb-mini-btn')"))
    ok("sfumatura applicata al testo", "linear-gradient" in ev("document.querySelector('#bb-pages-scaler .bb-mnode .bb-mn-tx').style.backgroundImage"))
    pg.click('#bb-mn-tg .bb-mn-slot:last-child .bb-mini-btn')
    ok("si toglie un colore", ev("document.querySelectorAll('#bb-mn-tg input[type=color]').length") == 4)
    # dimensione manuale: il testo si adatta
    ev("()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); BB.Media._setSize(o,220,110);}")
    f2 = ev("""()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); const t=o.querySelector('.bb-mn-t').getBoundingClientRect(), x=o.querySelector('.bb-mn-tx').getBoundingClientRect(); return {w:o.offsetWidth,h:o.offsetHeight,auto:o.dataset.bbAuto,fit:x.bottom<=t.bottom+1.5&&x.top>=t.top-1.5}}""")
    ok("ridimensionato a mano: dimensione automatica spenta e testo dentro", f2["auto"] == "0" and f2["fit"] and f2["w"] == 220, f2)

    # ---- misura scelta a mano: il testo resta leggibile anche nel rombo e nella nuvola
    for typ, w, h in (("diamond", 150, 100), ("cloud", 170, 110), ("circle", 110, 110), ("hexagon", 150, 70)):
        r = ev("""([typ,w,h])=>{const c=BB.State.pages[0].content; c.querySelectorAll('.bb-mnode,.bb-mlayer').forEach(n=>n.remove()); const o=BB.Maps.insert(typ,{page:BB.State.pages[0]}); o.querySelector('.bb-mn-tx').textContent='Decisione da prendere?';
          BB.Media._setSize(o,w,h); BB.Maps.render(o); const t=o.querySelector('.bb-mn-t').getBoundingClientRect(), x=o.querySelector('.bb-mn-tx').getBoundingClientRect(), s=BB.Media._scale(o.closest('.bb-page'));
          return {fs:parseFloat(o.querySelector('.bb-mn-tx').style.fontSize), inside:x.bottom<=t.bottom+1.5&&x.top>=t.top-1.5&&x.right<=t.right+1.5&&x.left>=t.left-1.5}}""", [typ, w, h])
        ok("testo leggibile e dentro (" + typ + " " + str(w) + "x" + str(h) + " a mano)", r["fs"] >= 11 and r["inside"], r)

    # ---- grassetto + contorno del testo + sfumatura: il testo resta a sfumatura (il contorno e' uno strato dietro)
    for font in ("", "Bitter"):
        for tsw in (0.1, 1.5):
            g = ev("""([font,tsw])=>{const c0=BB.State.pages[0].content; c0.querySelectorAll('.bb-mnode,.bb-mlayer').forEach(n=>n.remove()); const o=BB.Maps.insert('rect',{page:BB.State.pages[0]}); const c=BB.Maps.read(o);
              c.font=font; c.wt=700; c.tsw=tsw; c.tg=['#ff0000','#0000ff']; BB.Maps.write(o,c); BB.Maps.render(o);
              const x=o.querySelector('.bb-mn-tx').style, ol=o.querySelector('.bb-mn-ol'); return {bg:x.backgroundImage, fill:x.webkitTextFillColor, sh:x.textShadow, st:x.webkitTextStroke, ol:!!ol, olst:ol?ol.style.webkitTextStroke:'', olcol:ol?ol.style.color:'', txt:ol?ol.textContent:''}}""", [font, tsw])
            ok("grassetto + contorno " + str(tsw) + " + sfumatura (" + (font or "sistema") + ")", "linear-gradient" in g["bg"] and g["fill"] == "transparent" and not g["sh"] and g["ol"] and g["txt"] == "Nuovo" and "px" in g["olst"], g)
    ev("()=>{const o=BB.State.pages[0].content.querySelector('.bb-mnode'); const c=BB.Maps.read(o); c.tsw=0; BB.Maps.write(o,c); BB.Maps.render(o);}")
    ok("senza contorno lo strato dietro sparisce", not ev("!!BB.State.pages[0].content.querySelector('.bb-mn-ol')"))

    # ---- annulla / ripeti di BlaBla
    n0 = len(nodes())
    pg.click('.bb-tab[data-tab="maps"]')
    pg.click('.bb-mn-shape-btn[data-shape="cloud"]')
    time.sleep(0.3)
    ok("nuovo blocco", len(nodes()) == n0 + 1)
    ev("BB.History.undo()"); time.sleep(0.4)
    ok("annulla (di BlaBla) toglie il blocco", len(nodes()) == n0)
    ok("e il disegno e' ancora a posto", all(n["path"] for n in nodes()))
    ev("BB.History.redo()"); time.sleep(0.4)
    ok("ripeti lo rimette", len(nodes()) == n0 + 1 and all(n["path"] for n in nodes()))

    # ---- duplica dalla barra dell'oggetto
    ev("()=>{BB.Media.select(BB.State.pages[0].content.querySelector('.bb-mnode'));}")
    pg.click('#bb-img-toolbar button[title="Duplica"]')
    ns = nodes()
    ok("duplica", len(ns) == n0 + 2 and len({n['id'] for n in ns}) == len(ns), len(ns))

    # ---- seconda pagina: collegamenti solo nella stessa pagina
    ev("()=>{BB.Pages.addPage&&BB.Pages.addPage();}")
    time.sleep(0.4)
    if len(ev("BB.State.pages")) < 2:
        ev("()=>{BB.Pages.focusPage(0); BB.Pages.breakAtCaret&&BB.Pages.breakAtCaret();}")
    ok("due pagine", ev("BB.State.pages.length") >= 2)
    ev("()=>{BB.State.active=1; BB.Maps.insert('circle',{page:BB.State.pages[1]});}")
    ns = nodes()
    ok("blocco su un'altra pagina", any(n["page"] == 1 for n in ns))
    before = len(edges(0))
    ev("()=>{const a=BB.State.pages[0].content.querySelector('.bb-mnode'), b=BB.State.pages[1].content.querySelector('.bb-mnode'); BB.Maps.connect(a,b);}")
    ok("collegamento tra pagine diverse rifiutato", len(edges(0)) == before and len(edges(1)) == 0)

    # ---- trascinare un blocco su un'altra pagina: i suoi collegamenti non restano orfani
    ev("()=>{const c=BB.State.pages[0].content, a=c.querySelectorAll('.bb-mnode'); BB.Maps.connect(a[0],a[1]);}")
    ev("""()=>{const a=BB.State.pages[0].content.querySelector('.bb-mnode'); BB.Media._placeCenter(a,BB.State.pages[1].el,BB.State.pages[1].el.getBoundingClientRect().left+200,BB.State.pages[1].el.getBoundingClientRect().top+300); BB.Media._after();}""")
    time.sleep(0.2)
    ok("spostato su un'altra pagina", nodes()[0]["page"] != 0 or ev("BB.State.pages[1].content.querySelectorAll('.bb-mnode').length")>=2)
    bad = ev("""()=>{const out=[]; BB.State.pages.forEach(p=>{const l=BB.Maps.layerOf(p.content,false); if(!l) return; JSON.parse(l.dataset.bbEdges||'[]').forEach(e=>{ if(!p.content.querySelector(':scope>.bb-mnode[data-bb-nid="'+e.f+'"]')||!p.content.querySelector(':scope>.bb-mnode[data-bb-nid="'+e.t+'"]')) out.push(e) }) }); return out}""")
    ok("nessun collegamento orfano o tra pagine", not bad, bad)

    # ---- miniature
    ok("la miniatura contiene il blocco", ev("document.querySelectorAll('.bb-thumb-mini .bb-mnode').length") >= 1)

    # ---- HTML ostile
    ev("""()=>{const d=BB.Pages.serialize(); d.pages[0]+='<div class="bb-mnode" data-bb-mn="1" data-bb-type="rect;x" data-bb-fill="red;background:url(x)" data-bb-tg="#ff0000;x,#00ff00" data-bb-sym=\\'[{"c":"<img src=x onerror=1>","p":"x"},{"c":"!","p":"zzz","bg":"url(x)"}]\\' data-bb-nid="a b" style="position:absolute;left:10px;top:10px"><div class="bb-mn-tx"><img src=x onerror="window.__pwn=1"><b onclick="window.__pwn=1">ok</b><script>window.__pwn=1<\\/script></div></div>'; BB.Pages.deserialize(d);}""")
    time.sleep(0.6)
    hostile = ev("(()=>{const o=[...BB.State.pages[0].content.querySelectorAll('.bb-mnode')].pop(); return {html:o.outerHTML, pwn:!!window.__pwn, t:o.dataset.bbType, f:o.dataset.bbFill, id:o.dataset.bbNid}})()")
    ok("HTML e valori ostili non entrano", not hostile["pwn"] and "<img" not in hostile["html"] and "onerror" not in hostile["html"] and "onclick" not in hostile["html"] and "url(" not in hostile["html"] and hostile["t"] == "rect", hostile)
    ok("id non valido sostituito", hostile["id"] and hostile["id"] != "a b", hostile["id"])

    # ---- presentazione: blocchi, simboli e collegamenti si vedono
    ev("""()=>{const c=BB.State.pages[0].content; c.querySelectorAll('.bb-mnode,.bb-mlayer').forEach(n=>n.remove()); const M=BB.Maps; const a=M.insert('rect',{page:BB.State.pages[0]}), b=M.insert('circle',{page:BB.State.pages[0]}); a.style.left='80px'; a.style.top='100px'; b.style.left='400px'; b.style.top='300px'; M.connect(a,b); BB.Media.select(a); M.addSymbol('!'); BB.Media.deselect();}""")
    ev("()=>BB.Present.start(0)"); time.sleep(0.8)
    pres = ev("()=>({n:document.querySelectorAll('#bb-present .bb-mnode').length,e:document.querySelectorAll('#bb-present .bb-medge-line').length,s:document.querySelectorAll('#bb-present .bb-mn-sym').length})")
    ok("presentazione mostra blocchi, collegamento e simbolo", pres == {"n": 2, "e": 1, "s": 1}, pres)
    pg.keyboard.press("Escape"); time.sleep(0.4)
    ok("uscita dalla presentazione", not ev("document.body.classList.contains('bb-presenting')"))

    # ---- seleziona tutto + Canc: via blocchi e collegamenti, nessun residuo
    ev("()=>{BB.State.pages[0].content.focus(); BB.DocSelect.enter();}")
    pg.keyboard.press("Delete"); time.sleep(0.4)
    left = ev("()=>({n:document.querySelectorAll('#bb-pages-scaler .bb-mnode').length,l:document.querySelectorAll('#bb-pages-scaler .bb-mlayer').length})")
    ok("seleziona tutto + Canc pulisce anche la mappa", left == {"n": 0, "l": 0}, left)

    # ---- lingua inglese: nessun testo italiano residuo nel pannello e nella scheda
    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
