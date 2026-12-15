"""PDF con sfondo sfumato: importazione dello sfondo (anche quello con trasparenza dei PDF di Chrome, che pdf.js sbaglia),
figure senza riquadro, sfumatura delle «intensità» di BlaBla ora a colori pieni, e OCR di testo su fondo colorato."""
import os, time, tempfile
from playwright.sync_api import sync_playwright

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []
TMP = tempfile.mkdtemp()


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


def rgb(h):
    return [int(h[i:i + 2], 16) for i in (1, 3, 5)]


def near(a, b, t=8):
    return all(abs(x - y) <= t for x, y in zip(rgb(a), rgb(b)))


with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    # ---- PDF di prova creati con la stampa di Chrome (Skia), come fa BlaBla
    mk = b.new_context().new_page()
    BODY = '<h1 style="font:700 40px sans-serif;margin:30px">Il Titolo</h1><p style="font:18px sans-serif;margin:0 30px;line-height:1.6">Questo è un testo di prova che deve restare testo vero dopo l\'importazione del PDF con sfondo sfumato.</p>'
    def pdf(name, bg):
        mk.set_content('<html><body style="margin:0;background:%s;-webkit-print-color-adjust:exact;print-color-adjust:exact"><div style="height:1100px">%s</div></body></html>' % (bg, BODY))
        f = os.path.join(TMP, name)
        mk.pdf(path=f, width="794px", height="1123px", print_background=True, margin={"top": "0", "bottom": "0", "left": "0", "right": "0"})
        return f
    # a) sfumatura con trasparenza (rgba): Skia la scrive come sfumatura «a funzione» + maschera
    fa = pdf("alpha.pdf", "linear-gradient(113deg,rgba(159,221,126,.4),rgba(208,251,248,.59)),#fff")
    # b) la stessa vista da BlaBla ora: colori pieni sopra il foglio
    fb = pdf("opaque.pdf", "linear-gradient(113deg,color-mix(in srgb,#9fdd7e 40%,#fff),color-mix(in srgb,#d0fbf8 59%,#fff))")
    # c) sfumatura piena a 3 colori
    fc = pdf("three.pdf", "linear-gradient(90deg,#ffd6a5,#caffbf,#9bf6ff)")
    # d) colore pieno chiaro: nessuna sfumatura da inventare
    fd = pdf("plain.pdf", "#ffffff")

    pg = b.new_context(viewport={"width": 1400, "height": 900}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append((str(e) + " | " + str(getattr(e, "stack", "")))[:500]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)

    def imp(f):
        pg.evaluate("()=>{window.__p0=BB.State.pages[0];}")
        pg.set_input_files("#bb-file-open", f)
        for _ in range(240):
            time.sleep(0.5)
            if pg.evaluate("BB.State.pages[0]!==window.__p0"):
                break
        for _ in range(120):
            if not pg.evaluate("document.body.classList.contains('bb-busy')||!!document.querySelector('#bb-loading.show')"):
                break
            time.sleep(0.5)
        time.sleep(1.5)
        return pg.evaluate("()=>({bg:BB.State.pages[0].bg||null,text:BB.State.pages[0].content.textContent,imgs:BB.State.pages[0].content.querySelectorAll('img').length})")

    r = imp(fa)
    bg = r["bg"]
    ok("PDF con trasparenza: sfondo sfumato riconosciuto", bg and bg["m"] == "grad" and len(bg["s"]) >= 2, bg)
    if bg and bg["m"] == "grad":
        ok("colori e trasparenza letti dal file (verde → azzurro, 40% → 59%)", near(bg["s"][0]["c"], "#9fdd7e") and near(bg["s"][-1]["c"], "#d0fbf8") and abs(bg["s"][0]["a"] - 40) <= 3 and abs(bg["s"][-1]["a"] - 59) <= 3, bg)
        ok("direzione della sfumatura (~113°)", abs(bg["r"] - 113) <= 6, bg["r"])
    ok("il testo resta testo", "Il Titolo" in r["text"] and "testo di prova" in r["text"], r["text"][:80])

    r = imp(fb)
    bg = r["bg"]
    ok("PDF a colori pieni: sfumatura riconosciuta", bg and bg["m"] == "grad", bg)
    if bg and bg["m"] == "grad":
        # lo stesso risultato visivo: colore mescolato col bianco del foglio
        def mixed(c, a):
            return [round(x * a / 100 + 255 * (1 - a / 100)) for x in rgb(c)]
        want0, want1 = mixed("#9fdd7e", 40), mixed("#d0fbf8", 59)
        got = lambda s: [round(x * s["a"] / 100 + 255 * (1 - s["a"] / 100)) for x in rgb(s["c"])]
        ok("colori coerenti con l'originale", all(abs(x - y) <= 10 for x, y in zip(got(bg["s"][0]), want0)) and all(abs(x - y) <= 10 for x, y in zip(got(bg["s"][-1]), want1)), (bg, want0, want1))
        ok("angolo coerente", abs(bg["r"] - 113) <= 8, bg["r"])
    ok("il testo resta testo (colori pieni)", "Il Titolo" in r["text"])

    r = imp(fc)
    bg = r["bg"]
    ok("sfumatura a 3 colori riconosciuta", bg and bg["m"] == "grad" and len(bg["s"]) == 3, bg)
    if bg and bg["m"] == "grad" and len(bg["s"]) == 3:
        ok("tre colori giusti", near(bg["s"][0]["c"], "#ffd6a5", 14) and near(bg["s"][1]["c"], "#caffbf", 14) and near(bg["s"][2]["c"], "#9bf6ff", 14), bg)
        ok("direzione orizzontale (90°)", abs(bg["r"] - 90) <= 6, bg["r"])

    r = imp(fd)
    ok("pagina bianca: nessuno sfondo inventato", r["bg"] is None, r["bg"])
    ok("pagina bianca: testo normale", "Il Titolo" in r["text"])

    # ---- il PDF dell'utente (se presente nel repo di prova)
    uf = os.path.join(os.path.dirname(__file__), "..", "..", "TestBlablapdf", "AppuntiStoria.pdf")
    if os.path.exists(uf):
        r = imp(os.path.abspath(uf))
        bg = r["bg"]
        ok("AppuntiStoria.pdf: sfondo verde → azzurro, non rosa", bg and bg["m"] == "grad" and near(bg["s"][0]["c"], "#9fdd7e", 12), bg)
        ok("AppuntiStoria.pdf: figura senza riquadro rosa", r["imgs"] >= 1)

    # ---- OCR: testo scuro su fondo colorato e sfumato (immagine, non testo vero)
    try:
        from PIL import Image, ImageDraw, ImageFont
        import fitz
        W, H = 1240, 1754
        im = Image.new("RGB", (W, H))
        px = im.load()
        for y in range(H):
            for x in range(W):
                t = (x / W * 0.6 + y / H * 0.4)
                px[x, y] = (int(235 - 60 * t), int(150 + 40 * t), int(60 + 120 * t))
        dr = ImageDraw.Draw(im)
        try:
            fnt = ImageFont.truetype("arial.ttf", 46)
            fb_ = ImageFont.truetype("arialbd.ttf", 74)
        except Exception:
            fnt = fb_ = ImageFont.load_default()
        dr.text((110, 150), "Storia Medievale", font=fb_, fill=(20, 20, 20))
        lines = ["Il Medioevo comincia nel 476 con la caduta", "dell'Impero romano d'Occidente e termina", "nel 1492 con la scoperta dell'America."]
        for i, l in enumerate(lines):
            dr.text((110, 330 + i * 80), l, font=fnt, fill=(15, 15, 15))
        png = os.path.join(TMP, "scan.png")
        im.save(png)
        d = fitz.open()
        pgx = d.new_page(width=595, height=842)
        pgx.insert_image(pgx.rect, filename=png)
        sp = os.path.join(TMP, "scan.pdf")
        d.save(sp)
        r = imp(sp)
        txt = r["text"].lower()
        ok("OCR su fondo colorato: titolo letto", "storia" in txt and "medievale" in txt, r["text"][:120])
        ok("OCR su fondo colorato: righe lette", "medioevo" in txt and "impero" in txt and "america" in txt, r["text"][:200])
    except ImportError as e:
        print("SKIP OCR", e)

    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
