"""The models used through a Claude subscription, by way of `claude -p` (Claude Code without a window).

This is for people running the harness on their own Mac with their own account: it uses up the plan's limits.
A product used by others must go through the API: Anthropic does not allow serving third-party users with
the credentials of a subscription.

Here Claude Code runs the tool loop. It only gets the file tools, confined to the app's folder, and everything
else is switched off (CLAUDE.md, plugins, MCP, terminal).
"""
from __future__ import annotations

import json
import os
import subprocess
import tempfile
import threading
from pathlib import Path

from . import prompts

MINUTI_MASSIMI = 20


def _ambiente() -> dict:
    """Without the API variables: if they were there, `claude` would use them and it would be paid by the token."""
    return {k: v for k, v in os.environ.items() if not k.startswith("ANTHROPIC_") and k != "CLAUDECODE"}


def collegato(comando: str = "claude") -> bool:
    try:
        r = subprocess.run([comando, "auth", "status"], capture_output=True, text=True, timeout=15, env=_ambiente())
        s = json.loads(r.stdout)
        return bool(s.get("loggedIn")) and (s.get("authMethod") == "claude.ai" or
                (s.get("authMethod") == "oauth_token" and s.get("apiProvider") == "firstParty"))
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return False


def _esegui(llm, fase: str, modello: str, ruolo: str, testo: str, sforzo: str, strumenti: str, dove: Path,
            *extra: str) -> dict:
    comando = [llm.imp.comando_claude, "-p", "--model", modello, "--effort", sforzo, "--system-prompt", ruolo,
               "--tools", strumenti, "--safe-mode", "--restricted", "--permission-mode", "acceptEdits",
               "--permission-prompts", "none", "--no-session-persistence",
               "--output-format", "stream-json", "--verbose", *extra]
    finale = None
    with tempfile.TemporaryFile("w+", encoding="utf-8") as errori:
        proc = subprocess.Popen(comando, cwd=dove, env=_ambiente(), text=True, encoding="utf-8",
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errori)
        sveglia = threading.Timer(MINUTI_MASSIMI * 60, proc.kill)
        sveglia.start()
        try:
            proc.stdin.write(testo)
            proc.stdin.close()
            for riga in proc.stdout:            # one line of JSON for everything that happens
                try:
                    ev = json.loads(riga)
                except ValueError:
                    continue
                if ev.get("type") == "result":
                    finale = ev
                elif ev.get("type") == "assistant":
                    for b in ev["message"]["content"]:
                        if b.get("type") == "tool_use" and b["name"] in ("Read", "Write", "Edit"):
                            file = Path(b["input"].get("file_path", "?")).name
                            llm.diario.scrivi(fase, "file", f"{b['name']} {file}")
            proc.wait()
        finally:
            sveglia.cancel()
            if proc.poll() is None:
                proc.kill()
        errori.seek(0)
        coda = errori.read()[-300:]
    if finale is None:
        raise RuntimeError(f"`claude -p` closed without an answer. {coda}")
    for nome, u in (finale.get("modelUsage") or {}).items():
        llm.registra(fase, nome, u.get("inputTokens", 0), u.get("outputTokens", 0),
                     u.get("cacheReadInputTokens", 0), u.get("cacheCreationInputTokens", 0))
    if finale.get("is_error") or finale.get("subtype") != "success":
        raise RuntimeError(f"`claude -p`: {finale.get('result') or finale.get('subtype')}")
    return finale


def chiedi(llm, fase: str, ruolo: str, testo: str, schema: dict, sforzo: str, immagini: list[Path]) -> dict:
    with tempfile.TemporaryDirectory() as vuota:
        dove = immagini[0].parent if immagini else Path(vuota)
        if immagini:
            testo += "\n\nBefore answering, open these screenshots with Read: " + ", ".join(p.name for p in immagini)
        fine = _esegui(llm, fase, llm.imp.progettista, ruolo, testo, sforzo, "Read" if immagini else "", dove,
                       "--json-schema", json.dumps(schema))
    if not isinstance(fine.get("structured_output"), dict):
        raise RuntimeError(f"Answer without JSON in {fase}")
    return fine["structured_output"]


def costruisci(llm, fase: str, richiesta: str, cartella) -> str:
    fine = _esegui(llm, fase, llm.imp.costruttore, prompts.COSTRUTTORE, richiesta, llm.imp.sforzo_costruttore,
                   "Read,Write,Edit,Glob", cartella.radice)
    cartella.metti_kit_fisso()      # if it touched it, put it back as it was
    llm.controlla_tetto()
    return fine.get("result") or ""
