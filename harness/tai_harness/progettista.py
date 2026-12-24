"""The designer (Sonnet): all the jobs that need judgement, one per function.

    progetta    (design)  reads the kit and writes specification, missions and tests
    smista      (triage)  for every failed test decides whether the app or the test is wrong
    rifinisci   (polish)  looks at the screenshots and asks for at most 6 touch-ups to the look
    verifica    (check)   compares the finished game with every point of the brief

Every function is a JSON schema plus a call to llm.chiedi.
"""
from __future__ import annotations

import json
from pathlib import Path

from . import prompts
from .kit import Kit
from .llm import LLM


def _oggetto(**campi) -> dict:
    """In structured outputs every object wants all its fields required and no extra ones."""
    return {"type": "object", "properties": campi, "required": list(campi), "additionalProperties": False}


def _lista(elemento: dict) -> dict:
    return {"type": "array", "items": elemento}


def _scelta(*valori: str) -> dict:
    return {"type": "string", "enum": list(valori)}


def _json(dati) -> str:
    return json.dumps(dati, ensure_ascii=False)


S, B = {"type": "string"}, {"type": "boolean"}

# ---------------------------------------------------------------------- design
PROGETTO = _oggetto(
    esperienza=_oggetto(formato=_scelta("simulator", "game", "scenario", "mixed"),
                        titolo=S, perche=S, durata_minuti={"type": "integer"}),
    pezzi_di_sapere=_lista(_oggetto(id=S, nome=S, testo=S, fonte=S, citazione=S)),
    missioni=_lista(_oggetto(id=S, titolo=S, consegna=S, pezzi=_lista(S))),
    interfaccia=_oggetto(testid=_lista(_oggetto(id=S, cosa=S)), stato=_lista(_oggetto(percorso=S, cosa=S))),
    specifica=S,
    prove=_lista(_oggetto(
        id=S, regola=S, pezzo=S, missione=S,
        passi=_lista(_oggetto(azione=_scelta("apri", "click", "compila", "scegli", "spunta", "premi", "attendi"),
                              testid=S, valore=S)),
        attese=_lista(_oggetto(tipo=_scelta("stato", "testo", "visibile", "nascosto", "evento"),
                               testid=S, percorso=S, valore=S)))),
)


def progetta(kit: Kit, llm: LLM) -> dict:
    punti = competenze(kit.brief, llm)
    materiale = kit.come_testo() + "\nSkills and constraints to cover one by one\n" + _json(punti)
    progetto = llm.chiedi("progettazione", prompts.PROGETTISTA, materiale, PROGETTO, llm.imp.sforzo_progettista)
    progetto["_punti"] = punti
    return _controlla(progetto, kit)


def _controlla(progetto, kit):
    progetto["_problemi_contratto"] = _problemi_contratto(progetto)
    fonti = _senza_segni(" ".join(f.testo for f in kit.fonti))
    for x in progetto["pezzi_di_sapere"]:      # the sentence quoted must really exist in the sources
        x["citazione_trovata"] = bool(x.get("citazione")) and _senza_segni(x["citazione"]) in fonti
    for campo in ("prove", "missioni", "pezzi_di_sapere"):
        ids = [r["id"] for r in progetto[campo]]
        if not ids or len(ids) != len(set(ids)) or any(not x.strip() for x in ids):
            raise ValueError(f"Empty list or invalid ids in {campo}")
    return progetto


def _senza_segni(testo: str) -> str:
    """To compare quotations: without the asterisks of Markdown and the line breaks."""
    return " ".join(testo.replace("*", "").split()).lower()


def _problemi_contratto(p: dict) -> list[str]:
    """What the schema does not guarantee: do the tests only use names the builder knows?"""
    ids = {t["id"] for t in p["interfaccia"]["testid"]} | {"tai-spiega", "tai-spiega-chiudi"}
    pezzi = {x["id"] for x in p["pezzi_di_sapere"]}
    problemi = []
    for pr in p["prove"]:
        usati = [x["testid"] for x in pr["passi"] if x["azione"] not in ("apri", "attendi")]
        usati += [a["testid"] for a in pr["attese"] if a["tipo"] in ("testo", "visibile", "nascosto")]
        problemi += [f"{pr['id']}: testid “{t}” is not in the contract" for t in usati if t not in ids]
        if pr["pezzo"] and pr["pezzo"] not in pezzi:
            problemi.append(f"{pr['id']}: piece of knowledge “{pr['pezzo']}” does not exist")
    return problemi


# ---------------------------------------------------------------------- triage
VERDETTI = _oggetto(verdetti=_lista(_oggetto(id=S, colpa=_scelta("app", "prova"), spiegazione=S, correzione=S)))


def smista(fallite: list[dict], progetto: dict, kit: Kit, llm: LLM) -> list[dict]:
    """The tests were written by a model too: a wrong test must not cause a right app to be "fixed"."""
    prove = {p["id"]: p for p in progetto["prove"]}
    dettagli = [{"prova": prove.get(f["id"]), "dove_fallisce": f["dove"], "cosa_si_vede": f["visto"],
                 "errori_console": f["errori_console"]} for f in fallite]
    testo = (f"<specifica>\n{progetto['specifica']}\n</specifica>\n"
             f"<interfaccia>\n{_json(progetto['interfaccia'])}\n</interfaccia>\n"
             f"<fonti>\n{kit.come_testo()}\n</fonti>\n"
             f"<prove_fallite>\n{_json(dettagli)}\n</prove_fallite>")
    return llm.chiedi("smistamento", prompts.SMISTATORE, testo, VERDETTI, "low")["verdetti"]


# ---------------------------------------------------------------------- polish
RITOCCHI = _oggetto(giudizio=S, interventi=_lista(_oggetto(dove=S, problema=S, cosa_fare=S)))


def rifinisci(progetto: dict, app: Path, foto: list[Path], llm: LLM) -> dict:
    testo = (f"<specifica>\n{progetto['specifica']}\n</specifica>\n"
             f"<codice>\n{_json(_codice(app))}\n</codice>")
    return llm.chiedi("rifinitura", prompts.RIFINITORE, testo, RITOCCHI, immagini=foto)


def _codice(app: Path) -> dict:
    return {str(f.relative_to(app)): f.read_text(encoding="utf-8")
            for f in sorted(app.rglob("*")) if f.suffix.lower() in (".html", ".js", ".css", ".json")}


# ---------------------------------------------------------------------- check against the brief
PUNTI = _oggetto(punti=_lista(_oggetto(id=S, centrato=B, riscontro=S, prove=_lista(S), da_migliorare=S)))


def _punti_brief(brief: dict) -> list[dict]:
    punti = []
    for chiave, valore in brief.items():
        if chiave in ("azienda", "titolo") or not valore:
            continue
        if chiave == "richiesta_autore":
            valore = [r.strip() for r in str(valore).splitlines() if r.strip()]
        valori = valore if isinstance(valore, list) else [valore]
        for i, testo in enumerate(valori, 1):
            punti.append({"id": f"{chiave}.{i}" if isinstance(valore, list) else chiave, "testo": str(testo),
                          "richiede_prova": chiave in ("obiettivo", "errori_da_allenare", "richiesta_autore")})
    return punti


def verifica(kit: Kit, progetto: dict, app: Path, esito: dict, sospese: list[dict], llm: LLM) -> dict:
    """The judgement is the model's, but a point only counts if the tests it cites really passed."""
    punti = [dict(p) for p in progetto.get("_punti", _punti_brief(kit.brief))]
    richiesta = {"materiale": kit.come_testo(), "punti": punti, "app": _codice(app),
                 "prove": progetto["prove"], "ultimo_giro": esito, "sospese": sospese}
    righe = llm.chiedi("verifica", prompts.VERIFICATORE, _json(richiesta), PUNTI)["punti"]

    valide = {p["id"] for p in progetto["prove"] if any(x.get("azione") in ("click", "spunta", "premi", "scegli", "compila") for x in p["passi"]) and p["attese"]}
    superate = {p["id"] for p in esito["prove"] if p["ok"] and not p["errori_console"]} & valide
    superate -= {s["id"] for s in sospese}
    for punto in punti:
        candidati = [r for r in righe if r["id"] == punto["id"]]
        if len(candidati) != 1:
            punto.update(centrato=False, riscontro="Assessment missing or duplicated.", prove=[],
                         da_migliorare="Check this point again.")
            continue
        r = candidati[0]
        citate = set(r["prove"])
        evidenza = citate <= superate and (bool(citate) or not punto["richiede_prova"])
        punto.update(centrato=bool(r["centrato"] and evidenza and r["riscontro"].strip()), riscontro=r["riscontro"],
                     prove=r["prove"],
                     da_migliorare=r["da_migliorare"] or ("" if evidenza else "A relevant test that passed is needed."))

    motivi = list(progetto["_problemi_contratto"])
    for x in progetto.get("pezzi_di_sapere", []):
        if not x.get("citazione_trovata"):
            motivi.append(f"{x['id']} • Sentence not found in the sources.")
        if not any(t["id"] in superate and t["pezzo"] == x["id"] for t in progetto["prove"]):
            motivi.append(f"{x['id']} • Rule without tests that passed.")
    for m in progetto.get("missioni", []):
        valori = {a["valore"].lower() for t in progetto["prove"] if t["id"] in superate
                  for a in t["attese"] if a["tipo"] == "stato" and a["percorso"] == f"missioni.{m['id']}.fatta"}
        if not {"true", "false"} <= valori:
            motivi.append(f"{m['id']} • It needs a test of success and one of a mistake.")
    if not esito["apertura"]["ok"]:
        motivi.append("The app shows errors when it opens.")
    if not valide or len(superate) != len(progetto["prove"]):
        motivi.append("Some tests are missing, suspended or failed.")
    if not punti or not all(p["centrato"] for p in punti):
        motivi.append("Points still open in the brief, to be reviewed.")
    return {"assegnabile": not motivi, "punti": punti, "motivi": motivi}

def competenze(brief: dict, llm: LLM) -> list[dict]:
    """Freezes the requirements before seeing code or tests. Keeps the original too."""
    punti = _punti_brief(brief)
    if llm.imp.modalita == "finto":
        return punti
    richiesti = [x for x in punti if x["richiede_prova"]]
    schema = _oggetto(origini=_lista(_oggetto(id=S, azioni=_lista(S))))
    righe = llm.chiedi("progettazione", prompts.COMPETENZE, _json(richiesti), schema, "low")["origini"]
    espansi = []
    for p in punti:
        if not p["richiede_prova"]:
            espansi.append(p)
            continue
        gruppi = [r["azioni"] for r in righe if r["id"] == p["id"]]
        if len(gruppi) != 1 or not gruppi[0] or not all(a.strip() for a in gruppi[0]):
            raise ValueError(f"Incomplete breakdown for {p['id']}")
        for i, azione in enumerate(dict.fromkeys(gruppi[0]), 1):
            espansi.append({**p, "originale": p["testo"], "id": f"{p['id']}.{i}", "testo": azione})
    return espansi


def integra(kit, progetto, verifica, llm):
    campi = PROGETTO["properties"]
    schema = _oggetto(**{k: v for k, v in campi.items() if k != "esperienza"})
    dati = {"materiale": kit.come_testo(), "progetto": progetto, "verifica": verifica}
    extra = llm.chiedi("correzione", prompts.INTEGRA, _json(dati), schema)
    nuovo = {**progetto, "specifica": progetto["specifica"] + "\n\nPriority additions\n" + extra["specifica"]}
    def unisci(a, b, chiave="id"):
        ids = {x[chiave] for x in a}
        return a + [x for x in b if x[chiave] not in ids]
    for k in ("missioni", "pezzi_di_sapere", "prove"):
        nuovo[k] = unisci(progetto[k], extra[k])
    nuovo["interfaccia"] = {k: unisci(progetto["interfaccia"][k], extra["interfaccia"][k], nome)
                             for k, nome in (("testid", "id"), ("stato", "percorso"))}
    return _controlla(nuovo, kit)
