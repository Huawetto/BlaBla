"""Modalita' presentazione: pagine a tutto schermo, Spazio avanti, Maiusc/Tab indietro, Esc/Canc escono,
il mouse clicca i bottoni che portano a un'altra pagina (solo se esiste)."""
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
    ctx = b.new_context(viewport={"width": 1400, "height": 900})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append((str(e) + " | " + str(getattr(e, "stack", "")))[:500]))
    pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "404" not in m.text and "font" not in m.text.lower() else None)
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)

    # documento di 4 pagine con un titolo ciascuna e due bottoni sulla prima
    pg.evaluate("""()=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'landscape'},pages:['<h1>Pagina uno</h1><p><br></p>','<h1>Pagina due</h1>','<h1>Pagina tre</h1>','<h1>Pagina quattro</h1>']}); BB.Pages.markPageStarts();
      const c=BB.State.pages[0].content;
      const a=BB.Buttons.create({text:'Vai a pagina 3',goto:3,w:260,h:80}); a.style.left='80px'; a.style.top='300px'; c.appendChild(a); BB.Buttons.render(a);
      const z=BB.Buttons.create({text:'Pagina 9',goto:2,w:220,h:70,shape:'ellipse'}); z.style.left='480px'; z.style.top='300px'; c.appendChild(z); BB.Buttons.render(z);
      z.dataset.bbGoto='9';
      const n=BB.Buttons.create({text:'Senza azione',w:220,h:70,shape:'cloud'}); n.style.left='80px'; n.style.top='460px'; c.appendChild(n); BB.Buttons.render(n);
      BB.Pages.reflow();}""")
    time.sleep(0.8)
    ok("4 pagine", pg.evaluate("()=>BB.State.pages.length") == 4)
    pg.evaluate("()=>BB.Present.setTransition('none')")      # le transizioni hanno il loro test (toggle.py)
    ok("scheda Visualizza: pulsanti di presentazione", pg.evaluate("()=>!!document.getElementById('bb-present-start')&&!!document.getElementById('bb-present-cur')"))

    def cur():
        return pg.evaluate("()=>BB.Present.index")

    def is_open():
        return pg.evaluate("()=>document.getElementById('bb-present')&&document.getElementById('bb-present').classList.contains('open')")

    def title():
        return pg.evaluate("()=>{const h=document.querySelector('#bb-present .bb-pres-stage:last-of-type h1'); return h?h.textContent:null}")

    # ---- avvio da zero con F5
    pg.click(pc)
    pg.keyboard.press("F5")
    time.sleep(0.8)
    ok("F5 avvia la presentazione dalla prima pagina", is_open() and cur() == 0 and title() == "Pagina uno", (is_open(), cur(), title()))
    ok("la presentazione riempie la finestra", pg.evaluate("()=>{const r=document.getElementById('bb-present').getBoundingClientRect(); return r.width===innerWidth&&r.height===innerHeight}"))
    g = pg.evaluate("()=>{const b=document.querySelector('#bb-present .bb-pres-box').getBoundingClientRect(), r=document.getElementById('bb-present').getBoundingClientRect(); return [b.left>=r.left-1,b.right<=r.right+1,b.top>=r.top-1,b.bottom<=r.bottom+1, Math.abs((b.left+b.right)/2-(r.left+r.right)/2)<2, Math.abs((b.top+b.bottom)/2-(r.top+r.bottom)/2)<2]}")
    ok("la pagina e' scalata per stare tutta e centrata", all(g), g)
    ratio = pg.evaluate("()=>{const b=document.querySelector('#bb-present .bb-pres-box').getBoundingClientRect(); return b.width/b.height}")
    ok("proporzioni del foglio (A4 orizzontale)", abs(ratio - 297 / 210) < 0.02, ratio)
    ok("nessuna barra o cestino della pagina nella presentazione", pg.evaluate("()=>!document.querySelector('#bb-present .bb-page-del')&&!document.querySelector('#bb-present .bb-page-num')"))
    ok("il documento sotto resta intatto", pg.evaluate("()=>BB.State.pages.length")==4)

    # ---- tastiera
    pg.keyboard.press("Space")
    ok("Spazio: avanti", cur() == 1 and title() == "Pagina due", (cur(), title()))
    pg.keyboard.press("Space")
    pg.keyboard.press("Space")
    ok("Spazio x2: pagina 4", cur() == 3)
    pg.keyboard.press("Space")
    ok("oltre l'ultima pagina resta sull'ultima", cur() == 3)
    pg.keyboard.press("Tab")
    ok("Tab: indietro", cur() == 2, cur())
    pg.keyboard.down("Shift")
    pg.keyboard.up("Shift")
    ok("Maiusc da solo: indietro", cur() == 1, cur())
    pg.keyboard.press("Shift+Tab")
    ok("Maiusc+Tab: UN solo passo indietro", cur() == 0, cur())
    pg.keyboard.press("Tab")
    ok("prima pagina: Tab non va oltre", cur() == 0)
    pg.keyboard.press("Space")
    pg.keyboard.press("Shift+Space")
    ok("Maiusc+Spazio: indietro di uno", cur() == 0, cur())
    pg.keyboard.press("End")
    ok("Fine: ultima pagina", cur() == 3)
    pg.keyboard.press("Home")
    ok("Inizio: prima pagina", cur() == 0)
    # i tasti non scrivono nel documento
    before = pg.evaluate("()=>BB.State.pages[0].content.innerText")
    pg.keyboard.type("abc")
    ok("durante la presentazione i tasti non modificano il documento", pg.evaluate("()=>BB.State.pages[0].content.innerText") == before)

    # ---- mouse: i bottoni
    def click_btn(text):
        r = pg.evaluate("(t)=>{const b=[...document.querySelectorAll('#bb-present .bb-cbtn')].find(x=>x.textContent.trim()===t); if(!b) return null; const r=b.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}", text)
        pg.mouse.move(r[0], r[1])
        pg.mouse.click(r[0], r[1])
        time.sleep(0.4)
    ok("i bottoni sono nella pagina presentata", pg.evaluate("()=>document.querySelectorAll('#bb-present .bb-cbtn').length") == 3)
    ok("bottone con destinazione valida: cursore a mano", pg.evaluate("()=>{const b=[...document.querySelectorAll('#bb-present .bb-cbtn')].find(x=>x.textContent.trim()==='Vai a pagina 3'); return getComputedStyle(b).cursor}") == "pointer")
    click_btn("Vai a pagina 3")
    ok("clic sul bottone: va a pagina 3", cur() == 2 and title() == "Pagina tre", (cur(), title()))
    pg.keyboard.press("Home")
    click_btn("Pagina 9")
    ok("destinazione inesistente (9): resta dov'e' e avvisa", cur() == 0 and "non esiste" in pg.inner_text("#bb-present .bb-pres-hint"), (cur(), pg.inner_text("#bb-present .bb-pres-hint")))
    click_btn("Senza azione")
    ok("bottone senza azione: non succede nulla", cur() == 0)
    # clic su una zona vuota della pagina: nessun effetto
    pg.mouse.click(700, 120)
    ok("clic su una zona vuota: nessun effetto", cur() == 0)
    # barra in basso
    pg.mouse.move(700, 800)
    time.sleep(0.3)
    pg.click("#bb-present [data-a=next]")
    ok("barra: pulsante avanti", cur() == 1)
    pg.click("#bb-present [data-a=prev]")
    ok("barra: pulsante indietro", cur() == 0)
    ok("barra: contatore", pg.inner_text("#bb-present .bb-pres-count").strip() == "1 / 4", pg.inner_text("#bb-present .bb-pres-count"))

    # ---- ridimensionamento della finestra
    pg.set_viewport_size({"width": 800, "height": 700})
    time.sleep(0.5)
    g = pg.evaluate("()=>{const b=document.querySelector('#bb-present .bb-pres-box').getBoundingClientRect(); return [b.left>=-1,b.right<=innerWidth+1,b.top>=-1,b.bottom<=innerHeight+1]}")
    ok("finestra piu' piccola: la pagina si ricalcola e sta dentro", all(g), g)
    pg.set_viewport_size({"width": 1400, "height": 900})
    time.sleep(0.3)

    # ---- uscita con Esc, poi con Canc
    pg.keyboard.press("Space")
    pg.keyboard.press("Escape")
    time.sleep(0.4)
    ok("Esc esce", not is_open() and not pg.evaluate("()=>document.body.classList.contains('bb-presenting')"))
    ok("dopo l'uscita l'editor e' alla pagina dove si era", pg.evaluate("()=>BB.State.active") == 1, pg.evaluate("()=>BB.State.active"))
    pg.evaluate("()=>BB.Present.start('current')")
    time.sleep(0.5)
    ok("Maiusc+F5 / «da questa pagina»: parte dalla pagina corrente", is_open() and cur() == 1, cur())
    pg.keyboard.press("Delete")
    time.sleep(0.4)
    ok("Canc esce", not is_open())
    ok("il documento non e' stato toccato (4 pagine, testo intatto)", pg.evaluate("()=>BB.State.pages.length") == 4 and "Pagina uno" in pg.evaluate("()=>BB.State.pages[0].content.innerText"))
    # pulsante nel ribbon
    pg.click('[data-tab="view"]')
    pg.click("#bb-present-start")
    time.sleep(0.5)
    ok("pulsante «Presenta» nella scheda Visualizza", is_open() and cur() == 0)
    pg.click("#bb-present [data-a=exit]")
    time.sleep(0.3)
    ok("pulsante ✕ della barra esce", not is_open())
    # dopo l'uscita Canc cancella ancora normalmente nel testo
    pg.click(pc + " h1")
    pg.keyboard.press("End")
    pg.keyboard.press("Backspace")
    time.sleep(0.2)
    ok("dopo l'uscita la tastiera torna a scrivere nel documento", pg.evaluate("()=>BB.State.pages[0].content.querySelector('h1').textContent") == "Pagina un")

    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
