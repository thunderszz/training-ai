"""The log of a run: everything that happens is one line of events.jsonl.

The backend reads the file back to show progress in the frontend.
"""
from __future__ import annotations

import json
import threading
import time
from pathlib import Path


class Fermato(Exception):
    """Whoever is using the app asked to stop the run."""


class Diario:
    def __init__(self, cartella: Path, stampa: bool = False):
        self.file = cartella / "events.jsonl"
        self.stampa = stampa
        self.inizio = time.time()
        self.ferma = threading.Event()   # set from outside; the run stops at the next line of the log

    def scrivi(self, fase: str, tipo: str, testo: str, **dati):
        if self.ferma.is_set():
            raise Fermato("Stopped by hand")
        ev = {"t": round(self.secondi(), 2), "fase": fase, "tipo": tipo, "testo": testo, **dati}
        with self.file.open("a", encoding="utf-8") as f:
            f.write(json.dumps(ev, ensure_ascii=False) + "\n")
        if self.stampa:
            print(f"[{ev['t']:7.2f}s] {fase:<13} {testo}")

    def secondi(self) -> float:
        return round(time.time() - self.inizio, 1)
