"""Reading an onboarding kit: a brief.json and one or more Markdown files.

The kit is the only place where the domain lives. Nothing here is specific to one company.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

CAMPI_BRIEF = ["azienda", "titolo", "per_chi", "obiettivo", "errori_da_allenare", "tempo", "misura"]


class KitNonValido(Exception):
    pass


@dataclass
class Fonte:
    nome: str        # name of the file, e.g. "gx-notes.md"
    testo: str

    @property
    def titolo(self) -> str:
        """The first heading of the document, if there is one; otherwise the file name."""
        prima = next((r for r in self.testo.splitlines() if r.startswith("#")), "")
        return prima.lstrip("# ").strip() or self.nome


@dataclass
class Kit:
    nome: str
    cartella: Path
    brief: dict
    fonti: list[Fonte]

    def come_testo(self) -> str:
        """The kit as the model reads it: the brief, then every source with its name."""
        parti = ["<brief>", json.dumps(self.brief, ensure_ascii=False, indent=2), "</brief>"]
        for f in self.fonti:
            parti += [f'<fonte nome="{f.nome}">', f.testo.strip(), "</fonte>"]
        edizione = self.cartella / "edizione.json"
        if edizione.exists():
            delta = json.loads(edizione.read_text(encoding="utf-8")).get("differenze")
            if delta:
                parti += ["Changes to practise. Lines with a minus are obsolete.", *delta]
        return "\n".join(parti)


def carica_kit(cartella: str | Path) -> Kit:
    cartella = Path(cartella).resolve()
    if not cartella.is_dir():
        raise KitNonValido(f"The kit folder does not exist: {cartella}")
    brief_path = cartella / "brief.json"
    if not brief_path.exists():
        raise KitNonValido("brief.json is missing")
    try:
        brief = json.loads(brief_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise KitNonValido(f"brief.json is not valid JSON: {e}") from e
    mancano = [c for c in CAMPI_BRIEF if not brief.get(c) and not (c == "errori_da_allenare" and brief.get(c) == [])]
    if mancano:
        raise KitNonValido("The brief is missing: " + ", ".join(mancano))
    fonti = [Fonte(p.name, p.read_text(encoding="utf-8"))
             for p in sorted(cartella.glob("*.md")) if p.name.lower() != "readme.md"]
    if not fonti:
        raise KitNonValido("The kit has no sources (.md)")
    return Kit(cartella.name, cartella, brief, fonti)


def elenca_kit(cartella_kits: str | Path) -> list[dict]:
    """For the backend: the kits available, with the title of the brief."""
    out = []
    for d in sorted(Path(cartella_kits).iterdir()):
        if (d / "brief.json").exists():
            try:
                k = carica_kit(d)
                out.append({"nome": k.nome, "azienda": k.brief["azienda"], "titolo": k.brief["titolo"],
                            "per_chi": k.brief["per_chi"],
                            "obiettivo": k.brief["obiettivo"],
                            "fonti": [{"nome": f.nome, "titolo": f.titolo, "testo": f.testo} for f in k.fonti]})
            except KitNonValido as e:
                out.append({"nome": d.name, "errore": str(e)})
    return out
