"""The fake model: a small server that answers like Anthropic's /v1/messages.

It is there to test the WHOLE harness (SDK included, tool runner too) without spending a cent.
It is not intelligent: it plays a script for the "wholesaler" kit, recognising the role from the label at the
start of the system prompt ([DESIGNER], [BUILDER], [TRIAGE]).

The script contains a mistake on purpose: the first version of the app looks at the stock on hand instead of the
available quantity (the very mistake the training has to teach). So the whole cycle can be seen:
failed test → triage → fix → passed test.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import re
import threading
import time
import uuid
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import JSONResponse

COPIONE = Path(__file__).resolve().parent / "copione"
KIT_REGISTRATO = "wholesaler"   # the only kit with recorded answers
BUG = "const dispo = art.disponibile; /*AVAILABILITY-CHECK*/"
BUG_V1 = "const dispo = art.giacenza; /*AVAILABILITY-CHECK*/"

router = APIRouter()


def _token(x) -> int:
    """Estimate: four characters per token; a screenshot is worth about 1,500, not its bytes."""
    testo, foto = re.subn(r'"data": "[A-Za-z0-9+/=]+"', "", json.dumps(x, ensure_ascii=False))
    return max(1, len(testo) // 4 + 1500 * foto)


def _risposta(corpo: dict, contenuto: list, stop: str) -> dict:
    return {
        "id": "msg_finto_" + uuid.uuid4().hex[:16], "type": "message", "role": "assistant",
        "model": corpo.get("model", "finto"), "content": contenuto, "stop_reason": stop, "stop_sequence": None,
        "usage": {"input_tokens": _token(corpo.get("messages", [])) + _token(corpo.get("system", "")),
                  "output_tokens": _token(contenuto), "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0},
    }


def _testo_sistema(corpo: dict) -> str:
    s = corpo.get("system", "")
    return s if isinstance(s, str) else " ".join(b.get("text", "") for b in s)


def _primo_testo_utente(corpo: dict) -> str:
    m = corpo["messages"][0]["content"]
    return m if isinstance(m, str) else " ".join(b.get("text", "") for b in m if b.get("type") == "text")


def _app(consegna: str) -> str:
    """Three versions of the app: the first with the mistake, the fixed one, the one with a touch-up to its look."""
    sorgente = (COPIONE / "app_gx.html").read_text(encoding="utf-8")
    if consegna.startswith("CORRECTION"):
        return sorgente
    if consegna.startswith("POLISH"):
        return sorgente.replace("</head>", "<style>/* polish */ .tai-panel{padding:22px}</style>\n</head>")
    return sorgente.replace(BUG, BUG_V1)


# The conversations of the threads, by answer id. The SDK's tool runner uses threads:
# the first request creates the thread (everything: system, tools, messages), the next ones only send
# the new messages with {"type": "continue", "previous_message_id": ...}. Here we imitate it.
_THREAD: dict[str, dict] = {}


@router.post("/v1/messages")
async def messaggi(request: Request):
    corpo = await request.json()
    await asyncio.sleep(0.6)   # a little wait, so that progress can be seen in the frontend
    th = corpo.get("thread")
    if isinstance(th, dict) and th.get("type") == "continue":
        prec = _THREAD.get(th.get("previous_message_id", ""))
        if prec is None:
            return JSONResponse(status_code=404, content={"type": "error", "error": {
                "type": "not_found_error", "message": "thread not found", "details": {"error_code": "thread_not_found"}}})
        nuovi = corpo["messages"]
        corpo = {**prec["corpo"], **{k: v for k, v in corpo.items() if k != "messages"},
                 "messages": prec["corpo"]["messages"] + [{"role": "assistant", "content": prec["risposta"]["content"]}] + nuovi}
    risposta = _rispondi(corpo)
    if isinstance(th, dict):
        _THREAD[risposta["id"]] = {"corpo": corpo, "risposta": risposta}
    return risposta


def _rispondi(corpo: dict) -> dict:
    sistema = _testo_sistema(corpo)

    if "[DESIGNER]" in sistema:
        progetto = (COPIONE / "progetto_wholesaler.json").read_text(encoding="utf-8")
        return _risposta(corpo, [{"type": "text", "text": progetto}], "end_turn")

    if "[POLISHER]" in sistema:
        return _risposta(corpo, [{"type": "text", "text": json.dumps({
            "giudizio": "Tidy, but the boxes are tight.",
            "interventi": [{"dove": "Boxes", "problema": "The text almost touches the edge.",
                            "cosa_fare": "22 px of inner space in .tai-panel."}]}, ensure_ascii=False)}], "end_turn")

    if "[CHECKER]" in sistema:
        richiesta = json.loads(_primo_testo_utente(corpo))
        # The script only knows the original brief, never a customised request.
        materiale = richiesta["materiale"]
        # The personal request is assessed separately; for the reference kit it keeps
        # the hash of the sources and the brief the script was written on.
        brief_raw, fonti = materiale.removeprefix("<brief>\n").split("\n</brief>", 1)
        brief_base = json.loads(brief_raw)
        brief_base.pop("richiesta_autore", None)
        base = "<brief>\n" + json.dumps(brief_base, ensure_ascii=False, indent=2) + "\n</brief>" + fonti
        kit_noto = hashlib.sha256(base.encode()).hexdigest() == "44a3c13a5b6f3fad2f6e5d20ce10a118528ca66c007a190717e76ed4c76672b4"
        riscontri = {
            "per_chi": ("The missions guide a new person in the sales office.", []),
            "obiettivo": ("The missions require checking the customer, entering the lines and handling the exceptions.", ["P21", "P24", "P27"]),
            "errori_da_allenare.1": ("The quantity requested is higher than the available one, and the player has to choose the delivery agreed.", ["P05", "P25"]),
            "errori_da_allenare.2": ("The warehouse ignores the urgency written in the notes.", ["P11"]),
            "errori_da_allenare.3": ("Two partial orders trigger a warning; the mission requires the whole order and telling Paola.", ["P33", "P34"]),
            "errori_da_allenare.4": ("The line without authorisation is refused.", ["P13", "P14"]),
            "note": ("The app uses the made-up customers of the kit.", []),
        }
        lacune = {
            "tempo": "Organise the missions in five twenty-minute sessions.",
            "misura": "Plan how to record Giulia's corrections in the second week.",
        }
        righe = []
        for punto in richiesta["punti"]:
            pid = punto["id"]
            noto = kit_noto and not pid.startswith("richiesta_autore")
            testo, prove = riscontri.get(pid, ("The game does not fully show this.", []))
            righe.append({"id": pid, "centrato": noto and pid in riscontri,
                          "riscontro": testo if noto else "Request outside the demo script.",
                          "prove": prove if noto else [], "da_migliorare": lacune.get(pid, "") if noto
                          else "Check this request with the real model."})
        return _risposta(corpo, [{"type": "text", "text": json.dumps({"punti": righe})}], "end_turn")

    if "[TRIAGE]" in sistema:
        fallite = json.loads(_primo_testo_utente(corpo).split("<prove_fallite>")[1].split("</prove_fallite>")[0])
        verdetti = []
        for f in fallite:
            pid = (f.get("prova") or {}).get("id", "?")
            if "covered" in f.get("cosa_si_vede", ""):
                verdetti.append({"id": pid, "colpa": "app",
                                 "spiegazione": "The button is there but another element covers it: the click does not reach it.",
                                 "correzione": "Move or close the element that covers the button, so that it can be clicked."})
                continue
            verdetti.append({"id": pid, "colpa": "app",
                             "spiegazione": "The training compared the quantity with the stock on hand, that is, everything in the warehouse, instead of with the available quantity.",
                             "correzione": "In the check on the line quantity use art.disponibile instead of art.giacenza, so that the warning about insufficient availability appears."})
        return _risposta(corpo, [{"type": "text", "text": json.dumps({"verdetti": verdetti}, ensure_ascii=False)}], "end_turn")

    if "[BUILDER]" in sistema:
        ultimo = corpo["messages"][-1]
        ha_risultati = isinstance(ultimo["content"], list) and any(b.get("type") == "tool_result" for b in ultimo["content"])
        consegna = _primo_testo_utente(corpo)
        correzione = consegna.startswith(("CORRECTION", "POLISH"))
        if ha_risultati:
            n_passi = sum(1 for m in corpo["messages"] if m["role"] == "assistant")
            if correzione and n_passi == 1:
                # After reading the file, it writes it again, fixed.
                return _risposta(corpo, [
                    {"type": "text", "text": "I read the file and found the spot. I am writing it again."},
                    {"type": "tool_use", "id": "toolu_" + uuid.uuid4().hex[:12], "name": "write_file",
                     "input": {"path": "index.html", "content": _app(consegna)}}], "tool_use")
            return _risposta(corpo, [{"type": "text", "text": "Done: the app is in the folder, with the data-testids and the state of the contract."}], "end_turn")
        if correzione:
            return _risposta(corpo, [{"type": "tool_use", "id": "toolu_" + uuid.uuid4().hex[:12], "name": "read_file",
                                      "input": {"path": "index.html"}}], "tool_use")
        return _risposta(corpo, [
            {"type": "text", "text": "I am writing the simulator in a single file, index.html."},
            {"type": "tool_use", "id": "toolu_" + uuid.uuid4().hex[:12], "name": "write_file",
             "input": {"path": "index.html", "content": _app(consegna)}}], "tool_use")

    return _risposta(corpo, [{"type": "text", "text": "I am the fake model: I do not know this role."}], "end_turn")


def crea_app() -> FastAPI:
    app = FastAPI(title="Fake model")
    app.include_router(router)
    return app


_avviato = False


def avvia_in_background(porta: int = 8799):
    """For the terminal command: starts the fake model in a thread, if it is not already running."""
    global _avviato
    if _avviato:
        return
    import socket

    import uvicorn
    with socket.socket() as s:
        if s.connect_ex(("127.0.0.1", porta)) == 0:
            _avviato = True
            return
    server = uvicorn.Server(uvicorn.Config(crea_app(), host="127.0.0.1", port=porta, log_level="warning"))
    threading.Thread(target=server.run, daemon=True).start()
    for _ in range(50):
        time.sleep(0.1)
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", porta)) == 0:
                _avviato = True
                return
    raise RuntimeError("The fake model did not start")
