"""Harness settings: models, prices, limits.

Everything you may want to change between one run and the next is here, so the rest of the code has no magic
numbers.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

RADICE = Path(__file__).resolve().parents[2]          # ~/Projects/training-ai
CARTELLA_RUNS = RADICE / "runs"
CARTELLA_CACHE = RADICE / ".cache" / "risposte"
CARTELLA_RUNTIME = Path(__file__).resolve().parent / "runtime"

# Prices in dollars per million tokens (Anthropic price list, December 2026).
# input, output, reading from the cache. Writing to the cache costs 1.25 times the input.
PREZZI = {
    "claude-sonnet-5-5": {"input": 2.00, "output": 10.00, "cache_lettura": 0.10},
    # Haiku 5.5 has two bands: up to 100,000 prompt tokens, and above.
    "claude-haiku-5-5": {"input": 0.10, "output": 0.50, "cache_lettura": 0.01,
                          "soglia": 100_000, "input_oltre": 0.50, "output_oltre": 2.50},
}


@dataclass
class Impostazioni:
    # Who does what. Changing model means changing one line.
    progettista: str = "claude-sonnet-5-5"     # reads the sources, writes specification and tests, sorts the mistakes
    costruttore: str = "claude-haiku-5-5"      # writes the app's code and fixes it

    # How much they reason. Sonnet 5.5 starts from "high", Haiku 5.5 from "medium": they are set here.
    sforzo_progettista: str = "medium"
    sforzo_costruttore: str = "medium"

    # Where the models come from:
    #   "finto"        local fake model, free, plays a script
    #   "abbonamento"  `claude -p` with the Claude account of whoever starts the run: uses up the plan's limits
    #   "api"          Anthropic API, paid by the token
    modalita: str = "finto"
    url_finto: str = "http://127.0.0.1:8799"   # where the fake model answers

    comando_claude: str = "claude"             # the CLI used in subscription mode

    tetto_giro_usd: float = 0.70               # above this spending the run stops (with the subscription: equivalent value)
    max_correzioni: int = 2                    # rounds of fixes after the first build
    max_passi_costruzione: int = 14            # calls to the model in one building round
    max_token_costruttore: int = 16_000
    max_token_progettista: int = 16_000

    rifinitura: bool = True                    # after the tests, the designer looks at the app again for its look

    riusa_risposte: bool = True                # in api mode, an identical request is not paid for twice
    fallback_server: bool = True               # Sonnet: if it refuses, the server tries again with another model
