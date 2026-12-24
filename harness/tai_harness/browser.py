"""The tests in the browser, with Playwright.

For each test: open the generated page in a headless Chromium, with the network blocked (local files only),
run the steps and check the expectations by reading TAI.stato, the text of the elements and the events. Console
errors and a screenshot are collected. No model here: this is ordinary code, so the tests cost nothing.
"""
from __future__ import annotations

import json
from pathlib import Path

from playwright.sync_api import Error as ErrorePW
from playwright.sync_api import sync_playwright

ATTESA_MS = 2500
LEGGI_STATO = "p => { const v = window.TAI ? window.TAI.get(p) : undefined; return v === undefined ? null : v; }"
RITAGLIO = {"width": 400, "height": 250}
# Where to look in a test's screenshot: the element checked (or the one named after the data
# checked: ordine.spese_trasporto -> spese-trasporto), then the "why" panel, then the last thing
# that changed on the page, then the target of the last step. Returns its rectangle and that of its text.
SEGUI_CAMBI = """() => { window.__cambiati = []; new MutationObserver(ms => ms.forEach(m => {
  const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement)?.closest('[data-testid]');
  if (el) window.__cambiati.push(el); })).observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'style']}); }"""
TROVA_FUOCO = """([attesi, ultimo]) => {
  const uno = id => id && document.querySelector(`[data-testid="${id}"]`);
  const ok = el => { if (!el || !el.isConnected || !el.innerText?.trim()) return false; const r = el.getBoundingClientRect(); return r.width > 8 && r.height > 8; };
  const el = [...attesi.map(uno), uno('tai-spiega'), ...(window.__cambiati || []).reverse(), uno(ultimo)].find(ok);
  if (!el) return null;
  el.scrollIntoView({block: 'nearest'});
  const r = el.getBoundingClientRect();
  const g = document.createRange(); g.selectNodeContents(el); const t = g.getBoundingClientRect();
  const q = r => ({x: r.x, y: r.y, width: r.width, height: r.height});
  return {fuoco: q(r), testo: t.width > 8 ? q(t) : q(r)}; }"""
EVENTI = "() => window.TAI ? window.TAI.eventi.map(e => e.nome) : []"


def _testo(v) -> str:
    if v is None:
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    if isinstance(v, (dict, list)):
        return json.dumps(v, ensure_ascii=False)
    return str(v)


def _uguali(effettivo, atteso: str) -> bool:
    a, b = _testo(effettivo).strip().lower(), str(atteso).strip().lower()
    if a == b:
        return True
    try:
        return abs(float(a) - float(b.replace(",", "."))) < 0.005
    except ValueError:
        return False


def _spiega_errore(msg: str) -> str:
    """The first line of Playwright's error only says "timeout": look for the real reason."""
    prima = msg.splitlines()[0][:200]
    for riga in msg.splitlines():
        if "intercepts pointer events" in riga:
            return prima + " — the target is covered by another element: " + riga.strip()[:200]
        if "not visible" in riga or "element is not enabled" in riga:
            return prima + " — " + riga.strip()[:200]
    return prima


def _blocca_rete(route):
    if route.request.url.startswith("file://"):
        route.continue_()
    else:
        route.abort()


def _esegui_passo(page, base_url: str, passo: dict):
    az, tid, val = passo["azione"], passo.get("testid", ""), passo.get("valore", "")
    if az == "apri":
        page.goto(base_url + (val if val.startswith("?") or not val else "?" + val))
        return
    if az == "attendi":
        page.wait_for_timeout(min(int(val or 300), 5000))
        return
    el = page.get_by_test_id(tid)
    if az == "click":
        el.click(timeout=ATTESA_MS)
    elif az == "compila":
        el.fill(val, timeout=ATTESA_MS)
    elif az == "scegli":
        try:
            el.select_option(value=val, timeout=ATTESA_MS)
        except ErrorePW:
            el.select_option(label=val, timeout=ATTESA_MS)
    elif az == "spunta":
        el.set_checked(val.lower() in ("si", "sì", "true", "1"), timeout=ATTESA_MS)
    elif az == "premi":
        el.press(val or "Enter", timeout=ATTESA_MS)
    else:
        raise ValueError(f"Unknown action: {az}")


def _controlla(page, attesa: dict) -> str | None:
    """None if the expectation is met, otherwise what was really seen."""
    tipo, tid, perc, val = attesa["tipo"], attesa.get("testid", ""), attesa.get("percorso", ""), attesa.get("valore", "")
    if tipo == "stato":
        v = page.evaluate(LEGGI_STATO, perc)
        return None if _uguali(v, val) else f"state “{perc}” is {_testo(v)}, expected {val}"
    if tipo == "evento":
        nomi = page.evaluate(EVENTI)
        return None if val in nomi else f"event “{val}” not logged (events: {', '.join(nomi) or 'none'})"
    el = page.get_by_test_id(tid)
    if el.count() == 0:
        return f"the element “{tid}” does not exist"
    if tipo == "testo":
        t = el.first.inner_text(timeout=ATTESA_MS)
        return None if val.lower() in t.lower() else f"“{tid}” says “{t.strip()[:160]}”, expected to contain “{val}”"
    if tipo == "visibile":
        return None if el.first.is_visible() else f"“{tid}” is not visible"
    if tipo == "nascosto":
        return None if not el.first.is_visible() else f"“{tid}” is visible, it should be hidden"
    return f"unknown kind of expectation: {tipo}"


def _fotografa(page, prova: dict, cartella: Path, nome: str) -> dict:
    """The whole screen, and a sharp crop of the point that decides the test."""
    page.screenshot(path=str(cartella / f"{nome}.png"), scale="css")
    foto = {"screenshot": f"{nome}.png", "fuoco": None, "ritaglio": None}
    ultimo = prova["passi"][-1].get("testid", "") if prova["passi"] else ""
    attesi = [a.get("testid") or a.get("percorso", "").split(".")[-1].replace("_", "-") for a in prova["attese"]]
    trovato = page.evaluate(TROVA_FUOCO, [attesi, ultimo])
    if not trovato:
        return foto
    f = trovato["testo"]
    page.screenshot(path=str(cartella / f"{nome}.png"), scale="css")   # again: the page may have scrolled
    vista = page.viewport_size
    l = min(max(RITAGLIO["width"], f["width"] + 36), RITAGLIO["width"] * 1.5)   # a little wider if the sentence needs it
    h = l * RITAGLIO["height"] / RITAGLIO["width"]
    x = f["x"] - 18 if f["width"] > l - 36 else f["x"] + f["width"] / 2 - l / 2
    y = f["y"] - 18 if f["height"] > h - 36 else f["y"] + f["height"] / 2 - h / 2
    clip = {"x": min(max(x, 0), vista["width"] - l), "y": min(max(y, 0), vista["height"] - h), "width": l, "height": h}
    page.screenshot(path=str(cartella / f"{nome}-dettaglio.png"), clip=clip, scale="device")
    return {**foto, "fuoco": {k: round(v) for k, v in trovato["fuoco"].items()}, "ritaglio": f"{nome}-dettaglio.png"}


def esegui_prove(cartella_app: Path, prove: list[dict], cartella_shot: Path, prefisso: str = "", a_ogni_prova=None) -> dict:
    """`a_ogni_prova(risultato)` is called as soon as each test ends: it lets them be shown live."""
    cartella_shot.mkdir(parents=True, exist_ok=True)
    indice = cartella_app / "index.html"
    base_url = indice.resolve().as_uri()
    esito = {"apertura": None, "prove": []}
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            # First a basic check: does the page open without errors?
            ctx = browser.new_context(viewport={"width": 1280, "height": 860})
            ctx.route("**/*", _blocca_rete)
            page = ctx.new_page()
            errori: list[str] = []
            page.on("pageerror", lambda e: errori.append(str(e)))
            page.on("console", lambda m: errori.append(m.text) if m.type == "error" else None)
            shot = cartella_shot / f"{prefisso}apertura.png"
            try:
                page.goto(base_url)
                page.wait_for_timeout(300)
                ha_tai = page.evaluate("() => !!window.TAI")
                page.screenshot(path=str(shot), full_page=True)
                esito["apertura"] = {"ok": not errori and ha_tai, "errori_console": errori[:10], "tai_presente": ha_tai,
                                     "screenshot": shot.name}
            except ErrorePW as e:
                esito["apertura"] = {"ok": False, "errori_console": [str(e)[:300]], "tai_presente": False, "screenshot": None}
            ctx.close()

            for pr in prove:
                ctx = browser.new_context(viewport={"width": 1280, "height": 860}, device_scale_factor=2)
                ctx.route("**/*", _blocca_rete)
                page = ctx.new_page()
                errori = []
                page.on("pageerror", lambda e, errori=errori: errori.append(str(e)))
                r = {"id": pr["id"], "regola": pr["regola"], "ok": False, "dove": "", "visto": "", "errori_console": []}
                try:
                    page.goto(base_url)
                    for i, passo in enumerate(pr["passi"], 1):
                        if i == len(pr["passi"]):
                            page.evaluate(SEGUI_CAMBI)
                        try:
                            _esegui_passo(page, base_url, passo)
                        except (ErrorePW, ValueError) as e:
                            r["dove"] = f"step {i} ({passo['azione']} {passo.get('testid', '')})"
                            r["visto"] = _spiega_errore(str(e))
                            raise
                    page.wait_for_timeout(120)
                    problemi = [m for m in (_controlla(page, a) for a in pr["attese"]) if m]
                    if problemi:
                        r["dove"], r["visto"] = "attese", "; ".join(problemi)
                    else:
                        r["ok"] = True
                except (ErrorePW, ValueError):
                    pass
                r["errori_console"] = errori[:5]
                try:
                    r.update(_fotografa(page, pr, cartella_shot, f"{prefisso}{pr['id']}"))
                except ErrorePW:
                    r["screenshot"] = None
                esito["prove"].append(r)
                ctx.close()
                if a_ogni_prova:
                    a_ogni_prova(r)
        finally:
            browser.close()
    esito["passate"] = sum(1 for r in esito["prove"] if r["ok"])
    esito["totali"] = len(esito["prove"])
    return esito
