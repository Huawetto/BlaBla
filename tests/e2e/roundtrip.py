"""Apri un PDF, salva in .blab, apri il .blab in un documento nuovo: deve essere IDENTICO (stesso HTML delle pagine e stesse
posizioni di ogni elemento). Usa i PDF di prova in TestBlablapdf/ se ci sono."""
import os, time, glob
from playwright.sync_api import sync_playwright

URL = "http://localhost:8743/blabla.html"
pc = ".bb-page-content"
fails = []
HERE = os.path.dirname(os.path.abspath(__file__))


def ok(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name, detail if (not cond or detail) else "")
    if not cond:
        fails.append(name)


files = sorted(glob.glob(os.path.join(HERE, "..", "..", "TestBlablapdf", "*.pdf")))
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    pg = b.new_context(viewport={"width": 1500, "height": 1000}).new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append((str(e) + " | " + str(getattr(e, "stack", "")))[:500]))
    pg.goto(URL)
    pg.wait_for_selector(pc)
    time.sleep(1)
    ev = pg.evaluate

    def imp(f):
        ev("()=>{window.__p0=BB.State.pages[0];}")
        pg.set_input_files("#bb-file-open", f)
        for _ in range(480):
            time.sleep(0.5)
            if ev("BB.State.pages[0]!==window.__p0"):
                break
        for _ in range(240):
            if not ev("document.body.classList.contains('bb-busy')||!!document.querySelector('#bb-loading.show')"):
                break
            time.sleep(0.5)
        time.sleep(2)

    SNAP = """()=>{const out=[]; BB.State.pages.forEach((p,i)=>{ const pr=p.el.getBoundingClientRect(); const els=[...p.content.querySelectorAll('*')].slice(0,400);
      out.push({n:els.length,t:p.content.textContent.length,r:els.map(e=>{const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return [Math.round(r.left-pr.left),Math.round(r.top-pr.top),Math.round(r.width),Math.round(r.height),cs.fontFamily.split(',')[0],cs.fontSize,cs.fontWeight,cs.color]})}); }); return {pages:out,size:BB.State.pageSize+BB.State.orient,m:JSON.stringify(BB.State.margins),bg:BB.State.pages.map(p=>p.bg||null)}}"""
    for f in files:
        name = os.path.basename(f)
        imp(os.path.abspath(f))
        before = ev(SNAP)
        ser = ev("()=>JSON.stringify(BB.Pages.serialize())")
        # «Nuovo» (stessa sessione, senza ricaricare l'app), poi riapre il salvato
        pg.click("#bb-new")
        time.sleep(0.8)
        try:
            pg.click("text=Sì, crea nuovo", timeout=2000)
        except Exception:
            pass
        time.sleep(1)
        ev("(s)=>{window.__ser=s;}", ser)
        ev("()=>{window.__p0=BB.State.pages[0];}")
        tmp = os.path.join(HERE, "_rt.blab")
        open(tmp, "w", encoding="utf-8").write(ser)
        pg.set_input_files("#bb-file-open", tmp)
        for _ in range(240):
            time.sleep(0.5)
            if ev("BB.State.pages[0]!==window.__p0"):
                break
        time.sleep(3)
        after = ev(SNAP)
        os.remove(tmp)
        ok("%s: stesse pagine, formato e margini" % name, len(before["pages"]) == len(after["pages"]) and before["size"] == after["size"] and before["m"] == after["m"], (before["size"], after["size"], before["m"], after["m"]))
        ok("%s: stesso sfondo pagina" % name, before["bg"] == after["bg"], (before["bg"][:1], after["bg"][:1]))
        bad = []
        for i, (a, c) in enumerate(zip(before["pages"], after["pages"])):
            if a["n"] != c["n"] or a["t"] != c["t"]:
                bad.append((i, "elementi/testo", a["n"], c["n"], a["t"], c["t"]))
                continue
            for k, (x, y) in enumerate(zip(a["r"], c["r"])):
                if any(abs(u - v) > 2 for u, v in zip(x[:4], y[:4])) or x[4:] != y[4:]:
                    bad.append((i, k, x, y))
                    break
        ok("%s: ogni elemento nella stessa posizione e con lo stesso font" % name, not bad, bad[:3])
    ok("nessun errore JS", not errs, errs[:3])
    b.close()
print("FALLITI:", fails)
raise SystemExit(1 if fails else 0)
