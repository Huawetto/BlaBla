"""PDF di diapositive (pagina larga 16:9, sfondo colorato, colonne di testo affiancate, immagini): ogni blocco resta dove
stava, le pagine restano quante sono nel PDF, nulla esce dal foglio, il testo resta modificabile."""
import os, time, tempfile
import fitz
from playwright.sync_api import sync_playwright

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


tmp = tempfile.mkdtemp()
pdf = os.path.join(tmp, "slides.pdf")
doc = fitz.open()
pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 120, 80), False)
pix.set_rect(pix.irect, (200, 60, 60))
for n in range(3):
    pg = doc.new_page(width=960, height=540)
    pg.draw_rect(pg.rect, color=None, fill=(0.89, 0.95, 0.99))
    pg.insert_textbox(fitz.Rect(180, 40, 780, 100), "TITOLO PROVA %d" % (n + 1), fontsize=34, align=1)
    pg.insert_text((60, 180), "Colonna sinistra alfa", fontsize=20)
    pg.insert_text((60, 210), "seconda riga sinistra", fontsize=20)
    pg.insert_text((560, 180), "Colonna destra beta", fontsize=20)
    pg.insert_text((560, 210), "seconda riga destra", fontsize=20)
    pg.insert_image(fitz.Rect(60, 300, 360, 500), pixmap=pix)
    pg.insert_image(fitz.Rect(560, 300, 860, 500), pixmap=pix)
doc.save(pdf)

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
    pg.set_input_files("#bb-file-open", pdf)
    t0 = time.time()
    time.sleep(2)
    while time.time() - t0 < 120 and pg.evaluate("()=>document.querySelector('#bb-loading').classList.contains('open')"):
        time.sleep(0.5)
    time.sleep(1.5)

    ok("tre diapositive = tre pagine", pg.evaluate("()=>BB.State.pages.length") == 3, str(pg.evaluate("()=>BB.State.pages.length")))
    ok("pagina orizzontale", pg.evaluate("()=>BB.State.orient") == "landscape")
    P = "#bb-pages-scaler .bb-page"
    r = pg.evaluate("""()=>{
      const page=document.querySelector('#bb-pages-scaler .bb-page'), pr=page.getBoundingClientRect(), s=pr.width/page.offsetWidth;
      const rel=el=>{ const b=el.getBoundingClientRect(); return {l:(b.left-pr.left)/s,t:(b.top-pr.top)/s,r:(b.right-pr.left)/s,b:(b.bottom-pr.top)/s}; };
      const all=[...page.querySelectorAll('.bb-page-content > *')];
      const find=t=>all.find(e=>e.textContent.includes(t));
      const L=find('Colonna sinistra'), R=find('Colonna destra'), T=find('TITOLO PROVA');
      const bg=null, pbg=page.style.background||'';
      const tr=document.createRange(); tr.selectNodeContents(T); const tb=tr.getBoundingClientRect();
      return {tc:((tb.left+tb.right)/2-pr.left)/s, n:all.length,abs:all.filter(e=>e.style.position==='absolute').length,imgs:all.filter(e=>e.tagName==='IMG').length,
        L:L&&rel(L),R:R&&rel(R),T:T&&rel(T),tt:T&&T.tagName,bg:pbg,pw:page.offsetWidth,ph:page.offsetHeight,
        maxR:Math.max(...all.filter(e=>e.style.position==='absolute').map(e=>rel(e).r)),
        maxB:Math.max(...all.filter(e=>e.style.position==='absolute').map(e=>rel(e).b))};
    }""")
    ok("testi e immagini in posizione assoluta", r["abs"] >= 5 and r["imgs"] == 2, str(r["abs"]) + " " + str(r["imgs"]))
    ok("sfondo della diapositiva = sfondo della PAGINA (non un elemento nel testo)", any(("#e%s" % c) in r["bg"] for c in "234"), str(r["bg"]))
    ok("nessun elemento di sfondo dentro il testo", pg.evaluate("()=>!document.querySelector('#bb-pages-scaler .bb-page-content > div[contenteditable=false]')"))
    ok("colonne affiancate, non impilate", r["L"] and r["R"] and abs(r["L"]["t"] - r["R"]["t"]) < 12 and r["R"]["l"] > r["L"]["l"] + 150, str((r["L"], r["R"])))
    ok("titolo sopra le colonne", r["T"] and r["T"]["b"] <= r["L"]["t"] + 6, str(r["T"]))
    ok("titolo centrato (il testo, non la scatola)", abs(r["tc"] - r["pw"] / 2) < 40, "%s/%s" % (round(r["tc"]), r["pw"] / 2))
    ok("nulla oltre il bordo del foglio", r["maxR"] <= r["pw"] + 1 and r["maxB"] <= r["ph"] + 1, "%s/%s %s/%s" % (r["maxR"], r["pw"], r["maxB"], r["ph"]))
    z = pg.evaluate("()=>{const a=document.getElementById('bb-editor-area'); return [a.scrollWidth,a.clientWidth,BB.Zoom.v]}")
    ok("lo zoom si adatta al nuovo formato (niente scorrimento orizzontale)", z[0] <= z[1] + 1, str(z))
    ok("nessuna pagina in più dopo il reflow", pg.evaluate("()=>{BB.Pages.reflow(); return BB.State.pages.length}") == 3)

    # il testo è modificabile e il reflow non lo sposta
    before = pg.evaluate("()=>{const e=[...document.querySelectorAll('%s .bb-page-content > *')].find(e=>e.textContent.includes('Colonna destra')); const b=e.getBoundingClientRect(); return [b.left,b.top]}" % P)
    pg.evaluate("()=>{const e=[...document.querySelectorAll('#bb-pages-scaler .bb-page-content > *')].find(e=>e.textContent.includes('Colonna destra')); e.focus(); const rg=document.createRange(); rg.selectNodeContents(e); rg.collapse(false); const s=getSelection(); s.removeAllRanges(); s.addRange(rg);}")
    pg.keyboard.type(" modificata")
    time.sleep(0.6)
    after = pg.evaluate("()=>{const e=[...document.querySelectorAll('#bb-pages-scaler .bb-page-content > *')].find(e=>e.textContent.includes('Colonna destra')); const b=e.getBoundingClientRect(); return [b.left,b.top,e.textContent]}")
    ok("testo modificabile", "modificata" in after[2], after[2])
    ok("la modifica non sposta il blocco", abs(after[0] - before[0]) < 1 and abs(after[1] - before[1]) < 1, str((before, after[:2])))
    # «Seleziona tutto» + Canc svuota il testo ma non lo sfondo
    pg.evaluate("()=>BB.State.pages[1].content.focus()")
    pg.keyboard.press("Control+a")
    pg.keyboard.press("Delete")
    time.sleep(0.5)
    ok("sfondo intatto dopo Seleziona tutto + Canc", pg.evaluate("()=>BB.State.pages.every(p=>p.el.style.background.includes('color-mix'))"))
    ok("nessun errore JS", not errs, str(errs[:2]))
    b.close()

print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
