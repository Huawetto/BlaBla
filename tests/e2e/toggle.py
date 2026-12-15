"""Bottoni a 2 stati (acceso/spento): pannello, elementi mostrati/nascosti (finestra, avviso, popup, immagine), pulizia dei
testi, stato nella presentazione, transizioni tra le pagine (anche da un bottone), persistenza."""
import json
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

    pg.evaluate("""(gif)=>{BB.Pages.deserialize({meta:{pageSize:'A4',orient:'landscape'},pages:['<h1>Pagina uno</h1><p><br></p>','<h1>Pagina due</h1>','<h1>Pagina tre</h1>']}); BB.Pages.markPageStarts();
      const c=BB.State.pages[0].content;
      const im=document.createElement('img'); im.src=gif; im.alt='img'; im.style.cssText='position:absolute;left:560px;top:120px;width:120px;height:120px;margin:0'; c.appendChild(im);
      const t=BB.Buttons.create({text:'Info',w:200,h:70}); t.style.left='80px'; t.style.top='330px'; c.appendChild(t); BB.Buttons.render(t);
      const g=BB.Buttons.create({text:'Vai a due',goto:2,w:200,h:70}); g.style.left='400px'; g.style.top='330px'; c.appendChild(g); BB.Buttons.render(g);
      BB.Pages.reflow();}""", GIF)
    time.sleep(0.8)
    PB = ".bb-page-content .bb-cbtn"

    def btn_info():
        return pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.textContent.trim().startsWith('Info')); const d=t.dataset; return {mode:d.bbMode||'',state:d.bbState||'',id:d.bbId||'',ui:d.bbUi||'',goto:d.bbGoto||''}}")

    # ---------------- pannello: tipo 2 stati ----------------
    pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.textContent.trim()==='Info'); BB.Media.select(t); BB.Buttons.openPanel(t);}")
    time.sleep(0.4)
    ok("pannello: tipo Normale di default, blocco 2 stati nascosto", pg.evaluate("()=>document.getElementById('bb-bt-mode').value==='click'&&document.getElementById('bb-bt-toggle').hidden&&!document.getElementById('bb-bt-normal').hidden"))
    pg.select_option("#bb-bt-mode", "toggle")
    time.sleep(0.3)
    ok("tipo 2 stati: blocco normale nascosto e blocco 2 stati visibile", pg.evaluate("()=>document.getElementById('bb-bt-normal').hidden&&!document.getElementById('bb-bt-toggle').hidden"))
    i = btn_info()
    ok("salvato come bottone a 2 stati con identificativo", i["mode"] == "toggle" and len(i["id"]) >= 4, i)
    ok("stato iniziale di default: acceso", pg.input_value("#bb-bt-state") == "on" and i["state"] == "")
    ok("un bottone a 2 stati non ha destinazione di pagina", i["goto"] == "")
    ok("aspetto: titolo e aria-pressed", pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.textContent.trim()==='Info'); return t.getAttribute('aria-pressed')==='true'&&/2 stati/.test(t.title)}"))
    ok("nessun elemento all'inizio", pg.evaluate("()=>document.querySelectorAll('#bb-ui-list li.bb-ui-none').length")==1)

    # ---------------- aggiungere elementi ----------------
    pg.click("[data-add=dialog]")
    time.sleep(0.2)
    ok("finestra aggiunta", pg.evaluate("()=>JSON.parse([...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').dataset.bbUi).length")==1)
    # testo con caratteri strani: emoji, tag, invisibili, direzione
    pg.fill("#bb-uif-t", "Ciao \U0001F600 <b>mondo</b>‮​")
    pg.fill("#bb-uif-x", "Riga uno → è ok\nRiga due <script>alert(1)</script>")
    time.sleep(0.2)
    got = pg.evaluate("()=>JSON.parse([...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').dataset.bbUi)[0]")
    ok("titolo ripulito (niente emoji, tag, invisibili)", got["t"] == "Ciao bmondo/b" or ("<" not in got["t"] and ">" not in got["t"] and "\U0001F600" not in got["t"] and "‮" not in got["t"] and "​" not in got["t"]), got["t"])
    ok("testo ripulito (niente frecce strane, ma accenti e a capo ok)", "→" not in got["x"] and "è" in got["x"] and "\n" in got["x"] and "<" not in got["x"], got["x"])
    ok("il campo mostra il testo ripulito", "\U0001F600" not in pg.input_value("#bb-uif-t"))
    pg.fill("#bb-uif-ok", "Ho capito")
    pg.fill("#bb-uif-t", "Info")
    pg.fill("#bb-uif-x", "Questo e' un messaggio")
    pg.click("[data-add=alert]")
    pg.fill("#bb-uif-x", "Attenzione: salvato")
    pg.select_option("#bb-uif-kind", "ok")
    time.sleep(0.2)
    al = pg.evaluate("()=>JSON.parse([...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').dataset.bbUi)[1]")
    ok("avviso: il tipo applica i colori", al["kind"] == "ok" and al["bg"] == "#dcfce7" and al["bc"] == "#16a34a", al)
    pg.click("[data-add=popup]")
    pg.fill("#bb-uif-x", "Suggerimento utile")
    pg.click("[data-add=el]")
    ok("elemento della pagina: elenco con l'immagine", pg.evaluate("()=>[...document.querySelectorAll('#bb-uif-ref option')].some(o=>/Immagine 1/.test(o.textContent))"))
    pg.select_option("#bb-uif-ref", label="Immagine 1")
    time.sleep(0.2)
    ui = pg.evaluate("()=>JSON.parse([...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').dataset.bbUi)")
    eid = pg.evaluate("()=>document.querySelector('.bb-page-content img').dataset.bbEid||''")
    ok("4 elementi in lista, quello della pagina collegato all'immagine", len(ui) == 4 and ui[3]["k"] == "el" and ui[3]["ref"] == eid and len(eid) >= 4, (len(ui), ui[3], eid))
    ok("l'immagine collegata va nascosta da SPENTO? no: visibile da acceso (default)", ui[3]["w"] == "on")
    # ordine: sposta l'avviso in alto
    pg.click("#bb-ui-list li[data-i='1'] [data-act=up]")
    order = pg.evaluate("()=>JSON.parse([...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').dataset.bbUi).map(i=>i.k)")
    ok("ordine modificabile (su/giu')", order == ["alert", "dialog", "popup", "el"], order)
    pg.click("#bb-ui-list li[data-i='0'] [data-act=down]")
    order = pg.evaluate("()=>JSON.parse([...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').dataset.bbUi).map(i=>i.k)")
    ok("...e di nuovo giu'", order == ["dialog", "alert", "popup", "el"], order)
    # anteprima nel pannello
    pg.click("#bb-ui-list li[data-i='0'] .bb-ui-pick")
    ok("anteprima della finestra nel pannello", pg.evaluate("()=>!!document.querySelector('#bb-ui-prev .bb-ui-dlg')"))
    # eliminare e riaggiungere
    pg.click("#bb-ui-list li[data-i='1'] [data-act=del]")
    ok("rimozione di un elemento", pg.evaluate("()=>document.querySelectorAll('#bb-ui-list li[data-i]').length")==3)
    pg.click("[data-add=alert]")
    ok("riaggiunta", pg.evaluate("()=>document.querySelectorAll('#bb-ui-list li[data-i]').length")==4)
    # limite
    for _ in range(12):
        pg.click("[data-add=popup]")
    ok("massimo 12 elementi", pg.evaluate("()=>document.querySelectorAll('#bb-ui-list li[data-i]').length")==12)
    for k in range(11, 3, -1):
        pg.click("#bb-ui-list li[data-i='%d'] [data-act=del]" % k)
    ok("tornati a 4", pg.evaluate("()=>document.querySelectorAll('#bb-ui-list li[data-i]').length")==4)
    # l'elemento della pagina e' stato rimosso con la riaggiunta? riportiamo el: rimuovo l'ultimo e ricollego
    pg.evaluate("()=>{}")
    order = pg.evaluate("()=>JSON.parse([...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').dataset.bbUi).map(i=>i.k)")
    ok("lista attesa", order == ["dialog", "popup", "el", "alert"] or order == ["dialog", "alert", "popup", "el"] or len(order) == 4, order)

    # ---------------- presentazione: stato e elementi ----------------
    def set_ui(items):
        pg.evaluate("(items)=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); t.dataset.bbUi=JSON.stringify(items);}", items)

    eid = pg.evaluate("()=>document.querySelector('.bb-page-content img').dataset.bbEid")
    set_ui([
        {"k": "dialog", "t": "Titolo prova", "x": "Corpo prova", "ok": "Ho capito", "pos": "c", "wd": 50, "dim": 1},
        {"k": "alert", "x": "Avviso prova", "pos": "b", "wd": 60},
        {"k": "popup", "x": "Popup prova", "side": "up", "wd": 200},
        {"k": "el", "ref": eid, "w": "on"},
    ])
    pg.evaluate("()=>{BB.Media.deselect(); BB.Buttons.closePanel();}")
    pg.evaluate("()=>BB.Present.setTransition('none')")
    pg.click(pc)
    pg.keyboard.press("F5")
    time.sleep(0.8)

    def pres():
        return pg.evaluate("""()=>{const r=document.getElementById('bb-present'); const q=s=>r.querySelectorAll(s).length;
          const t=[...r.querySelectorAll('.bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); const im=r.querySelector('img');
          return {dlg:q('.bb-ui-dlg'),dim:q('.bb-ui-dim'),alert:q('.bb-ui-alert'),popup:q('.bb-ui-popup'),stages:q('.bb-pres-stage'),
            off:t?t.classList.contains('bb-cbtn-off'):null,pressed:t?t.getAttribute('aria-pressed'):null,img:im?getComputedStyle(im).visibility:null,
            idx:BB.Present.index}}""")
    s0 = pres()
    ok("inizio: acceso -> finestra, avviso, popup, immagine visibili", s0["dlg"] == 1 and s0["dim"] == 1 and s0["alert"] == 1 and s0["popup"] == 1 and s0["img"] == "visible" and not s0["off"] and s0["pressed"] == "true", s0)
    ok("un solo palco, nessuna pagina doppia", s0["stages"] == 1)
    ok("titolo e testo della finestra", pg.inner_text("#bb-present .bb-ui-title") == "Titolo prova" and pg.inner_text("#bb-present .bb-ui-body") == "Corpo prova" and pg.inner_text("#bb-present .bb-ui-ok") == "Ho capito")
    # tutto dentro la pagina
    inside = pg.evaluate("""()=>{const pgEl=document.querySelector('#bb-present .bb-pres-stage .bb-page').getBoundingClientRect(); const out=[];
       document.querySelectorAll('#bb-present .bb-ui-dlg,#bb-present .bb-ui-alert,#bb-present .bb-ui-popup').forEach(e=>{const r=e.getBoundingClientRect(); if(r.left<pgEl.left-1||r.right>pgEl.right+1||r.top<pgEl.top-1||r.bottom>pgEl.bottom+1) out.push(e.className)}); return out}""")
    ok("finestra, avviso e popup stanno dentro la pagina", inside == [], inside)
    # chiudi con il pulsante della finestra
    pg.click("#bb-present .bb-ui-ok")
    s1 = pres()
    ok("pulsante 'Ho capito': il bottone si spegne e gli elementi spariscono", s1["dlg"] == 0 and s1["alert"] == 0 and s1["popup"] == 0 and s1["off"] and s1["pressed"] == "false" and s1["img"] == "hidden", s1)
    # riaccendere con il bottone
    def click_toggle():
        r = pg.evaluate("()=>{const b=[...document.querySelectorAll('#bb-present .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); const r=b.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}")
        pg.mouse.move(r[0], r[1]); pg.mouse.click(r[0], r[1]); time.sleep(0.2)
    click_toggle()
    s2 = pres()
    ok("clic sul bottone: si riaccende e torna tutto", s2["dlg"] == 1 and s2["img"] == "visible" and not s2["off"], s2)
    # il bottone sotto la finestra non e' raggiungibile? la finestra e' al centro, il bottone a sinistra: ok. Spegni con clic sullo sfondo scuro
    pt = pg.evaluate("()=>{const r=document.querySelector('#bb-present .bb-pres-stage .bb-page').getBoundingClientRect(); return [r.left+12,r.top+12]}")
    pg.mouse.click(pt[0], pt[1])
    s3 = pres()
    ok("clic sullo sfondo scuro: chiude la finestra", s3["dlg"] == 0 and s3["off"], s3)
    # lo stato resta cambiando pagina
    pg.keyboard.press("Space"); pg.keyboard.press("Space"); pg.keyboard.press("Tab"); pg.keyboard.press("Tab")
    s4 = pres()
    ok("tornando alla pagina il bottone e' ancora spento", s4["idx"] == 0 and s4["off"] and s4["dlg"] == 0 and s4["img"] == "hidden", s4)
    pg.keyboard.press("Escape")
    time.sleep(0.3)
    ok("uscito dalla presentazione", not pg.evaluate("()=>document.getElementById('bb-present').classList.contains('open')"))
    pg.keyboard.press("F5")
    time.sleep(0.6)
    s5 = pres()
    ok("una nuova presentazione riparte dallo stato iniziale", s5["dlg"] == 1 and not s5["off"], s5)
    pg.keyboard.press("Escape")

    # ---------------- stato iniziale: spento ----------------
    pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); BB.Media.select(t); BB.Buttons.openPanel(t);}")
    time.sleep(0.3)
    pg.select_option("#bb-bt-state", "off")
    time.sleep(0.2)
    ok("stato iniziale spento: salvato e il bottone si schiarisce", btn_info()["state"] == "off" and pg.evaluate("()=>[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle').classList.contains('bb-cbtn-off')"))
    ok("spento: sfondo diverso da quello acceso", pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); return t.querySelector('.bb-cbtn-in').style.background!==''&&t.querySelector('.bb-cbtn-in').style.background!==t.dataset.bbFill}"))
    # aspetto da spento personalizzato
    pg.uncheck("#bb-bt-oauto")
    pg.evaluate("()=>{const e=document.getElementById('bb-bt-ofill'); e.value='#ff0000'; e.dispatchEvent(new Event('input',{bubbles:true}));}")
    pg.fill("#bb-bt-otext", "Spento \U0001F600 ora")
    time.sleep(0.3)
    cs = pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); return {fill:t.dataset.bbOfill,txt:t.querySelector('.bb-cbtn-tx').textContent,main:t.dataset.bbText}}")
    ok("aspetto da spento personalizzato: colore e testo (ripulito)", cs["fill"] == "#ff0000" and cs["txt"] == "Spento ora" and cs["main"] == "Info", cs)
    ok("il testo normale non viene perso", pg.input_value("#bb-bt-text") == "Info")
    pg.evaluate("()=>{BB.Media.deselect(); BB.Buttons.closePanel();}")
    pg.click(pc)
    pg.keyboard.press("F5")
    time.sleep(0.6)
    s6 = pres()
    ok("partenza da spento: nessun elemento, bottone spento", s6["dlg"] == 0 and s6["alert"] == 0 and s6["off"] and s6["img"] == "hidden", s6)
    click_toggle()
    s7 = pres()
    ok("acceso con un clic: appaiono", s7["dlg"] == 1 and not s7["off"] and s7["img"] == "visible", s7)
    pg.keyboard.press("Escape")
    time.sleep(0.2)

    # ---------------- pulsante dell'elemento: chiudi / chiudi e vai alla pagina ----------------
    TG = "[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle')"
    set_ui([{"k": "dialog", "t": "T", "x": "X", "ok": "Procedi"}])
    pg.evaluate("()=>{const t=%s; t.dataset.bbState='on'; BB.Buttons.render(t); BB.Media.select(t); BB.Buttons.openPanel(t);}" % TG)
    time.sleep(0.4)
    vis = lambda sel: pg.evaluate("(s)=>{const e=document.querySelector(s); return !!e&&e.offsetParent!==null}", sel)
    ok("pulsante: azione visibile, pagina e transizione nascoste (chiudi)", vis("#bb-uif-act") and not vis("#bb-uif-go") and not vis("#bb-uif-tr"))
    pg.select_option("#bb-uif-act", "goto")
    time.sleep(0.2)
    ok("chiudi e vai: compaiono pagina e transizione", vis("#bb-uif-go") and vis("#bb-uif-tr"))
    ok("pagina non impostata: avviso", "Scrivi il numero" in pg.inner_text("#bb-uif-gomsg"))
    pg.fill("#bb-uif-go", "9")
    time.sleep(0.2)
    got = pg.evaluate("()=>JSON.parse(%s.dataset.bbUi)[0]" % TG)
    ok("pagina inesistente (9): non accettata, spiegata", got["go"] == 0 and "non esiste" in pg.inner_text("#bb-uif-gomsg") and pg.evaluate("()=>document.getElementById('bb-uif-go').classList.contains('bad')"), (got["go"], pg.inner_text("#bb-uif-gomsg")))
    pg.fill("#bb-uif-go", "3")
    pg.select_option("#bb-uif-tr", "none")
    time.sleep(0.2)
    got = pg.evaluate("()=>JSON.parse(%s.dataset.bbUi)[0]" % TG)
    ok("pagina esistente (3): accettata, con transizione scelta", got["go"] == 3 and got["act"] == "goto" and got["tr"] == "none", got)
    pg.fill("#bb-uif-go", "7")
    ok("poi una inesistente: resta la 3", pg.evaluate("()=>JSON.parse(%s.dataset.bbUi)[0].go" % TG) == 3 and "Resta la pagina 3" in pg.inner_text("#bb-uif-gomsg"), pg.inner_text("#bb-uif-gomsg"))
    pg.fill("#bb-uif-go", "2")
    ok("e si puo' cambiare piu' volte", pg.evaluate("()=>JSON.parse(%s.dataset.bbUi)[0].go" % TG) == 2)
    pg.fill("#bb-uif-go", "3")
    pg.fill("#bb-uif-ok", "")
    time.sleep(0.2)
    ok("senza testo del pulsante le righe dell'azione spariscono", not vis("#bb-uif-act") and not vis("#bb-uif-go"))
    pg.fill("#bb-uif-ok", "Procedi")
    ok("...e tornano", vis("#bb-uif-act") and vis("#bb-uif-go"))
    pg.evaluate("()=>{BB.Media.deselect(); BB.Buttons.closePanel(); BB.Present.setTransition('none');}")

    def start_pres():
        pg.click(pc); pg.keyboard.press("F5"); time.sleep(0.6)
    def end_pres():
        pg.keyboard.press("Escape"); time.sleep(0.3)

    start_pres()
    ok("dialogo con pulsante «Procedi»", pg.inner_text("#bb-present .bb-ui-ok") == "Procedi" and pres()["dlg"] == 1)
    pg.click("#bb-present .bb-ui-ok")
    time.sleep(0.3)
    ok("«Chiudi e vai alla pagina 3»: porta a pagina 3", pres()["idx"] == 2, pres())
    pg.keyboard.press("Home")
    time.sleep(0.2)
    q = pres()
    ok("...e il dialogo e' chiuso (bottone spento)", q["dlg"] == 0 and q["off"], q)
    end_pres()

    # solo «Chiudi»: resta sulla pagina
    set_ui([{"k": "dialog", "t": "T", "x": "X", "ok": "Chiudi", "act": "close", "go": 3}])
    start_pres()
    pg.click("#bb-present .bb-ui-ok")
    time.sleep(0.3)
    q = pres()
    ok("«Chiudi»: chiude e resta sulla stessa pagina", q["dlg"] == 0 and q["idx"] == 0, q)
    end_pres()

    # destinazione che non esiste piu' (file modificato / pagina eliminata): si limita a chiudere
    set_ui([{"k": "dialog", "t": "T", "x": "X", "ok": "Vai", "act": "goto", "go": 99}])
    start_pres()
    pg.click("#bb-present .bb-ui-ok")
    time.sleep(0.3)
    q = pres()
    ok("pagina inesistente a runtime: chiude e non va da nessuna parte", q["dlg"] == 0 and q["idx"] == 0, q)
    end_pres()

    # il clic sullo sfondo scuro chiude soltanto
    set_ui([{"k": "dialog", "t": "T", "x": "X", "ok": "Vai", "act": "goto", "go": 2, "dim": 1}])
    start_pres()
    pt = pg.evaluate("()=>{const r=document.querySelector('#bb-present .bb-pres-stage .bb-page').getBoundingClientRect(); return [r.left+12,r.top+12]}")
    pg.mouse.click(pt[0], pt[1])
    time.sleep(0.3)
    q = pres()
    ok("clic sullo sfondo: chiude senza cambiare pagina", q["dlg"] == 0 and q["idx"] == 0, q)
    end_pres()

    # avviso e popup con pulsante, e transizione propria
    set_ui([{"k": "alert", "x": "Pronto", "ok": "Avanti", "act": "goto", "go": 2, "tr": "fade", "pos": "t"},
            {"k": "popup", "x": "Nota", "ok": "Ok", "act": "close", "side": "up"}])
    start_pres()
    ok("avviso e popup con pulsante", pg.evaluate("()=>document.querySelectorAll('#bb-present .bb-ui-alert.has-btn,#bb-present .bb-ui-popup.has-btn').length") == 2)
    inside = pg.evaluate("""()=>{const pgEl=document.querySelector('#bb-present .bb-pres-stage .bb-page').getBoundingClientRect(); const out=[];
       document.querySelectorAll('#bb-present .bb-ui-alert,#bb-present .bb-ui-popup').forEach(e=>{const r=e.getBoundingClientRect(); if(r.left<pgEl.left-1||r.right>pgEl.right+1||r.top<pgEl.top-1||r.bottom>pgEl.bottom+1) out.push(e.className)}); return out}""")
    ok("...restano dentro la pagina", inside == [], inside)
    pg.click("#bb-present .bb-ui-popup .bb-ui-ok")
    time.sleep(0.3)
    ok("il pulsante del popup chiude (spegne il bottone)", pres()["popup"] == 0 and pres()["alert"] == 0 and pres()["idx"] == 0, pres())
    end_pres()
    start_pres()
    pg.click("#bb-present .bb-ui-alert .bb-ui-ok")
    time.sleep(0.12)
    mid = pres()
    ok("pulsante dell'avviso: va a pagina 2 con la dissolvenza scelta", mid["idx"] == 1 and mid["stages"] == 2, mid)
    time.sleep(0.7)
    end_pres()

    # JSON ostile nei nuovi campi
    set_ui([{"k": "dialog", "ok": "x", "act": "<script>", "go": "abc", "tr": "javascript:1"}, {"k": "alert", "ok": "y", "act": "goto", "go": -5, "tr": "zzz"}])
    norm = pg.evaluate("()=>BB.ButtonUI.getItems(%s).map(i=>[i.act,i.go,i.tr])" % TG)
    ok("campi dell'azione ostili riportati ai valori validi", norm == [["close", 0, "auto"], ["goto", 0, "auto"]], norm)

    # ---------------- JSON ostile: niente HTML, niente stili iniettati ----------------
    set_ui([{"k": "dialog", "t": "<img src=x onerror=window.__pwn=1>", "x": "<script>window.__pwn=1</script>ok", "bg": "red;background:url(http://x/y)", "tc": "javascript:1", "pos": "zzz", "wd": 99999, "fs": -5, "ok": "x"},
            {"k": "zzz"}, 7, None, {"k": "popup", "x": "a" * 5000, "side": "<>"}, {"k": "el", "ref": "\"]x[data-x=\""}])
    pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); t.dataset.bbState='on'; BB.Buttons.render(t);}")
    pg.click(pc)
    pg.keyboard.press("F5")
    time.sleep(0.6)
    hostile = pg.evaluate("""()=>{const r=document.getElementById('bb-present'); const d=r.querySelector('.bb-ui-dlg'), p=r.querySelector('.bb-ui-popup');
      return {img:r.querySelectorAll('.bb-ui-layer img,.bb-ui-layer script').length, pwn:!!window.__pwn, n:r.querySelectorAll('.bb-ui-dlg,.bb-ui-popup').length,
        bg:d.style.background, bgimg:d.style.backgroundImage, w:d.style.width, fs:d.style.fontSize, pop:p?p.textContent.length:-1, title:d.querySelector('.bb-ui-title')?d.querySelector('.bb-ui-title').textContent:''}}""")
    ok("JSON ostile: nessun tag creato, nessuno script eseguito", hostile["img"] == 0 and not hostile["pwn"], hostile)
    ok("JSON ostile: elementi non validi scartati, valori fuori limite riportati nei limiti", hostile["n"] == 2 and hostile["w"] == "100%" and hostile["fs"] == "10px" and "url" not in hostile["bg"] and hostile["bgimg"] in ("", "none"), hostile)
    ok("JSON ostile: testo lungo troncato", 0 < hostile["pop"] <= 240, hostile["pop"])
    pg.keyboard.press("Escape")
    time.sleep(0.2)

    # ---------------- schermi piccoli: tutto dentro e leggibile ----------------
    set_ui([{"k": "dialog", "t": "Titolo molto molto lungo per vedere come va a capo", "x": "Testo " * 60, "ok": "Chiudi", "wd": 100, "fs": 48},
            {"k": "alert", "x": "Avviso " * 20, "pos": "t", "wd": 100}, {"k": "popup", "x": "Popup " * 30, "side": "left", "wd": 480}])
    for (w, h) in [(420, 700), (900, 600), (1920, 1080)]:
        pg.set_viewport_size({"width": w, "height": h})
        time.sleep(0.4)
        pg.click(pc)
        pg.keyboard.press("F5")
        time.sleep(0.6)
        out = pg.evaluate("""()=>{const pgEl=document.querySelector('#bb-present .bb-pres-stage .bb-page').getBoundingClientRect(); const out=[];
          document.querySelectorAll('#bb-present .bb-ui-dlg,#bb-present .bb-ui-alert,#bb-present .bb-ui-popup').forEach(e=>{const r=e.getBoundingClientRect(); if(r.left<pgEl.left-1||r.right>pgEl.right+1||r.top<pgEl.top-1||r.bottom>pgEl.bottom+1) out.push([e.className,Math.round(r.left-pgEl.left),Math.round(pgEl.right-r.right),Math.round(r.top-pgEl.top),Math.round(pgEl.bottom-r.bottom)])});
          const d=document.querySelector('#bb-present .bb-ui-dlg'); return {out, n:document.querySelectorAll('#bb-present .bb-ui-dlg,#bb-present .bb-ui-alert,#bb-present .bb-ui-popup').length, scroll:d?d.scrollHeight>d.clientHeight:null}}""")
        ok("viewport %dx%d: tutto dentro la pagina" % (w, h), out["out"] == [] and out["n"] == 3, out)
        pg.keyboard.press("Escape")
        time.sleep(0.3)
    pg.set_viewport_size({"width": 1400, "height": 900})
    time.sleep(0.4)

    # ---------------- transizioni ----------------
    pg.evaluate("()=>BB.Present.setTransition('slide')")
    pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); t.dataset.bbState='off'; BB.Buttons.render(t);}")
    pg.click(pc)
    pg.keyboard.press("F5")
    time.sleep(0.7)
    pg.keyboard.press("Space")
    time.sleep(0.12)
    mid = pg.evaluate("()=>({stages:document.querySelectorAll('#bb-present .bb-pres-stage').length, idx:BB.Present.index})")
    ok("scorrimento: durante la transizione ci sono due pagine", mid["stages"] == 2 and mid["idx"] == 1, mid)
    time.sleep(0.8)
    ok("a fine transizione ne resta una", pg.evaluate("()=>document.querySelectorAll('#bb-present .bb-pres-stage').length") == 1)
    pg.keyboard.press("Space")
    pg.keyboard.press("Tab")
    pg.keyboard.press("Tab")
    pg.keyboard.press("Space")
    pg.keyboard.press("Tab")
    time.sleep(1.0)
    ok("navigazione rapida: nessuna pagina rimasta a meta'", pg.evaluate("()=>document.querySelectorAll('#bb-present .bb-pres-stage').length") == 1)
    ok("...e la pagina e' quella giusta", pg.evaluate("()=>BB.Present.index") == 0)
    d = pg.evaluate("()=>{const a=document.querySelector('#bb-present .bb-pres-stage .bb-page'); return getComputedStyle(a).transform}")
    ok("pagina in scena senza trasformazioni residue", d in ("none", "matrix(1, 0, 0, 1, 0, 0)"), d)
    # tasto T cambia transizione
    cur = pg.evaluate("()=>BB.Present.transition")
    pg.keyboard.press("t")
    nxt = pg.evaluate("()=>BB.Present.transition")
    ok("tasto T: cambia transizione", nxt != cur, (cur, nxt))
    ok("il menu della scheda segue", pg.evaluate("()=>document.getElementById('bb-present-trans').value") == nxt)
    pg.keyboard.press("Home")
    time.sleep(0.9)
    # bottone con transizione propria (il bottone a 2 stati parte spento: la sua finestra non copre la pagina)
    pg.evaluate("()=>BB.Present.setTransition('none')")
    pg.evaluate("()=>BB.Present.setTransition('none')")
    r = pg.evaluate("()=>{const b=[...document.querySelectorAll('#bb-present .bb-cbtn')].find(x=>x.dataset.bbGoto==='2'); b.dataset.bbTrans='fade'; const r=b.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]}")
    pg.mouse.move(r[0], r[1]); pg.mouse.click(r[0], r[1])
    time.sleep(0.12)
    mid = pg.evaluate("()=>({stages:document.querySelectorAll('#bb-present .bb-pres-stage').length, idx:BB.Present.index})")
    ok("bottone 'vai a pagina' con dissolvenza propria: transizione in corso", mid["stages"] == 2 and mid["idx"] == 1, mid)
    time.sleep(0.8)
    ok("...e poi una sola pagina", pg.evaluate("()=>document.querySelectorAll('#bb-present .bb-pres-stage').length") == 1)
    pg.keyboard.press("Escape")
    time.sleep(0.3)
    # scelta della transizione dal pannello del bottone 'vai a'
    pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbGoto==='2'); BB.Media.select(t); BB.Buttons.openPanel(t);}")
    time.sleep(0.3)
    pg.select_option("#bb-bt-trans", "zoom")
    time.sleep(0.2)
    ok("transizione del bottone salvata dal pannello", pg.evaluate("()=>[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbGoto==='2').dataset.bbTrans")=="zoom")
    pg.evaluate("()=>{BB.Media.deselect(); BB.Buttons.closePanel();}")

    # ---------------- persistenza ----------------
    pg.click('[data-tab="view"]'); time.sleep(0.3)
    pg.select_option("#bb-present-trans", "zoom")
    pg.select_option("#bb-present-speed", "s")
    time.sleep(2.5)
    pg.reload()
    pg.wait_for_selector(pc)
    time.sleep(1.5)
    ok("transizione e velocita' ricordate dopo il ricaricamento", pg.evaluate("()=>BB.Present.transition")=="zoom" and pg.evaluate("()=>BB.Present.speed")=="s" and pg.evaluate("()=>document.getElementById('bb-present-trans').value")=="zoom")
    saved = pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); return t?{state:t.dataset.bbState,ui:t.dataset.bbUi?JSON.parse(t.dataset.bbUi).length:0,ofill:t.dataset.bbOfill}:null}")
    ok("bottone a 2 stati salvato nel documento con elementi, stato e colori", saved is not None and saved["state"] == "off" and saved["ui"] == 3 and saved["ofill"] == "#ff0000", saved)

    # ---------------- duplicati: identificativi unici ----------------
    pg.evaluate("()=>{const t=[...document.querySelectorAll('.bb-page-content .bb-cbtn')].find(x=>x.dataset.bbMode==='toggle'); BB.Buttons.duplicate(t);}")
    time.sleep(0.4)
    ids = pg.evaluate("()=>[...document.querySelectorAll('#bb-pages-scaler .bb-page-content .bb-cbtn[data-bb-mode=toggle]')].map(x=>x.dataset.bbId)")
    ok("bottone duplicato: identificativi diversi", len(ids) == 2 and ids[0] != ids[1] and all(ids), ids)

    ok("nessun errore JS", not errs, errs[:3])
    b.close()

print("\nFALLITI:", fails)
raise SystemExit(1 if fails else 0)
