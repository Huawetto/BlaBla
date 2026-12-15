"""Riordina pagine: sposta, trascina, unisci (sposta/copia) il contenuto in una pagina esistente, duplica, elimina, annulla."""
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
    pg.on("console", lambda m: errs.append(m.text[:200]) if m.type == "error" and "404" not in m.text and "font" not in m.text.lower() else None)

    def fresh(n=5):
        pg.goto(URL)
        pg.wait_for_selector(pc)
        pg.evaluate("async()=>{localStorage.clear(); await new Promise(r=>{const q=indexedDB.deleteDatabase('blabla'); q.onsuccess=q.onerror=q.onblocked=()=>r();});}")
        pg.reload()
        pg.wait_for_selector(pc)
        time.sleep(1)
        pg.evaluate("""n=>{ const L='ABCDEFGHIJ'; BB.Pages.deserialize({pages:Array.from({length:n},(_,i)=>'<p>Pagina '+L[i]+' primo paragrafo</p><p>Pagina '+L[i]+' secondo</p>')}); BB.Pages.markPageStarts(); BB.History.stack=[]; BB.History.idx=-1; BB.History.snapshot(); }""", n)
        time.sleep(0.8)

    def order():
        return pg.evaluate("()=>BB.State.pages.map(p=>(p.content.innerText.match(/Pagina ([A-J])/g)||[]).map(x=>x.slice(-1)).filter((v,i,a)=>a.indexOf(v)===i).join(''))")

    def open_tool():
        pg.click('[data-tab="insert"]')
        pg.click("#bb-ins-reorder")
        pg.wait_for_selector("#bb-reorder.open")
        time.sleep(0.6)

    def cards():
        return pg.evaluate("()=>[...document.querySelectorAll('#bb-rp-grid .bb-rp-page')].map(c=>({on:c.classList.contains('on'),filled:!!c.querySelector('.bb-thumb-mini').dataset.filled,text:c.querySelector('.bb-thumb-mini').innerText.slice(0,10)}))")

    def click_card(i, **kw):
        pg.locator("#bb-rp-grid .bb-rp-page").nth(i).click(**kw)
        time.sleep(0.15)

    def apply():
        pg.click("#bb-rp-apply")
        pg.wait_for_selector("#bb-reorder:not(.open)", state="attached")
        time.sleep(1)

    fresh()
    ok("pulsante nel ribbon", pg.evaluate("()=>!!document.getElementById('bb-ins-reorder')"))
    ok("documento di prova: A B C D E", order() == ["A", "B", "C", "D", "E"], order())
    open_tool()
    cs = cards()
    ok("5 miniature, con il contenuto", len(cs) == 5 and "Pagina A" in cs[0]["text"] and all(c["filled"] for c in cs), cs[0])
    ok("nessuna modifica: «Applica» disattivato", pg.evaluate("()=>document.getElementById('bb-rp-apply').disabled"))
    ok("azioni disattivate senza selezione", pg.evaluate("()=>document.getElementById('bb-rp-move').disabled && document.getElementById('bb-rp-merge').disabled"))

    # ---- sposta la pagina 4 PRIMA della 2
    click_card(3)
    ok("selezione di una pagina", [c["on"] for c in cards()] == [False, False, False, True, False])
    pg.fill("#bb-rp-target", "2")
    pg.select_option("#bb-rp-where", "before")
    pg.click("#bb-rp-move")
    time.sleep(0.3)
    ok("anteprima: A D B C E", pg.evaluate("()=>[...document.querySelectorAll('#bb-rp-grid .bb-rp-page .bb-thumb-mini')].map(m=>m.innerText.match(/Pagina ([A-J])/)[1]).join('')") == "ADBCE")
    ok("il documento non cambia finche' non si applica", order() == ["A", "B", "C", "D", "E"])
    ok("etichetta «da pag. 4» sulla pagina spostata", "da pag. 4" in pg.inner_text("#bb-rp-grid"))
    apply()
    ok("applicato: ordine A D B C E", order() == ["A", "D", "B", "C", "E"], order())
    st = pg.evaluate("()=>BB.State.pages.map(p=>{const c=p.content.firstElementChild; return !!c&&c.hasAttribute('data-bb-pgstart')})")
    ok("marcatori di inizio pagina: nessuno sulla prima, tutti gli altri si'", st == [False, True, True, True, True], st)
    pg.keyboard.press("Control+z")
    time.sleep(0.8)
    ok("Ctrl+Z ripristina l'ordine precedente", order() == ["A", "B", "C", "D", "E"], order())

    # ---- sposta DOPO una pagina, e multi-selezione
    open_tool()
    click_card(1)
    click_card(3, modifiers=["Control"])
    ok("multi-selezione con Ctrl+clic", [c["on"] for c in cards()] == [False, True, False, True, False])
    pg.fill("#bb-rp-target", "5")
    pg.select_option("#bb-rp-where", "after")
    pg.click("#bb-rp-move")
    time.sleep(0.3)
    apply()
    ok("B e D dopo la E: A C E B D", order() == ["A", "C", "E", "B", "D"], order())

    # ---- trascinamento
    fresh()
    open_tool()
    pg.locator("#bb-rp-grid .bb-rp-page").nth(4).drag_to(pg.locator("#bb-rp-grid .bb-rp-page").nth(0))
    time.sleep(0.4)
    pg.click("#bb-rp-apply")
    pg.wait_for_selector("#bb-reorder:not(.open)", state="attached")
    time.sleep(1)
    ok("trascinando la E davanti alla A: E A B C D", order() == ["E", "A", "B", "C", "D"], order())

    # ---- frecce e In cima / In fondo
    fresh()
    open_tool()
    click_card(2)
    pg.click("#bb-rp-up")
    pg.click("#bb-rp-first")
    pg.click("#bb-rp-last")
    time.sleep(0.2)
    pg.click("#bb-rp-first")
    pg.click("#bb-rp-apply")
    pg.wait_for_selector("#bb-reorder:not(.open)", state="attached")
    time.sleep(1)
    ok("▲ / In cima / In fondo: C A B D E", order() == ["C", "A", "B", "D", "E"], order())

    # ---- UNISCI: copia il contenuto della pagina 4 in fondo alla pagina 2 (la 4 resta)
    fresh()
    open_tool()
    click_card(3)
    pg.fill("#bb-rp-mtarget", "2")
    pg.select_option("#bb-rp-mwhere", "end")
    pg.select_option("#bb-rp-mmode", "copy")
    pg.click("#bb-rp-merge")
    time.sleep(0.3)
    ok("unisci (copia): le pagine restano 5", pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 5)
    ok("etichetta «unita» e origine sulla pagina 2", "unita" in pg.inner_text("#bb-rp-grid") and "da pag. 2+4" in pg.inner_text("#bb-rp-grid"))
    apply()
    t = pg.evaluate("()=>BB.State.pages.map(p=>p.content.innerText.replace(/\\s+/g,' ').trim())")
    ok("pagina 2 = B poi D; pagina 4 intatta", "Pagina B primo" in t[1] and "Pagina D primo" in t[1] and t[1].index("Pagina B") < t[1].index("Pagina D") and "Pagina D primo" in t[3], [x[:60] for x in t])
    ok("nessun marcatore di pagina nel mezzo della pagina 2", pg.evaluate("()=>BB.State.pages[1].content.querySelectorAll('[data-bb-pgstart]').length") <= 1)

    # ---- UNISCI: sposta il contenuto della pagina 4 in cima alla pagina 2 (la 4 sparisce)
    fresh()
    open_tool()
    click_card(3)
    pg.fill("#bb-rp-mtarget", "2")
    pg.select_option("#bb-rp-mwhere", "start")
    pg.select_option("#bb-rp-mmode", "move")
    pg.click("#bb-rp-merge")
    time.sleep(0.3)
    ok("unisci (sposta): le pagine diventano 4", pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 4)
    apply()
    t = pg.evaluate("()=>BB.State.pages.map(p=>p.content.innerText.replace(/\\s+/g,' ').trim())")
    ok("4 pagine: A, D+B, C, E", len(t) == 4 and t[1].index("Pagina D") < t[1].index("Pagina B") and "Pagina C" in t[2] and "Pagina E" in t[3], [x[:50] for x in t])
    ok("nessuna pagina in piu' (il contenuto entra)", len(t) == 4)

    # ---- UNISCI piu' pagine insieme
    fresh()
    open_tool()
    click_card(2)
    click_card(4, modifiers=["Control"])
    pg.fill("#bb-rp-mtarget", "1")
    pg.select_option("#bb-rp-mmode", "move")
    pg.select_option("#bb-rp-mwhere", "end")
    pg.click("#bb-rp-merge")
    time.sleep(0.3)
    apply()
    t = pg.evaluate("()=>BB.State.pages.map(p=>p.content.innerText.replace(/\\s+/g,' ').trim())")
    ok("C ed E unite nella A: 3 pagine A+C+E, B, D", len(t) == 3 and t[0].index("Pagina A") < t[0].index("Pagina C") < t[0].index("Pagina E"), [x[:40] for x in t])

    # ---- la pagina di destinazione non puo' essere tra le selezionate
    fresh()
    open_tool()
    click_card(1)
    pg.fill("#bb-rp-mtarget", "2")
    pg.click("#bb-rp-merge")
    time.sleep(0.4)
    ok("destinazione tra le selezionate: rifiutato con avviso", "tra quelle selezionate" in pg.inner_text("#bb-toasts") and pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 5)

    # ---- duplica, elimina, annulla, ripristina
    fresh()
    open_tool()
    click_card(0)
    pg.click("#bb-rp-dup")
    ok("duplica: 6 pagine con la copia dopo la A", pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 6 and "copia" in pg.inner_text("#bb-rp-grid"))
    click_card(4)
    pg.click("#bb-rp-del")
    ok("elimina: 5 pagine", pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 5)
    pg.click("#bb-rp-undo")
    ok("annulla modifica: torna a 6", pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 6)
    pg.click("#bb-rp-reset")
    ok("ripristina ordine: torna a 5 senza modifiche", pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 5 and pg.evaluate("()=>document.getElementById('bb-rp-apply').disabled"))
    pg.click("#bb-rp-all")
    pg.click("#bb-rp-del")
    time.sleep(0.3)
    ok("non si possono eliminare tutte le pagine", pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length") == 5)
    # Annulla non cambia niente
    pg.click("#bb-rp-none")
    click_card(4)
    pg.click("#bb-rp-first")
    pg.click("#bb-rp-cancel")
    time.sleep(0.4)
    ok("Annulla chiude senza toccare il documento", order() == ["A", "B", "C", "D", "E"], order())

    # ---- contenuto che non entra: prosegue nella pagina dopo
    fresh(3)
    pg.evaluate("""()=>{ const big=Array.from({length:30},(_,i)=>'<p>Riga lunga numero '+i+' per riempire la pagina B</p>').join(''); BB.Pages.deserialize({pages:['<p>Pagina A uno</p>',big.replace('Riga lunga numero 0','Pagina B primo'),'<p>Pagina C uno</p>'+big]}); BB.Pages.markPageStarts(); BB.Pages.reflow(); BB.History.snapshot(); }""")
    time.sleep(1.2)
    n0 = pg.evaluate("()=>BB.State.pages.length")
    open_tool()
    n_cards = pg.evaluate("()=>document.querySelectorAll('#bb-rp-grid .bb-rp-page').length")
    click_card(n_cards - 1)
    pg.fill("#bb-rp-mtarget", "2")
    pg.select_option("#bb-rp-mmode", "copy")
    pg.click("#bb-rp-merge")
    apply()
    n1 = pg.evaluate("()=>BB.State.pages.length")
    over = pg.evaluate("()=>BB.State.pages.some(p=>p.content.scrollHeight>p.content.clientHeight+1)")
    ok("unione che non entra: il testo prosegue nelle pagine dopo, senza sforare", n1 > n0 and not over, (n0, n1, over))
    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
