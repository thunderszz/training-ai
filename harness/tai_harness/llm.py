"""The calls to the models, and the count of what is spent.

The rest of the harness only uses two functions:
    LLM.chiedi(...)      a question with a JSON answer (all the designer's jobs)
    LLM.costruisci(...)  an agent that works on the app's files (the builder)

Behind them there are two routes: the Anthropic API (the fake model goes through here too, same SDK) and
the subscription, that is `claude -p` (see abbonamento.py).
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
from pathlib import Path

import anthropic
from anthropic.types.beta import BetaMessage

from . import abbonamento, costruttore
from .config import CARTELLA_CACHE, PREZZI, Impostazioni
from .diario import Diario


class TettoSuperato(Exception):
    """The run has spent more than the cap: it stops and writes the report with what there is."""


class Rifiuto(Exception):
    """The model refused the request (stop_reason == "refusal")."""


def costo(modello: str, inp: int, out: int, cache_letta: int = 0, cache_scritta: int = 0) -> float:
    p = PREZZI.get(modello)
    if p is None:
        return 0.0
    prezzo_in, prezzo_out = p["input"], p["output"]
    if "soglia" in p and inp + cache_letta + cache_scritta > p["soglia"]:
        prezzo_in, prezzo_out = p["input_oltre"], p["output_oltre"]
    return (inp * prezzo_in + out * prezzo_out + cache_letta * p["cache_lettura"] + cache_scritta * prezzo_in * 1.25) / 1e6


class LLM:
    def __init__(self, imp: Impostazioni, diario: Diario):
        self.imp = imp
        self.diario = diario
        self.totale = 0.0
        self.per_fase: dict[str, dict] = {}
        if imp.modalita == "finto":
            # The same SDK, pointed at the local fake model. The key is fake: it never leaves the Mac.
            self.client = anthropic.Anthropic(base_url=imp.url_finto, api_key="finto-locale", max_retries=0)
        elif imp.modalita == "api":
            # Credentials from the environment: the `ant auth login` profile, or ANTHROPIC_API_KEY.
            self.client = anthropic.Anthropic()

    # ------------------------------------------------------------------ counting the spending
    def registra(self, fase: str, modello: str, inp: int, out: int, cache_letta: int = 0,
                 cache_scritta: int = 0, riusata: bool = False):
        usd = 0.0 if riusata else costo(modello, inp, out, cache_letta, cache_scritta)
        letti = inp + cache_letta + cache_scritta
        self.totale = round(self.totale + usd, 6)
        d = self.per_fase.setdefault(fase, {"chiamate": 0, "input": 0, "output": 0, "usd": 0.0})
        d["chiamate"] += 1
        d["input"] += letti
        d["output"] += out
        d["usd"] = round(d["usd"] + usd, 6)
        self.diario.scrivi(fase, "chiamata", f"{modello}: {letti} tokens read, {out} written"
                           + (" (answer reused, free)" if riusata else f", ${usd:.4f}"),
                           modello=modello, usd=usd, totale=self.totale, riusata=riusata)

    def registra_messaggio(self, fase: str, msg: BetaMessage, riusata: bool = False):
        u = msg.usage
        self.registra(fase, msg.model, u.input_tokens or 0, u.output_tokens or 0,
                      u.cache_read_input_tokens or 0, u.cache_creation_input_tokens or 0, riusata)
        if msg.stop_reason == "refusal":
            raise Rifiuto(str(getattr(msg, "stop_details", "") or "the model refused"))

    def controlla_tetto(self):
        if self.totale > self.imp.tetto_giro_usd:
            raise TettoSuperato(f"Spent $ {self.totale:.4f} , cap $ {self.imp.tetto_giro_usd:.2f}")

    # ------------------------------------------------------------------ the two functions
    def chiedi(self, fase: str, ruolo: str, testo: str, schema: dict, sforzo: str = "medium",
               immagini: list[Path] | None = None) -> dict:
        """A question to the designer. The schema is enforced: the answer is always JSON with those fields."""
        self.controlla_tetto()
        if self.imp.modalita == "abbonamento":
            risposta = abbonamento.chiedi(self, fase, ruolo, testo, schema, sforzo, immagini or [])
        else:
            risposta = self._chiedi_api(fase, ruolo, testo, schema, sforzo, immagini or [])
        self.controlla_tetto()
        return risposta

    def costruisci(self, fase: str, richiesta: str, cartella: costruttore.Cartella) -> str:
        """Makes the builder work on the app's files until it says it has finished."""
        self.controlla_tetto()
        strada = abbonamento if self.imp.modalita == "abbonamento" else costruttore
        return (strada.costruisci(self, fase, richiesta, cartella) or "Done.").strip()[:300]

    # ------------------------------------------------------------------ API route
    def _chiedi_api(self, fase, ruolo, testo, schema, sforzo, immagini) -> dict:
        contenuto = [{"type": "image", "source": {"type": "base64", "media_type": "image/png",
                                                  "data": base64.b64encode(p.read_bytes()).decode()}} for p in immagini]
        corpo = dict(
            model=self.imp.progettista, max_tokens=self.imp.max_token_progettista, system=ruolo,
            output_config={"effort": sforzo, "format": {"type": "json_schema", "schema": schema}},
            messages=[{"role": "user", "content": contenuto + [{"type": "text", "text": testo}]}],
        )
        # With the real API, a request identical to a past one is read back from disk: it is not paid for twice.
        riuso = None
        if self.imp.modalita == "api" and self.imp.riusa_risposte:
            impronta = hashlib.sha256(json.dumps(corpo, sort_keys=True).encode()).hexdigest()[:32]
            riuso = CARTELLA_CACHE / f"{impronta}.json"
        if riuso and riuso.exists():
            msg = BetaMessage.model_validate_json(riuso.read_text(encoding="utf-8"))
            self.registra_messaggio(fase, msg, riusata=True)
        else:
            if self.imp.modalita == "api" and self.imp.fallback_server:
                # If Sonnet refuses, the server tries again by itself with the most suitable fallback model.
                corpo.update(betas=["server-side-fallback-2026-07-01"], fallbacks="default")
            msg = self.client.beta.messages.create(**corpo)
            self.registra_messaggio(fase, msg)
            if riuso and msg.stop_reason == "end_turn":
                riuso.parent.mkdir(parents=True, exist_ok=True)
                riuso.write_text(msg.model_dump_json(), encoding="utf-8")
        if msg.stop_reason != "end_turn":
            raise RuntimeError(f"Incomplete answer in {fase} ({msg.stop_reason}): raise max_token_progettista")
        return json.loads(testo_di(msg))


def testo_di(msg: BetaMessage) -> str:
    return "".join(b.text for b in msg.content if b.type == "text")


def credenziali_api() -> bool:
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN")
                or (Path.home() / ".config" / "anthropic").is_dir())


def manca_per(modalita: str, imp: Impostazioni | None = None) -> str:
    """What is missing to use this mode; empty string if it is ready."""
    if modalita == "api" and not credenziali_api():
        return "The API is not connected. Open the Terminal, type “ant auth login” and then reload the page."
    if modalita == "abbonamento" and not abbonamento.collegato((imp or Impostazioni()).comando_claude):
        return "Your subscription is not connected yet. Open the Terminal, type “claude auth login” and then reload the page."
    return ""
