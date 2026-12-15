"""Menu dei font: scegliere un font e poi cambiare stile (grassetto, corsivo...) non lo fa tornare a quello predefinito."""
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
    pg = b.new_context(viewport={"width": 1500, "height": 900}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1)
    # un font "personalizzato" con nome a spazi, come quelli di «I miei font»
    pg.evaluate("""()=>{ const s=document.createElement('style'); s.textContent="@font-face{font-family:'Il mio carattere';src:local('Arial')}"; document.head.appendChild(s);
      BB.State.fonts.push('Il mio carattere'); BB.Fonts.renderList(''); }""")

    cur = lambda: pg.inner_text("#bb-font-current")
    html = lambda: pg.evaluate("()=>BB.State.pages[0].content.innerHTML")

    def pick(name):
        pg.click("#bb-font-trigger")
        time.sleep(0.25)
        pg.locator("#bb-font-list .bb-font-item", has_text=name).first.click()
        time.sleep(0.35)

    def family_at_end():
        return pg.evaluate("""()=>{ const c=BB.State.pages[0].content; const w=document.createTreeWalker(c,NodeFilter.SHOW_TEXT); let n,last=null; while(n=w.nextNode()) if(n.nodeValue.trim()) last=n; return last?getComputedStyle(last.parentElement).fontFamily:'' }""")

    # ---- cursore senza selezione: font, poi stili, poi si scrive
    pg.click(pc)
    pg.keyboard.press("Control+A")
    pg.keyboard.press("Delete")
    pg.keyboard.type("Prima riga")
    pg.keyboard.press("Enter")
    pick("Lobster")
    ok("scelto il font: l'etichetta lo mostra", cur() == "Lobster", cur())
    for cmd in ("bold", "italic", "underline"):
        pg.click('[data-cmd="%s"]' % cmd)
        time.sleep(0.3)
        ok("dopo «%s» l'etichetta resta Lobster" % cmd, cur() == "Lobster", cur())
    pg.keyboard.type("testo nuovo")
    time.sleep(0.4)
    ok("il testo scritto ha il font scelto", "Lobster" in family_at_end(), family_at_end())
    h = html()
    ok("e ha grassetto, corsivo e sottolineato", "<b" in h and "<i" in h and "<u" in h and "testo nuovo" in h, h[-200:])
    ok("l'etichetta resta Lobster mentre si scrive", cur() == "Lobster", cur())

    # ---- font personalizzato: stessa cosa
    pg.keyboard.press("Enter")
    pick("Il mio carattere")
    pg.click('[data-cmd="bold"]')
    time.sleep(0.3)
    ok("font personalizzato: l'etichetta resta dopo il grassetto", cur() == "Il mio carattere", cur())
    pg.keyboard.type("scritto col mio font")
    time.sleep(0.4)
    ok("font personalizzato: il testo lo usa", "Il mio carattere" in family_at_end(), family_at_end())

    # ---- il menu mostra SOLO la scelta dell'utente: cliccando altrove nella pagina non cambia
    pg.click(pc + " p >> nth=0")                       # clic sul testo della prima riga (altro font)
    time.sleep(0.4)
    ok("clic su un testo con altro font: il menu resta sul font scelto", cur() == "Il mio carattere", cur())
    pg.keyboard.press("Control+Home")
    time.sleep(0.3)
    ok("anche spostandosi con la tastiera il menu non cambia", cur() == "Il mio carattere", cur())
    # il testo scritto in un altro punto della pagina esce nel font scelto
    pg.click(pc + " p >> nth=0")
    pg.keyboard.press("End")
    pg.keyboard.type(" AGGIUNTA")
    time.sleep(0.4)
    first = pg.evaluate("()=>{ const p=BB.State.pages[0].content.firstElementChild; const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT); let n,hit=null; while(n=w.nextNode()) if(n.nodeValue.includes('AGGIUNTA')) hit=n; return hit?getComputedStyle(hit.parentElement).fontFamily:'' }")
    ok("scrivendo in un altro punto il testo prende il font scelto", "Il mio carattere" in first, first)
    # clic su un punto vuoto della pagina (sotto il testo)
    box = pg.eval_on_selector(pc, "e=>{const r=e.getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height-60]}")
    pg.mouse.click(box[0], box[1])
    time.sleep(0.4)
    ok("clic su un punto vuoto: il menu resta sul font scelto", cur() == "Il mio carattere", cur())
    pg.keyboard.type("fondo")
    time.sleep(0.4)
    ok("scrivendo dopo il clic sul vuoto il testo ha il font scelto", "Il mio carattere" in family_at_end(), family_at_end())
    # un'altra scelta dal menu sostituisce la precedente
    pick("Georgia")
    pg.click(pc + " p >> nth=0")
    pg.keyboard.press("End")
    pg.keyboard.type("!")
    time.sleep(0.3)
    ok("nuova scelta: il menu mostra Georgia e il testo la usa", cur() == "Georgia" and "Georgia" in pg.evaluate("()=>{ const p=BB.State.pages[0].content.firstElementChild; const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT); let n,l=null; while(n=w.nextNode()) l=n; return getComputedStyle(l.parentElement).fontFamily }"), cur())

    # ---- con testo selezionato
    pg.click(pc)
    pg.keyboard.press("Control+A")
    pg.keyboard.press("Delete")
    pg.keyboard.type("alfa beta gamma")
    pg.keyboard.press("Home")
    pg.keyboard.press("Control+Shift+ArrowRight")
    pick("Georgia")
    pg.click('[data-cmd="bold"]')
    time.sleep(0.3)
    ok("selezione: etichetta Georgia dopo il grassetto", cur() == "Georgia", cur())
    ok("selezione: il font e il grassetto sono sul testo", "Georgia" in html() and "<b" in html(), html()[:160])
    # ---- il grassetto si puo' anche togliere di nuovo col cursore
    pg.click(pc)
    pg.keyboard.press("Control+End")
    pg.keyboard.press("Enter")
    pick("Lobster")
    pg.click('[data-cmd="bold"]')
    pg.click('[data-cmd="bold"]')
    time.sleep(0.3)
    pg.keyboard.type("senza grassetto")
    time.sleep(0.4)
    last = pg.evaluate("()=>BB.State.pages[0].content.lastElementChild.innerHTML")
    ok("grassetto acceso e spento di nuovo: il testo non e' in grassetto ma ha il font", "senza grassetto" in last and "<b" not in last and "Lobster" in last, last)
    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
