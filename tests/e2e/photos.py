"""Impagina foto: selezione multipla, disposizioni (1/2/3/4 e personalizzata), anteprima, creazione delle pagine."""
import os, time
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
HERE = os.path.dirname(os.path.abspath(__file__))
fails = []


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


# 7 foto: orizzontali, verticali e quadrate, di colore diverso con il numero scritto
SIZES = [(1200, 800), (800, 1200), (1000, 1000), (1200, 800), (800, 1200), (1200, 900), (900, 1200)]
files = []
for i, (w, h) in enumerate(SIZES):
    im = Image.new("RGB", (w, h), ((40 * i + 30) % 255, (90 + 25 * i) % 255, (200 - 20 * i) % 255))
    ImageDraw.Draw(im).text((w // 2 - 10, h // 2), str(i + 1), fill=(255, 255, 255))
    f = os.path.join(HERE, "ph_%d.jpg" % (i + 1))
    im.save(f, "JPEG", quality=88)
    files.append(f)

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    ctx = b.new_context(viewport={"width": 1500, "height": 900})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "404" not in m.text and "font" not in m.text.lower() else None)

    def fresh():
        pg.goto(URL)
        pg.wait_for_selector(pc)
        pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
        pg.reload()
        pg.wait_for_selector(pc)
        time.sleep(1)

    def open_tool():
        pg.click('[data-tab="insert"]')
        pg.click("#bb-ins-photos")
        pg.wait_for_selector("#bb-photos.open")

    def wait_items(n, t=60):
        t0 = time.time()
        while time.time() - t0 < t:
            if pg.evaluate("()=>document.querySelectorAll('#bb-ph-list .bb-ph-item').length") >= n:
                return
            time.sleep(0.2)

    def item(i):
        return pg.locator('#bb-ph-list .bb-ph-item').nth(i)

    def preset(pid):
        pg.click('.bb-ph-preset[data-id="%s"]' % pid)
        time.sleep(0.3)

    def summary():
        return pg.inner_text("#bb-ph-summary")

    def doc_state():
        return pg.evaluate("""()=>({orient:BB.State.orient, size:BB.State.pageSize, pages:BB.State.pages.map(p=>{const c=p.content, r=c.getBoundingClientRect(), cs=getComputedStyle(c);
          const imgs=[...c.querySelectorAll('img')]; const px=parseFloat(cs.paddingLeft), py=parseFloat(cs.paddingTop);
          return {tables:c.querySelectorAll('table').length, imgs:imgs.length, alts:imgs.map(i=>i.alt), over:c.scrollHeight>c.clientHeight+1,
            inside:imgs.every(i=>{const b=i.getBoundingClientRect(); return b.left>=r.left+px-2&&b.right<=r.right-px+2&&b.top>=r.top+py-2&&b.bottom<=r.bottom-py+2}),
            start:!!c.firstElementChild&&c.firstElementChild.hasAttribute('data-bb-pgstart'), text:c.innerText.slice(0,60),
            nat:imgs.map(i=>[i.naturalWidth,i.naturalHeight]), css:imgs.map(i=>[i.offsetWidth,i.offsetHeight])}})})""")

    fresh()
    ok("pulsante nel ribbon", pg.evaluate("()=>!!document.getElementById('bb-ins-photos')"))
    open_tool()
    pg.set_input_files("#bb-ph-file", files)
    wait_items(7)
    ok("7 foto nell'elenco, tutte selezionate", pg.evaluate("()=>document.querySelectorAll('#bb-ph-list .bb-ph-item.on').length") == 7)
    ok("sommario: 7 foto → 4 pagine (2 per pagina)", "7 foto" in summary() and "4 pagine" in summary(), summary())

    # multi-selezione: tolgo due foto
    item(1).click()
    item(3).click()
    time.sleep(0.3)
    ok("selezione multipla: 5 foto → 3 pagine", "5 foto" in summary() and "3 pagine" in summary(), summary())
    pg.click("#bb-ph-all")
    time.sleep(0.2)
    ok("«Seleziona tutte»", "7 foto" in summary())
    # selezione a intervallo con Maiusc
    item(0).click()                                    # deseleziona la 1
    item(3).click(modifiers=["Shift"])                 # intervallo 1..4 -> tutte deselezionate come la 1
    time.sleep(0.2)
    n_on = pg.evaluate("()=>document.querySelectorAll('#bb-ph-list .bb-ph-item.on').length")
    ok("selezione a intervallo con Maiusc", n_on == 3, n_on)
    pg.click("#bb-ph-all")

    # disposizioni
    preset("1")
    ok("1 per pagina: 7 pagine", "7 pagine" in summary() and "1 per pagina" in summary(), summary())
    preset("2h")
    ok("2 affiancate: 4 pagine", "4 pagine" in summary(), summary())
    preset("3v")
    ok("3 in colonna: 3 pagine", "3 pagine" in summary(), summary())
    preset("4")
    ok("4 in griglia: 2 pagine", "2 pagine" in summary() and "4 per pagina" in summary(), summary())
    preset("3a")
    geo = pg.evaluate("()=>{const l=BB.PhotoPages.plan({preset:'3a'},BB.PhotoPages.photos,'portrait'); const s=l.pages[0].slots; return [s[0].w,s[1].w,s[0].h,s[1].h,l.pages.length]}")
    ok("1 grande sopra + 2: la prima casella e' piu' larga", geo[0] > geo[1] * 1.8 and geo[4] == 3, geo)
    preset("custom")
    pg.fill("#bb-ph-rows", "2")
    pg.fill("#bb-ph-cols", "3")
    pg.dispatch_event("#bb-ph-cols", "change")
    time.sleep(0.4)
    ok("personalizzata 2×3: 6 per pagina, 2 pagine", "6 per pagina" in summary() and "2 pagine" in summary(), summary())

    # navigazione dell'anteprima
    ok("anteprima: pagina 1 di 2", "Pagina 1 di 2" in pg.inner_text("#bb-ph-pageno"))
    pg.click("#bb-ph-next")
    time.sleep(0.2)
    ok("anteprima: pagina 2 con 1 foto e caselle vuote", "Pagina 2 di 2" in pg.inner_text("#bb-ph-pageno") and pg.evaluate("()=>document.querySelectorAll('#bb-ph-page .bb-ph-slot.empty').length") == 5)

    # ordine: sposto la prima foto dopo la seconda
    preset("2v")
    pg.click("#bb-ph-none")
    item(0).click()
    pg.click("#bb-ph-down")
    time.sleep(0.2)
    order = pg.evaluate("()=>BB.PhotoPages.photos.map(p=>p.name)")
    ok("sposta giu': la 1 passa dopo la 2", order[:2] == ["ph_2", "ph_1"], order[:3])
    pg.click("#bb-ph-up")
    pg.click("#bb-ph-all")

    # rimozione
    pg.click("#bb-ph-none")
    item(6).click()
    pg.click("#bb-ph-del")
    time.sleep(0.3)
    ok("rimozione delle foto selezionate", pg.evaluate("()=>BB.PhotoPages.photos.length") == 6)
    pg.set_input_files("#bb-ph-file", [files[6]])
    wait_items(7)
    pg.click("#bb-ph-all")

    # ---- creazione: 4 per pagina, didascalie numerate, bordo
    preset("4")
    pg.select_option("#bb-ph-caption", "number")
    pg.check("#bb-ph-border")
    pg.select_option("#bb-ph-orient", "portrait")
    pg.click("#bb-ph-create")
    pg.wait_for_selector("#bb-photos:not(.open)", state="attached")
    time.sleep(2)
    d = doc_state()
    ok("4 per pagina: 2 pagine create", len(d["pages"]) == 2, len(d["pages"]))
    ok("le foto sono libere (nessuna tabella) e in numero previsto", [x["tables"] for x in d["pages"]] == [0, 0] and [x["imgs"] for x in d["pages"]] == [4, 3], [(x["tables"], x["imgs"]) for x in d["pages"]])
    ok("le foto sono immagini a posizione assoluta, figlie dirette della pagina", pg.evaluate("()=>BB.State.pages.every(p=>[...p.content.querySelectorAll('img')].every(i=>i.style.position==='absolute'&&i.parentNode===p.content))"))
    ok("nessuna pagina sfora (niente pagine in piu')", not any(x["over"] for x in d["pages"]) and len(d["pages"]) == 2)
    ok("le foto stanno dentro la pagina", all(x["inside"] for x in d["pages"]))
    ok("la seconda pagina inizia davvero a pagina nuova", d["pages"][1]["start"])
    ok("formato e orientamento applicati", d["orient"] == "portrait" and d["size"] == "A4", (d["orient"], d["size"]))
    cap_ok = pg.evaluate("()=>BB.State.pages[0].content.innerText.includes('Foto 1') && BB.State.pages[1].content.innerText.includes('Foto 5')")
    ok("didascalie numerate", cap_ok)
    ok("foto leggere (ridimensionate alla casella)", max(max(n) for x in d["pages"] for n in x["nat"]) <= 1200, max(max(n) for x in d["pages"] for n in x["nat"]))
    ok("elenco svuotato dopo la creazione", pg.evaluate("()=>BB.PhotoPages.photos.length") == 0)

    # ---- orientamento automatico: foto verticali affiancate -> pagina orizzontale
    fresh()
    open_tool()
    pg.set_input_files("#bb-ph-file", [files[1], files[4], files[6]])
    wait_items(3)
    preset("2h")
    pg.select_option("#bb-ph-orient", "auto")
    time.sleep(0.3)
    ok("auto: 3 foto verticali affiancate → orizzontale", "orizzontale" in summary(), summary())
    pg.click("#bb-ph-create")
    pg.wait_for_selector("#bb-photos:not(.open)", state="attached")
    time.sleep(2)
    d = doc_state()
    ok("auto: il documento e' orizzontale e senza sforamenti", d["orient"] == "landscape" and not any(x["over"] for x in d["pages"]) and len(d["pages"]) == 2, (d["orient"], len(d["pages"])))

    # ---- riempi lo spazio (ritaglio) e rotazione
    fresh()
    open_tool()
    pg.set_input_files("#bb-ph-file", [files[0], files[1]])
    wait_items(2)
    preset("2v")
    pg.select_option("#bb-ph-fit", "cover")
    pg.select_option("#bb-ph-orient", "portrait")
    pg.click("#bb-ph-create")
    pg.wait_for_selector("#bb-photos:not(.open)", state="attached")
    time.sleep(2)
    d = doc_state()
    asp = [(n[0] / n[1], c[0] / c[1]) for n, c in zip(d["pages"][0]["nat"], d["pages"][0]["css"])]
    ok("riempi: le foto ritagliate hanno le proporzioni della casella", all(abs(a - c) / c < 0.04 for a, c in asp), asp)
    ok("riempi: stesse dimensioni per le due foto", abs(d["pages"][0]["css"][0][0] - d["pages"][0]["css"][1][0]) <= 1 and abs(d["pages"][0]["css"][0][1] - d["pages"][0]["css"][1][1]) <= 1, d["pages"][0]["css"])

    fresh()
    open_tool()
    pg.set_input_files("#bb-ph-file", [files[0]])           # 1200x800 orizzontale
    wait_items(1)
    preset("1")
    pg.select_option("#bb-ph-orient", "portrait")
    pg.click("#bb-ph-rr")
    time.sleep(0.5)
    ok("rotazione: la miniatura diventa verticale", pg.evaluate("()=>{const i=document.querySelector('#bb-ph-list img'); return i.naturalHeight>i.naturalWidth}"))
    pg.click("#bb-ph-create")
    pg.wait_for_selector("#bb-photos:not(.open)", state="attached")
    time.sleep(2)
    d = doc_state()
    ok("rotazione: nel documento la foto e' verticale e grande", d["pages"][0]["nat"][0][1] > d["pages"][0]["nat"][0][0] and d["pages"][0]["css"][0][1] > 600, (d["pages"][0]["nat"], d["pages"][0]["css"]))

    # ---- dal documento + aggiungi in fondo
    pg.click(pc)
    pg.keyboard.press("Control+End")
    pg.keyboard.type("Testo esistente da conservare")
    time.sleep(0.5)
    n_before = len(doc_state()["pages"])
    open_tool()
    pg.click("#bb-ph-fromdoc")
    wait_items(1)
    time.sleep(0.5)
    ok("«Dal documento» legge le immagini presenti", pg.evaluate("()=>BB.PhotoPages.photos.length") == 1)
    pg.set_input_files("#bb-ph-file", [files[2], files[3]])
    wait_items(3)
    preset("2v")
    pg.select_option("#bb-ph-dest", "append")
    time.sleep(0.3)
    ok("in fondo: formato/orientamento/margini bloccati sul documento", pg.evaluate("()=>document.getElementById('bb-ph-orient').disabled && document.getElementById('bb-ph-margin').disabled"))
    pg.click("#bb-ph-create")
    pg.wait_for_selector("#bb-photos:not(.open)", state="attached")
    time.sleep(2)
    d = doc_state()
    ok("in fondo: le pagine precedenti restano e se ne aggiungono 2", len(d["pages"]) == n_before + 2, (n_before, len(d["pages"])))
    ok("in fondo: il testo esistente resta", "Testo esistente" in pg.evaluate("()=>BB.State.pages.map(p=>p.content.innerText).join(' ')"))
    ok("in fondo: nessuna pagina sfora", not any(x["over"] for x in d["pages"][n_before:]))

    # ---- Crea e salva PDF chiama l'esportazione
    fresh()
    pg.evaluate("()=>{window.__pdfCalls=[]; BB.ExportFile.pdf=function(n){ window.__pdfCalls.push(n); }; }")
    open_tool()
    pg.set_input_files("#bb-ph-file", [files[0], files[1]])
    wait_items(2)
    pg.click("#bb-ph-pdf")
    pg.wait_for_selector("#bb-photos:not(.open)", state="attached")
    time.sleep(1.5)
    ok("«Crea e salva PDF» avvia l'esportazione", pg.evaluate("()=>window.__pdfCalls.length") == 1)

    # ---- impostazioni ricordate, Esc chiude
    open_tool()
    preset("3c")
    pg.fill("#bb-ph-gap", "9")
    pg.dispatch_event("#bb-ph-gap", "change")
    pg.keyboard.press("Escape")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)
    open_tool()
    ok("le impostazioni restano dopo il ricaricamento", pg.evaluate("()=>[BB.PhotoPages.cfg.preset,BB.PhotoPages.cfg.gap]") == ["3c", 9], pg.evaluate("()=>[BB.PhotoPages.cfg.preset,BB.PhotoPages.cfg.gap]"))
    pg.keyboard.press("Escape")
    time.sleep(0.3)
    ok("Esc chiude lo strumento", not pg.evaluate("()=>document.getElementById('bb-photos').classList.contains('open')"))
    ok("nessun errore JS", not errs, errs[:3])
    b.close()
for f in files:
    os.remove(f)
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
