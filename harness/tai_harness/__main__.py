"""Terminal command, from the harness/ folder:

    python -m tai_harness ../kits/wholesaler                         # fake model, free
    python -m tai_harness ../kits/wholesaler --modelli abbonamento   # Sonnet and Haiku on your Claude plan
    python -m tai_harness ../kits/wholesaler --modelli api           # Sonnet and Haiku, paid
"""
import argparse
import json
import sys

from .config import Impostazioni
from .llm import manca_per
from .pipeline import genera

ap = argparse.ArgumentParser(prog="tai_harness", description="Creates a training from an onboarding kit.")
ap.add_argument("kit", help="kit folder")
ap.add_argument("--modelli", choices=["finto", "abbonamento", "api"], default="finto")
ap.add_argument("--tetto", type=float, default=Impostazioni.tetto_giro_usd, help="spending cap of the run, in dollars")
ap.add_argument("--correzioni", type=int, default=Impostazioni.max_correzioni)
ap.add_argument("--senza-rifinitura", action="store_true")
a = ap.parse_args()

imp = Impostazioni(modalita=a.modelli, tetto_giro_usd=a.tetto, max_correzioni=a.correzioni,
                   rifinitura=not a.senza_rifinitura)
if manca := manca_per(a.modelli, imp):
    sys.exit(manca)
if a.modelli == "finto":
    from .fake_api import avvia_in_background
    avvia_in_background()
cartella = genera(a.kit, imp, stampa=True)
riep = json.loads((cartella / "riepilogo.json").read_text(encoding="utf-8"))
print(f"\nReport: {cartella / 'rapporto.html'}")
sys.exit(0 if riep["stato"] == "finito" else 1)
