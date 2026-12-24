"""The builder (Haiku): an agent that writes the app's files.

The loop is the SDK's tool runner: the model asks for a tool, the SDK runs it and sends back the result, until
the model says it has finished. We only provide the three functions below. There is no terminal: the generated
code only runs in the tests' browser.
"""
from __future__ import annotations

import shutil
from pathlib import Path

from anthropic import beta_tool

from . import prompts
from .config import CARTELLA_RUNTIME

ESTENSIONI = {".html", ".js", ".css", ".json", ".svg", ".txt", ".md"}
KIT_FISSO = ("tai-kit.js", "tai-kit.css")
MAX_BYTE = 400_000


class Cartella:
    """The app's folder: the builder cannot read or write anywhere else."""

    def __init__(self, radice: Path, registro):
        self.radice = radice.resolve()
        self.registro = registro        # function called at every write, for the log
        self.radice.mkdir(parents=True, exist_ok=True)
        self.metti_kit_fisso()

    def metti_kit_fisso(self):
        for f in KIT_FISSO:
            shutil.copy(CARTELLA_RUNTIME / f, self.radice / f)

    def _percorso(self, rel: str) -> Path:
        p = (self.radice / rel).resolve()
        if self.radice not in p.parents:
            raise ValueError(f"path outside the app's folder: {rel}")
        if p.suffix.lower() not in ESTENSIONI:
            raise ValueError(f"extension not allowed: {p.suffix or '(none)'}")
        return p

    def elenca(self) -> str:
        return "\n".join(f"{p.relative_to(self.radice)}  ({p.stat().st_size} bytes)"
                         for p in sorted(self.radice.rglob("*")) if p.is_file())

    def leggi(self, path: str) -> str:
        return self._percorso(path).read_text(encoding="utf-8")

    def scrivi(self, path: str, content: str) -> str:
        p = self._percorso(path)
        if p.name in KIT_FISSO:
            raise ValueError("tai-kit.js and tai-kit.css are part of the fixed kit: they are not rewritten")
        if len(content.encode()) > MAX_BYTE:
            raise ValueError("file too large: split it into more files")
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
        self.registro(f"wrote {path} ({len(content.splitlines())} lines)")
        return f"Written {path}: {len(content)} characters."


def _strumenti(cartella: Cartella) -> list:
    """The SDK works out the schema of every tool from its signature and description."""
    def prova(funzione, *argomenti) -> str:
        try:
            return funzione(*argomenti)
        except (OSError, ValueError) as e:      # the error goes back to the model, which can put it right
            return f"Error: {e}"

    @beta_tool
    def list_files() -> str:
        """Lists the files in the app's folder, with their size."""
        return cartella.elenca()

    @beta_tool
    def read_file(path: str) -> str:
        """Reads a file in the app's folder.

        Args:
            path: Relative path, e.g. index.html
        """
        return prova(cartella.leggi, path)

    @beta_tool
    def write_file(path: str, content: str) -> str:
        """Writes (or overwrites) a whole file in the app's folder.

        Args:
            path: Relative path, e.g. index.html or app.js
            content: The complete content of the file
        """
        return prova(cartella.scrivi, path, content)

    return [list_files, read_file, write_file]


def costruisci(llm, fase: str, richiesta: str, cartella: Cartella) -> str:
    imp = llm.imp
    runner = llm.client.beta.messages.tool_runner(
        model=imp.costruttore,
        max_tokens=imp.max_token_costruttore,
        system=prompts.COSTRUTTORE,
        tools=_strumenti(cartella),
        output_config={"effort": imp.sforzo_costruttore},
        messages=[{"role": "user", "content": richiesta}],
        max_iterations=imp.max_passi_costruzione,
    )
    testo = ""
    for messaggio in runner:                    # every turn of the loop is an answer from the model
        llm.registra_messaggio(fase, messaggio)
        llm.controlla_tetto()
        testo = "".join(b.text for b in messaggio.content if b.type == "text")
    return testo
