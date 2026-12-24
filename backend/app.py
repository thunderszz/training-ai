"""The backend: a thin shell over the harness.

It does five things:
0. keeps the company profile, its documents and the suggested trainings;
1. lists the kits;
2. starts a harness run in the background (one at a time);
3. gives the frontend the progress (the log of the run, read in pieces);
4. serves the files: the frontend, the generated app, the report, the screenshots.

It also contains the fake model under /finto, so in fake mode everything runs in a single process.

Start:  .venv/bin/uvicorn --app-dir backend app:app --port 8794
"""
from __future__ import annotations

import base64
import binascii
import json
import sys
import re
from urllib.parse import quote
import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse, FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

RADICE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RADICE / "harness"))

from tai_harness import azienda                          # noqa: E402
from tai_harness.config import CARTELLA_RUNS, Impostazioni  # noqa: E402
from tai_harness.fake_api import KIT_REGISTRATO, router as router_finto  # noqa: E402
from tai_harness.kit import elenca_kit                       # noqa: E402
from tai_harness.llm import manca_per                         # noqa: E402
from tai_harness.pipeline import Giro, nuovo_id            # noqa: E402

import esempio
import percorsi
from tai_harness.kit import carica_kit

PORTA = 8794
CARTELLA_KITS = RADICE / "kits"
CARTELLA_FRONTEND = RADICE / "frontend"
CARTELLA_RUNS.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Training AI")
app.include_router(router_finto, prefix="/finto")   # the fake model: /finto/v1/messages

_lucchetto = threading.Lock()
_in_corso: dict = {"id": None, "giro": None}


class NuovoTraining(BaseModel):
    """A training for the company of whoever uses the app: before starting it becomes a kit."""
    obiettivo: str = Field(min_length=5, max_length=4000)
    titolo: str = Field("", max_length=200)
    per_chi: str = Field("", max_length=400)
    errore: str = Field("", max_length=2000)
    minuti: int = Field(15, ge=5, le=60)
    documenti: list[str] = Field([], max_length=50)
    automatico: bool = False


class RichiestaGiro(BaseModel):
    kit: str = ""
    nuovo: NuovoTraining | None = None
    richiesta: str = Field("", max_length=4000)
    modalita: str = Field("finto", pattern="^(finto|abbonamento|api)$")
    tetto: float = Field(Impostazioni.tetto_giro_usd, gt=0, le=5)
    percorso: str = ""
    formato: str = Field("", max_length=800)
    edizione: str = Field("", pattern="^(|intera|breve)$")
    correzioni: int = Field(2, ge=0, le=4)


def _leggi_json(p: Path, predefinito=None):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return predefinito


def _cartella_giro(id_giro: str) -> Path:
    p = (CARTELLA_RUNS / id_giro).resolve()
    if p.parent != CARTELLA_RUNS.resolve() or not p.is_dir():
        raise HTTPException(404, "This training no longer exists.")
    return p


def _elenco_kit() -> list[dict]:
    esempi = [{**k, "registrato": k["nome"] == KIT_REGISTRATO, "vostro": False} for k in elenca_kit(CARTELLA_KITS)]
    nostri = azienda.CARTELLA / "training"
    vostri = [{**k, "registrato": False, "vostro": True} for k in elenca_kit(nostri)] if nostri.is_dir() else []
    attuali = {d.nome: d.testo for d in azienda.documenti()}
    for k in vostri:
        if "errore" not in k:
            rinnovo = _leggi_json(nostri / k["nome"] / "rinnovo.json", {})
            k["automatico"] = rinnovo.get("attivo", False)
            k["rinnovo"] = rinnovo
            k["cambi"] = azienda.modifiche(carica_kit(nostri / k["nome"]), attuali)
            k["edizione"] = _leggi_json(nostri / k["nome"] / "edizione.json", {}).get("origine")
    return [k for k in esempi + vostri if "errore" not in k]


def _azienda() -> dict:
    return {"profilo": azienda.profilo(), "proposte": azienda.proposte(),
            "documenti": [{"nome": d.nome, "titolo": d.titolo, "testo": d.testo} for d in azienda.documenti()]}


@app.get("/api/stato")
def stato():
    kit = _elenco_kit()
    cambi = {k["nome"]: k.get("cambi", []) for k in kit}
    return {"manca": {m: manca_per(m) for m in ("finto", "abbonamento", "api")}, "in_corso": _in_corso["id"],
            "kit": kit, "azienda": _azienda(),
            "percorsi": [percorsi.classifica(r, CARTELLA_RUNS, cambi) for r in percorsi.elenco()]}


class Profilo(BaseModel):
    nome: str | None = Field(None, max_length=120)
    cosa: str | None = Field(None, max_length=2000)
    persone: str | None = Field(None, max_length=4000)
    strumenti: str | None = Field(None, max_length=2000)
    errore: str | None = Field(None, max_length=4000)
    esempio: str | None = Field(None, max_length=2000)
    finito: bool | None = None
    saltato: bool | None = None


@app.put("/api/azienda")
def salva_azienda(p: Profilo):
    azienda.salva_profilo({k: v.strip() if isinstance(v, str) else v for k, v in p.model_dump(exclude_none=True).items()})
    return _azienda()


class Documento(BaseModel):
    nome: str = Field(min_length=1, max_length=200)
    contenuto: str = Field(max_length=14_000_000)      # the file in base64


@app.post("/api/azienda/documenti")
def carica_documento(d: Documento):
    try:
        azienda.aggiungi_documento(d.nome, base64.b64decode(d.contenuto, validate=True))
    except (azienda.DocumentoNonValido, binascii.Error) as e:
        raise HTTPException(400, f"“{d.nome}”: {e}.") from e
    _accoda_aggiornamenti()
    return _azienda()


@app.delete("/api/azienda/documenti/{nome}")
def togli_documento(nome: str):
    if not azienda.togli_documento(nome):
        raise HTTPException(404, "This document is no longer there.")
    return _azienda()


@app.post("/api/esempio")
def apri_esempio():
    """The made-up company for the demo: it opens only if there is nothing real yet."""
    gioco = next((d.name for d in sorted(CARTELLA_RUNS.glob("*-opus"), reverse=True) if percorsi.pronta(_leggi_json(d / "riepilogo.json", {}))), "")
    esempio.apri(CARTELLA_KITS / "security", gioco)
    return {"ok": True}


@app.delete("/api/esempio")
def chiudi_esempio():
    esempio.chiudi(RADICE / ".cache" / "esempi-chiusi")
    return {"ok": True}


_proponendo = threading.Lock()


class RichiestaProposte(BaseModel):
    modalita: str = Field("abbonamento", pattern="^(abbonamento|api)$")


@app.post("/api/azienda/proposte")
def proponi(req: RichiestaProposte):
    if manca := manca_per(req.modalita):
        raise HTTPException(400, manca)
    if not _proponendo.acquire(blocking=False):
        raise HTTPException(409, "I am already preparing the suggestions.")
    try:
        azienda.proponi(Impostazioni(modalita=req.modalita))
    except Exception as e:
        raise HTTPException(502, messaggio_ai(e)) from e
    finally:
        _proponendo.release()
    return _azienda()


@app.get("/api/giri")
def elenco_giri():
    out = []
    for d in sorted(CARTELLA_RUNS.iterdir(), reverse=True):
        r = _leggi_json(d / "riepilogo.json")
        if not r:
            continue
        ultimo = (r.get("giri_prove") or [{}])[-1]
        titolo = ((_leggi_json(d / "progetto.json") or {}).get("esperienza") or {}).get("titolo")
        foto = (ultimo.get("apertura") or {}).get("screenshot")
        out.append({"id": r["id"], "titolo": titolo, "foto": foto, "richiesta": r.get("richiesta"), "kit": r["kit"], "stato": r["stato"], "fase": r.get("fase"),
                    "modalita": r["impostazioni"]["modalita"],
                    "costo_usd": r.get("costo_usd", 0), "secondi": r.get("secondi"),
                    "assegnabile": percorsi.pronta(r),
                    "passate": ultimo.get("passate"), "totali": ultimo.get("totali")})
    return out[:30]



def _kit(nome):
    for base in (CARTELLA_KITS, azienda.CARTELLA / "training"):
        p = (base / nome).resolve()
        if p.parent == base.resolve() and (p / "brief.json").exists():
            return p
    raise HTTPException(404, "The documents of this training are no longer there.")


def _nuovo(n):
    if len(n.obiettivo.strip()) < 5:
        raise HTTPException(422, "Write a more precise goal.")
    kit = azienda.crea_kit(n.obiettivo.strip(), n.titolo.strip(), n.per_chi.strip(), n.errore.strip(), n.minuti, n.documenti)
    if n.automatico and n.documenti:
        azienda._scrivi(kit / "rinnovo.json", {"attivo": True})
    return kit


class Assegna(BaseModel):
    persone: list[str] = Field(min_length=1, max_length=100)
    giro: str = ""
    nuovo: NuovoTraining | None = None


@app.post("/api/percorsi")
def assegna(req: Assegna):
    if bool(req.giro) == bool(req.nuovo):
        raise HTTPException(422, "Choose a goal or a checked game.")
    if req.nuovo:
        kit = _nuovo(req.nuovo)
        richiesta = ""
    else:
        r = _leggi_json(_cartella_giro(req.giro) / "riepilogo.json", {})
        if not percorsi.pronta(r):
            raise HTTPException(409, "You can only assign a game that has passed the current check.")
        kit, richiesta = _kit(r["kit"]), r.get("richiesta", "")
        percorsi.controlla_fonti(kit)
    return percorsi.assegna(kit.name, req.persone, req.giro, richiesta)


class Evento(BaseModel):
    giro: str
    evento: str = Field(pattern="^(inizio|missione|errore)$")
    missione: str = ""
    tentativo: str = ""


@app.post("/api/percorsi/{codice}/partita")
def registra_partita(codice: str, req: Evento):
    return percorsi.sessione(codice, runs=CARTELLA_RUNS, **req.model_dump())


class Domanda(BaseModel):
    errore: str = Field(min_length=5, max_length=4000)


@app.post("/api/azienda/domanda")
def approfondisci(req: Domanda):
    if manca := manca_per("abbonamento"):
        raise HTTPException(400, manca)
    try:
        return {"domanda": azienda.domanda(req.errore)}
    except Exception as e:
        raise HTTPException(502, messaggio_ai(e)) from e


def messaggio_ai(e):
    if "login expired" in str(e).lower() or "claude auth login" in str(e).lower():
        return "Your Claude sign-in has expired. Run claude auth login in the Terminal and try again."
    return "Claude did not answer. Try again shortly."


@app.get("/api/giri/{id_giro}/gioca", response_class=HTMLResponse)
def gioca(id_giro: str):
    """The game is isolated in an iframe. The log only receives the events of the kit."""
    pagina = _cartella_giro(id_giro) / "app" / "index.html"
    if not pagina.exists():
        raise HTTPException(404, "Game not available.")
    ponte = f'<base href="/runs/{quote(id_giro, safe="")}/app/">' + """
    <script>
    document.addEventListener('tai:evento', e => {
      const {nome, dati} = e.detail;
      if (nome === 'missione_completata') parent.postMessage({tai:'missione', missione:dati.id}, '*');
      if (nome === 'spiegazione' && dati.tono === 'errore') parent.postMessage({tai:'errore', missione:dati.missione || ''}, '*');
    });
    </script>"""
    html = pagina.read_text(encoding="utf-8")
    html = re.sub(r"<head\b[^>]*>", lambda m: m[0] + ponte, html, count=1, flags=re.I) if re.search(r"<head\b", html, re.I) else ponte + html
    return HTMLResponse(html, headers={"Content-Security-Policy":
        "sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; base-uri 'self'"})



# Automatic updating is an explicit choice for each goal. Never the paid API.
_coda = threading.Lock()
_in_attesa = set()


def _accoda_aggiornamenti():
    with _coda:
        for k in _elenco_kit():
            if k.get("automatico") and k["cambi"] and not any(c["rimossa"] for c in k["cambi"]):
                _in_attesa.add(k["nome"])
    _prossimo_aggiornamento()


def _prossimo_aggiornamento():
    if _lucchetto.locked():
        return
    while True:
        with _coda:
            if not _in_attesa:
                return
            nome = _in_attesa.pop()
        cartella = _kit(nome)
        try:
            if not _leggi_json(cartella / "rinnovo.json", {}).get("attivo"):
                continue
            avvia_giro(RichiestaGiro(kit=nome, edizione="intera", modalita="abbonamento"), automatico=True)
            return
        except HTTPException as e:
            if e.status_code == 409 and _lucchetto.locked():
                with _coda:
                    _in_attesa.add(nome)
                return
            azienda._scrivi(cartella / "rinnovo.json", {"attivo": False, "avviso": e.detail})


class Rinnovo(BaseModel):
    attivo: bool


@app.put("/api/training/{nome}/rinnovo")
def rinnovo(nome: str, req: Rinnovo):
    cartella = _kit(nome)
    if cartella.parent.resolve() != (azienda.CARTELLA / "training").resolve():
        raise HTTPException(422, "Select a training of your company.")
    if req.attivo:
        percorsi.controlla_fonti(cartella)
    azienda._scrivi(cartella / "rinnovo.json", {"attivo": req.attivo})
    return {"attivo": req.attivo}


def _concludi_rinnovo(precedente, nuova, id_giro):
    r = _leggi_json(CARTELLA_RUNS / id_giro / "riepilogo.json", {})
    if not _leggi_json(precedente / "rinnovo.json", {}).get("attivo"):
        return
    if not percorsi.pronta(r):
        azienda._scrivi(precedente / "rinnovo.json", {"attivo": False, "avviso": "Update to be reviewed.", "giro": id_giro})
        return
    try:
        percorsi.controlla_fonti(nuova)
    except HTTPException:
        return
    azienda._scrivi(precedente / "rinnovo.json", {"attivo": False, "sostituito": nuova.name})
    azienda._scrivi(nuova / "rinnovo.json", {"attivo": True})
    percorsi.sostituisci(precedente.name, nuova.name, id_giro)


@app.post("/api/giri")
def avvia(req: RichiestaGiro):
    return avvia_giro(req)


def avvia_giro(req: RichiestaGiro, automatico=False):
    if sum(bool(x) for x in (req.nuovo, req.kit, req.percorso)) != 1:
        raise HTTPException(422, "Give a single source.")
    if req.percorso:
        r = percorsi.trova(percorsi.elenco(), req.percorso)
        kit = _kit(r["kit"])
        req.richiesta = r["richiesta"]
        if req.modalita == "finto" or req.edizione or not req.formato.strip():
            raise HTTPException(422, "Choose a format and a real model.")
    else:
        kit = None if req.nuovo else _kit(req.kit)
    if req.edizione:
        if not kit or kit.parent.resolve() != (azienda.CARTELLA / "training").resolve():
            raise HTTPException(422, "You can only update your own company's trainings.")
    elif kit:
        percorsi.controlla_fonti(kit)
    if req.modalita == "finto" and (not kit or kit.name != KIT_REGISTRATO):
        raise HTTPException(400, "The free trial only has recorded answers for the wholesaler: these documents need real models.")
    if manca := manca_per(req.modalita):
        raise HTTPException(400, manca)
    if not _lucchetto.acquire(blocking=False):
        raise HTTPException(409, "A run is already in progress: wait for it to finish.")
    imp = Impostazioni(modalita=req.modalita, tetto_giro_usd=req.tetto,
                       max_correzioni=req.correzioni, url_finto=f"http://127.0.0.1:{PORTA}/finto")
    try:
        if req.nuovo:
            kit = _nuovo(req.nuovo)
        if req.edizione:
            try:
                precedente = kit
                kit = azienda.aggiorna_kit(carica_kit(kit), req.edizione == "breve")
            except ValueError as e:
                raise HTTPException(409, str(e)) from e
        id_giro = nuovo_id(kit.name, imp)
        giro = _in_corso["giro"] = Giro(kit, imp, id_giro, False, req.richiesta)
        if req.percorso:
            giro.formato = req.formato.strip()
            percorsi.registra(req.percorso, id_giro, giro.formato)
        _in_corso["id"] = id_giro
    except Exception:
        _in_corso.update(id=None, giro=None)
        _lucchetto.release()
        raise

    def lavora():
        try:
            giro.esegui()
            if automatico:
                _concludi_rinnovo(precedente, kit, id_giro)
        finally:
            _in_corso.update(id=None, giro=None)
            _lucchetto.release()
            _prossimo_aggiornamento()

    threading.Thread(target=lavora, daemon=True, name=f"giro-{id_giro}").start()
    return {"id": id_giro}


@app.post("/api/giri/{id_giro}/ferma")
def ferma_giro(id_giro: str):
    """Asks the run to stop: it happens at the next line of the log, not halfway through an answer of the model."""
    if _in_corso["id"] != id_giro or not _in_corso["giro"]:
        raise HTTPException(409, "This run is not in progress.")
    _in_corso["giro"].diario.ferma.set()
    return {"ok": True}


@app.get("/api/giri/{id_giro}")
def dettaglio_giro(id_giro: str, dopo: int = 0):
    """Summary of the run, and the events of the log from number `dopo` onwards (for the progress)."""
    d = _cartella_giro(id_giro)
    righe = (d / "events.jsonl").read_text(encoding="utf-8").splitlines() if (d / "events.jsonl").exists() else []
    eventi = [json.loads(r) for r in righe[dopo:] if r.strip()]
    progetto = _leggi_json(d / "progetto.json")
    sintesi = None
    if progetto:
        sintesi = {"esperienza": progetto["esperienza"], "missioni": progetto["missioni"],
                   "pezzi": progetto["pezzi_di_sapere"],
                   "prove": [{"id": p["id"], "regola": p["regola"], "pezzo": p["pezzo"], "missione": p.get("missione")} for p in progetto["prove"]]}
    return {"riepilogo": _leggi_json(d / "riepilogo.json", {}), "eventi": eventi, "prossimo": len(righe),
            "progetto": sintesi, "ha_app": (d / "app" / "index.html").exists(), "ha_rapporto": (d / "rapporto.html").exists()}


@app.get("/")
def radice():
    return RedirectResponse("/app/")


app.mount("/runs", StaticFiles(directory=CARTELLA_RUNS), name="runs")
app.mount("/app", StaticFiles(directory=CARTELLA_FRONTEND, html=True), name="frontend")
