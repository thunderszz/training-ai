"""The sample company of the demo: Company Z Systems, made up, with answers, documents, suggestions and results already inside.

It uses the same azienda/ folder as the real data, so it opens only if that is empty. When it is closed nothing is deleted:
the folder moves to .cache/esempi-chiusi/, in case someone has worked in it.
"""
import json
import shutil
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from tai_harness import azienda

PROFILO = {
    "nome": "Company Z Systems",
    "cosa": "Electrical systems for warehouses and shops: we design them, install them and maintain them.",
    "persone": "There are sixty of us between the offices and the workshop. For computers and email ask Nadir, for payments ask Carla.",
    "strumenti": "Management system, Email and calendar, Spreadsheets",
    "errore": "We pay a supplier into the wrong account because an email that looks real asks to change the IBAN.",
    "esempio": "In March the email came from a supplier's real address. We only noticed by phoning them.",
    "finito": True, "saltato": False, "demo": True,
}
PROPOSTE = [
    dict(titolo="Paying only into checked accounts", perche="Practise on emails that ask to change an IBAN: which number to call, and when the second signature is needed.",
         frase="We pay a supplier into the wrong account because an email that looks real asks to change the IBAN.", obiettivo="Before paying into a new account, calls the number in the management system and asks for the second signature.",
         errore="Changes the IBAN because an email asks for it.", per_chi="Accounts and purchasing", minuti=10, documenti=["procedure.md", "examples.md"]),
    dict(titolo="Who can come into the office", perche="Technicians, couriers and suppliers nobody was expecting. People learn to make them wait without being rude.",
         frase="", obiettivo="Signs in whoever arrives, has them wait and checks who was expecting them.", errore="Lets in a stranger wearing the right shirt.", per_chi="Reception", minuti=5, documenti=["examples.md"]),
    dict(titolo="The first ten minutes after a wrong click", perche="Network, phone call, password: three moves in this order, until they come without thinking.",
         frase="", obiettivo="After a wrong click disconnects the network, calls Nadir and changes the password from another computer.", errore="Switches the computer off, or tells nobody.", per_chi="All the offices", minuti=5, documenti=["procedure.md", "people.md"]),
]
# Person, days ago, mistakes per episode. None: not played yet. A missing episode was not finished.
RISULTATI = [
    ("Marta Righi", 1, dict(iban=0, favore=0, tecnico=0, banca=1, clic=0)),
    ("Paolo Serra", 1, dict(iban=1, favore=0, tecnico=0, banca=0, clic=2)),
    ("Ines Colombo", 2, dict(iban=0, favore=0, tecnico=1, banca=0, clic=1)),
    ("Dario Fontana", 2, dict(iban=2, favore=1, tecnico=0, banca=1, clic=3)),
    ("Giulia Neri", 3, dict(iban=0, favore=0, tecnico=0)),
    ("Sandro Villa", None, None),
]


def _vuota() -> bool:
    p = azienda.profilo()
    return not any(p.get(c) for c in azienda.DOMANDE) and not azienda.documenti() and not (azienda.CARTELLA / "percorsi.json").exists() and not (azienda.CARTELLA / "training").exists()


def apri(kit, gioco):
    if azienda.profilo().get("demo"):
        return
    if not _vuota():
        raise HTTPException(409, "Your company is already here: the example opens only when there is nothing yet.")
    documenti = azienda.CARTELLA / "documenti"
    documenti.mkdir(parents=True, exist_ok=True)
    for f in kit.glob("*.md"):
        shutil.copy(f, documenti / f.name)
    azienda._scrivi(azienda.CARTELLA / "profilo.json", PROFILO)
    azienda._scrivi(azienda.CARTELLA / "proposte.json", {"impronta": azienda._impronta(), "elenco": PROPOSTE})
    if not gioco:
        return
    righe, ora = [], datetime.now(timezone.utc)
    for nome, giorni, errori in RISULTATI:
        tentativi = []
        if errori is not None:
            da = ora - timedelta(days=giorni, minutes=17 * len(tentativi) + 40)
            tentativi = [dict(id=uuid.uuid4().hex, giro=gioco, inizio=da.isoformat(), fine=(da + timedelta(minutes=9)).isoformat() if len(errori) == 5 else None,
                              fatte=list(errori), totale=5, errori=sum(errori.values()), sbagli={k: v for k, v in errori.items() if v})]
        righe.append(dict(id=uuid.uuid4().hex, kit=kit.name, base=gioco, persona=nome, richiesta="", creato=(ora - timedelta(days=4)).isoformat(), tentativi=tentativi, generazioni=[]))
    (azienda.CARTELLA / "percorsi.json").write_text(json.dumps(righe, ensure_ascii=False, indent=2), encoding="utf-8")


def chiudi(dove):
    if not azienda.profilo().get("demo"):
        raise HTTPException(409, "There is no example open.")
    dove.mkdir(parents=True, exist_ok=True)
    shutil.move(str(azienda.CARTELLA), str(dove / f"{datetime.now():%Y%m%d-%H%M%S-%f}"))
    azienda.salva_profilo({"saltato": True})
