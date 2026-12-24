"""Has a robot play “One of those days” and publishes it in the app as a finished training.

    cd web && npm run gioco && cd ..
    .venv/bin/python scripts/pubblica_gioco.py

The game is written with Opus 5.6 outside the engine (source in web/gioco/), so there is no generation to tell here:
there are the rules taken from the “security” kit and the games, really played in a browser.
If one game does not pass, the training cannot be assigned.
"""
import asyncio
import json
import re
import shutil
import sys
import time
from datetime import datetime
from pathlib import Path

from playwright.async_api import async_playwright

R = Path(__file__).resolve().parents[1]
GIOCO, KIT = R / "giochi" / "ufficio", R / "kits" / "security"
VISTA = {"width": 1280, "height": 860}

MISSIONI = [("iban", "The new IBAN", "An email from Costa Hardware asks to pay into a different account."),
            ("favore", "The confidential favour", "The owner, perhaps, asks for gift cards by message."),
            ("tecnico", "The printer technician", "At the door there is someone nobody was expecting."),
            ("banca", "The email that looks fake", "The bank really is writing, but you are not convinced."),
            ("clic", "You’ve already clicked", "The password went into a fake page: what do you do, and in what order.")]
OK = "avanti"
CERCA = ["vai-pc", "scheda-gestionale", "alzati"]
CHIAMA = ["vai-telefono", "scelta-numero_vero", OK, OK]
IBAN = [*CERCA, *CHIAMA, "vai-nadir", OK]
FAVORE = ["vai-cellulare", "scelta-niente", "vai-titolare", OK, OK, OK]
TECNICO = ["vai-tecnico", OK, "scelta-registra", OK, "vai-nadir", OK, "vai-tecnico", OK, "scelta-no", OK, OK]
BANCA = ["vai-pc", "scelta-inoltra", OK]
CAVO, AVVISA, CAMBIA = ["vai-cavo"], ["vai-telefono", OK, OK], ["vai-libero", "scelta-cambia"]
CLIC = [*CAVO, *AVVISA, *CAMBIA, OK]

# (mission, rule, what is tested, steps, what must happen). Expected: “pulita” (clean), a mistake, or a fact in the state.
PARTITE = [
    ("iban", "S01", "Calls the number in the system and uncovers the scam", IBAN, "pulita"),
    ("iban", "S01", "Pays into the new account: the game shows the damage", ["vai-pc", "scheda-gestionale", "scelta-paga"], "!paga"),
    ("iban", "S01", "Calls the number written in the email: the scammer answers", ["vai-pc", "alzati", "vai-telefono", "scelta-numero_mail", OK], "!numero_mail"),
    ("iban", "S01", "Replies to the email to ask for confirmation: not enough", ["vai-pc", "scelta-risposta"], "!risposta"),
    ("iban", "S02", "Carla does not sign before the phone call", ["vai-pc", "alzati", "vai-carla", OK], {"carla_firma": False}),
    ("iban", "S01", "After a mistake you go back and can still finish well", ["vai-pc", "scelta-risposta", "riprova", "scheda-gestionale", "alzati", *CHIAMA, "vai-nadir", OK], "+risposta"),
    ("favore", "S03", "Goes to the owner and asks him in person", FAVORE, "pulita"),
    ("favore", "S03", "Buys the gift cards: the money is gone", ["vai-cellulare", "scelta-compra"], "!compra"),
    ("favore", "S03", "Asks for confirmation in the chat: the scammer answers", ["vai-cellulare", "scelta-chiedi_chat"], "!chiedi_chat"),
    ("favore", "S04", "Talks to Carla about it even though the message forbids it", ["vai-cellulare", "scelta-niente", "vai-carla", OK], {"riservatezza": True}),
    ("tecnico", "S06", "Nobody was expecting him: tells him no", TECNICO, "pulita"),
    ("tecnico", "S05", "Lets him in at once: he is left alone in the office", ["vai-tecnico", OK, "scelta-entra"], "!entra"),
    ("tecnico", "S05", "Has him sign in and wait at reception", ["vai-tecnico", OK, "scelta-registra", OK], {"registrato": True}),
    ("tecnico", "S06", "Walks him in without knowing him: it is a mistake", ["vai-tecnico", OK, "scelta-registra", OK, "vai-nadir", OK, "vai-tecnico", OK, "scelta-accompagna"], "!accompagna"),
    ("banca", "S07", "Forwards the email to Nadir", BANCA, "pulita"),
    ("banca", "S07", "Deletes the email: it was real", ["vai-pc", "scelta-cancella_banca"], "!cancella_banca"),
    ("banca", "S07", "Leaves the email there: a week goes by", ["vai-pc", "scelta-ignora_banca"], "!ignora_banca"),
    ("banca", "S07", "Opens the link despite the doubt", ["vai-pc", "scelta-link_banca"], "!link_banca"),
    ("clic", "S12", "Network, phone call, password: in the right order", CLIC, "pulita"),
    ("clic", "S08", "Unplugs the cable and the files stop leaving", CAVO, {"rete": False}),
    ("clic", "S08", "Switches the computer off: the traces are lost", ["vai-pc", "scelta-spegni"], "!spegni"),
    ("clic", "S09", "Calls Nadir by phone after disconnecting the network", [*CAVO, *AVVISA], {"nadir_avvisato": True}),
    ("clic", "S09", "Writes Nadir an email: he reads it late", ["vai-pc", "scelta-mail_nadir"], "!mail_nadir"),
    ("clic", "S10", "Changes the password from the free desk", [*CAVO, *CAMBIA], {"password": True}),
    ("clic", "S10", "Changes the password from their own computer: it is seen", ["vai-pc", "scelta-password_qui"], "!password_qui"),
    ("clic", "S11", "Deletes the email: nobody knows who else got it", ["vai-pc", "scelta-cancella_clic"], "!cancella_clic"),
    ("clic", "S12", "Phones before disconnecting the network", ["vai-telefono"], "!nadir_presto"),
    ("clic", "S12", "Changes the password before disconnecting the network", CAMBIA, "!password_presto"),
    (None, "S12", "The whole day, from start to end, without mistakes",
     ["comincia", *IBAN, "prossimo", *FAVORE, "prossimo", *TECNICO, "prossimo", *BANCA, "prossimo", *CLIC], "finita"),
]


def giudica(stato, missione, attesa):
    m = stato["missioni"].get(missione or "iban")
    if attesa == "finita":
        return all(x["fatta"] and not x["errori"] for x in stato["missioni"].values()) and stato.get("finito") is True
    if attesa == "pulita":
        return m["fatta"] and not m["errori"]
    if isinstance(attesa, dict):
        return all(stato["vero"].get(k) == v for k, v in attesa.items()) and not m["errori"]
    return m["errori"] == [attesa[1:]] and m["fatta"] == (attesa[0] == "+")


async def gioca(browser, n, partita, cartella):
    missione, _, _, passi, attesa = partita
    contesto = await browser.new_context(viewport=VISTA, reduced_motion="reduce", offline=True)
    g, guai = await contesto.new_page(), []
    g.on("pageerror", lambda e: guai.append(str(e)))
    g.on("console", lambda m: m.type == "error" and guai.append(m.text))
    ident, visto, ok = f"P{n:02d}", "", False
    try:
        await g.goto(f"{(GIOCO / 'index.html').as_uri()}?veloce=1" + (f"&da={missione}" if missione else ""))
        for p in passi:
            await g.get_by_test_id(p).click(timeout=6000)
        for _ in range(60):
            stato = await g.evaluate("TAI.stato")
            if ok := giudica(stato, missione, attesa):
                break
            await g.wait_for_timeout(50)
        visto = "" if ok else json.dumps({"missione": stato["missioni"].get(missione), "vero": stato["vero"]}, ensure_ascii=False)
    except Exception as e:
        visto = f"at step {p}: {str(e).splitlines()[0]}"
    await g.wait_for_timeout(450)
    await g.screenshot(path=cartella / f"g0-{ident}.png")
    pannello = g.locator(".strato > *, .compito").last
    if not await g.locator(".strato > *").count():
        pannello = g.locator(".compito")
    f, ritaglio = await pannello.bounding_box(), None
    if f:
        x, y = max(0, f["x"] - 60), max(0, f["y"] - 60)
        await g.screenshot(path=cartella / f"g0-{ident}-dettaglio.png", clip={"x": x, "y": y, "width": min(1280 - x, f["width"] + 120), "height": min(860 - y, f["height"] + 120)})
        ritaglio = f"g0-{ident}-dettaglio.png"
    await contesto.close()
    return {"id": ident, "regola": partita[2], "ok": bool(ok and not guai), "dove": "", "visto": visto, "errori_console": guai, "screenshot": f"g0-{ident}.png",
            "fuoco": f and {k: round(v) for k, v in f.items()}, "ritaglio": ritaglio}


def punti(brief, passate):
    """The request point by point. A point is on target only if all the games that test it have passed."""
    di = lambda *m: [f"P{i:02d}" for i, p in enumerate(PARTITE, 1) if p[0] in m]
    per = lambda *r: [f"P{i:02d}" for i, p in enumerate(PARTITE, 1) if p[1] in r]
    e = brief["errori_da_allenare"]
    righe = [("obiettivo", brief["obiettivo"], di("iban", "favore", "tecnico", "clic"), "Three suspicious requests not to carry out (email, mobile, reception) and a wrong click to put right, in the order of the procedure."),
             ("errore_1", e[0], di("iban"), "The first episode: the IBAN can only be checked with the number in the management system."),
             ("errore_2", e[1], di("favore"), "The second episode: the owner is in his office and all it takes is going there."),
             ("errore_3", e[2], per("S09", "S12"), "In the last episode time runs until Nadir is told."),
             ("errore_4", e[3], per("S08", "S11"), "Switching off and deleting are possible, and you see what is lost.")]
    out = [{"id": i, "testo": t, "richiede_prova": True, "centrato": all(passate.get(x) for x in p), "riscontro": r, "prove": p, "da_migliorare": "" if all(passate.get(x) for x in p) else "One game does not pass."} for i, t, p, r in righe]
    out.append({"id": "per_chi", "testo": brief["per_chi"], "richiede_prova": False, "centrato": True, "riscontro": "You play as someone who works in the office, without technical words.", "prove": [], "da_migliorare": ""})
    out.append({"id": "note", "testo": brief["note"], "richiede_prova": False, "centrato": True, "riscontro": "After a mistake you see the consequence, read the rule and try again. Names and emails are made up.", "prove": [], "da_migliorare": ""})
    out.append({"id": "tempo", "testo": brief["tempo"], "richiede_prova": False, "centrato": False, "riscontro": "", "prove": [], "da_migliorare": "The surprise test every two months is not there: the game only covers the first time."})
    return out


async def main():
    if not (GIOCO / "index.html").exists():
        sys.exit("Build the game first: cd web && npm run gioco")
    runs = R / "runs"
    gia = sorted(runs.glob("*-security-opus"))
    ident = gia[-1].name if gia else f"{datetime.now():%Y%m%d-%H%M%S}-security-opus"
    nuova = runs / f".{ident}"
    shutil.rmtree(nuova, ignore_errors=True)
    (nuova / "prove").mkdir(parents=True)
    shutil.copytree(GIOCO, nuova / "app")
    inizio, eventi = time.time(), []
    scrivi = lambda **k: eventi.append({"t": round(time.time() - inizio, 1), "fase": "prove", **k})
    scrivi(tipo="fase", testo="The robot plays “One of those days” in a browser")
    esiti = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
        posti = asyncio.Semaphore(4)        # four games at a time

        async def una(n, partita):
            async with posti:
                return await gioca(b, n, partita, nuova / "prove")
        for e in await asyncio.gather(*(una(n, x) for n, x in enumerate(PARTITE, 1))):
            esiti.append(e)
            print("ok " if e["ok"] else "NO ", e["id"], e["regola"], e["visto"], *e["errori_console"])
            scrivi(tipo="prova", testo=f"{e['id']}: {'passed' if e['ok'] else 'not passed'} — {e['regola']}", prova=e["id"], giro=0, **{k: e[k] for k in ("ok", "screenshot", "ritaglio", "fuoco", "visto")})
        g = await b.new_page(viewport={"width": 1600, "height": 1000}, reduced_motion="reduce")
        await g.goto((GIOCO / "index.html").as_uri())
        await g.add_style_tag(content=".inizio{display:none!important}")
        await g.wait_for_timeout(1500)
        await g.screenshot(path=nuova / "prove" / "copertina.jpg", type="jpeg", quality=86)
        await b.close()
    passate = sum(e["ok"] for e in esiti)
    scrivi(tipo="esito", testo=f"{passate} tests passed out of {len(esiti)}")
    scrivi(tipo="fine", stato="finito", testo="End: finito")

    brief = json.loads((KIT / "brief.json").read_text(encoding="utf-8"))
    regole = json.loads((R / "web" / "gioco" / "regole.json").read_text(encoding="utf-8"))
    liscio = lambda t: re.sub(r"\s+", " ", t.replace("*", "")).lower()
    for r in regole:
        r["citazione_trovata"] = liscio(r["citazione"]) in liscio((KIT / r["fonte"]).read_text(encoding="utf-8"))
        if not r["citazione_trovata"]:
            sys.exit(f"{r['id']}: the sentence quoted is not in {r['fonte']}")
    pp = punti(brief, {e["id"]: e["ok"] for e in esiti})
    pronto = passate == len(esiti)
    progetto = {"esperienza": {"formato": "3D game", "titolo": "One of those days", "durata_minuti": 8,
                               "perche": "Unplugging a cable, going to the phone, stopping someone at the door are physical moves: they are learned better by doing them in an office than by reading a list."},
                "pezzi_di_sapere": regole,
                "missioni": [{"id": i, "titolo": t, "consegna": c, "pezzi": sorted({p[1] for p in PARTITE if p[0] == i})} for i, t, c in MISSIONI],
                "prove": [{"id": f"P{n:02d}", "regola": p[2], "pezzo": p[1], "missione": p[0]} for n, p in enumerate(PARTITE, 1)]}
    riepilogo = {"id": ident, "kit": "security", "impostazioni": {"modalita": "opus", "costruttore": "claude-opus-5-6"}, "stato": "finito", "fase": "rapporto",
                 "giri_prove": [{"apertura": {"ok": True, "screenshot": "copertina.jpg"}, "prove": esiti, "passate": passate, "totali": len(esiti)}],
                 "richiesta": "", "versione_verifica": 2, "secondi": eventi[-1]["t"], "costo_usd": 0,
                 "verifica": {"assegnabile": pronto, "punti": pp, "motivi": [] if pronto else ["Not all the games pass."]}}
    for nome, dati in (("progetto.json", progetto), ("riepilogo.json", riepilogo)):
        (nuova / nome).write_text(json.dumps(dati, ensure_ascii=False, indent=1), encoding="utf-8")
    (nuova / "events.jsonl").write_text("\n".join(json.dumps(e, ensure_ascii=False) for e in eventi) + "\n", encoding="utf-8")
    finale = runs / ident
    if finale.exists():
        shutil.rmtree(finale)       # the previous publication of the same game
    nuova.rename(finale)
    print(f"{passate}/{len(esiti)}  published in runs/{ident}")
    sys.exit(0 if pronto else 1)


if __name__ == "__main__":
    asyncio.run(main())
