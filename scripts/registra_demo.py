"""Copies finished trainings into web/public/demo/, so the frontend can play them without a backend too.

    .venv/bin/python scripts/registra_demo.py                  # the 3D game and the last run of the engine
    .venv/bin/python scripts/registra_demo.py <run-id> [...]   # the ones chosen, in this order

Then: npm run build, from the web/ folder.
"""
import json
import shutil
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RADICE / "harness"))
from tai_harness.kit import elenca_kit  # noqa: E402

runs = RADICE / "runs"


def leggi(p: Path) -> dict:
    return json.loads(p.read_text(encoding="utf-8"))


finiti = [d for d in sorted(runs.iterdir()) if (d / "riepilogo.json").exists() and leggi(d / "riepilogo.json").get("stato") == "finito"]
suoi = [d for d in finiti if d.name.endswith("-opus")]
giri = [runs / n for n in sys.argv[1:]] or suoi[-1:] + [d for d in finiti if d not in suoi][-1:]

demo = RADICE / "web" / "public" / "demo"
if demo.exists():
    shutil.rmtree(demo)
kit = {k["nome"]: k for k in elenca_kit(RADICE / "kits")}


def registra(giro: Path):
    riep, prog = leggi(giro / "riepilogo.json"), leggi(giro / "progetto.json")
    eventi = [json.loads(r) for r in (giro / "events.jsonl").read_text(encoding="utf-8").splitlines() if r.strip()]
    # To keep the demo light, a test that passed always shows the screenshot of the last round.
    ultime = {p["id"]: p for p in riep["giri_prove"][-1]["prove"]}
    righe = [e for e in eventi if e["tipo"] == "prova"] + [p for g in riep["giri_prove"] for p in g["prove"]]
    for r in righe:
        ultima = ultime.get(r.get("prova") or r.get("id"))
        if r["ok"] and ultima:
            r.update({k: ultima.get(k) for k in ("screenshot", "ritaglio", "fuoco")})
    qui = demo / giro.name
    (qui / "prove").mkdir(parents=True)
    shutil.copytree(giro / "app", qui / "app")
    if (giro / "rapporto.html").exists():
        shutil.copy(giro / "rapporto.html", qui / "rapporto.html")
    foto = {r.get(k) for r in righe for k in ("screenshot", "ritaglio")} | {riep["giri_prove"][-1]["apertura"]["screenshot"]}
    for nome in filter(None, foto):
        shutil.copy(giro / "prove" / nome, qui / "prove" / nome)
    (qui / "giro.json").write_text(json.dumps({
        "kit": {**kit[riep["kit"]], "registrato": riep["kit"] == "wholesaler"}, "riepilogo": riep, "eventi": eventi,
        "progetto": {"esperienza": prog["esperienza"], "missioni": prog["missioni"], "pezzi": prog["pezzi_di_sapere"],
                     "prove": [{k: p.get(k) for k in ("id", "regola", "pezzo", "missione")} for p in prog["prove"]]},
    }, ensure_ascii=False), encoding="utf-8")


for g in giri:
    registra(g)
(demo / "elenco.json").write_text(json.dumps({"giri": [g.name for g in giri]}), encoding="utf-8")
print("Demo recorded from", ", ".join(g.name for g in giri))
