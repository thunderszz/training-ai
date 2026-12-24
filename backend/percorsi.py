"""Local log. One assignment per person, one attempt per version played."""
import json
import threading
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException

from tai_harness import azienda
from tai_harness.kit import carica_kit

blocco = threading.RLock()


def adesso():
    return datetime.now(timezone.utc).isoformat()


def elenco():
    return azienda._leggi(azienda.CARTELLA / "percorsi.json", [])


def salva(righe):
    p = azienda.CARTELLA / "percorsi.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    t = p.with_suffix(".tmp")
    t.write_text(json.dumps(righe, ensure_ascii=False, indent=2), encoding="utf-8")
    t.replace(p)


def trova(righe, codice):
    for r in righe:
        if r["id"] == codice:
            return r
    raise HTTPException(404, "This assignment does not exist.")


def assegna(kit, nomi, giro="", richiesta=""):
    with blocco:
        righe = elenco()
        elenco_nomi = list(dict.fromkeys(n.strip() for n in nomi if n.strip()))
        if not elenco_nomi or any(len(n) > 100 for n in elenco_nomi):
            raise HTTPException(422, "Give at least one name, with at most 100 characters each.")
        nuovi = []
        for nome in elenco_nomi:
            if any(r["persona"].casefold() == nome.casefold() and r["kit"] == kit and r["base"] == giro for r in righe):
                continue
            r = dict(id=uuid.uuid4().hex, kit=kit, base=giro, persona=nome, richiesta=richiesta,
                     creato=adesso(), tentativi=[], generazioni=[])
            righe.append(r)
            nuovi.append(r)
        if not nuovi:
            raise HTTPException(409, "These people already have the training.")
        salva(righe)
        return nuovi


def registra(codice, giro, formato):
    with blocco:
        righe = elenco()
        r = trova(righe, codice)
        r["generazioni"].append(dict(giro=giro, formato=formato))
        salva(righe)


def classifica(r, runs, cambi):
    varianti = []
    for g in r["generazioni"]:
        riepilogo = azienda._leggi(runs / g["giro"] / "riepilogo.json", {})
        varianti.append({**g, "stato": riepilogo.get("stato"), "pronta": pronta(riepilogo)})
    # The missions of the game shown in the results: the last one played, otherwise the one assigned.
    giro = r["tentativi"][-1]["giro"] if r["tentativi"] else r["base"]
    progetto = azienda._leggi(runs / giro / "progetto.json", {}) if giro else {}
    missioni = [{"id": m["id"], "titolo": m["titolo"]} for m in progetto.get("missioni", [])]
    return {**r, "missioni": missioni, "gioco": (progetto.get("esperienza") or {}).get("titolo"), "generazioni": varianti, "cambi": cambi.get(r["kit"], [])}


def pronta(r):
    return bool(r.get("stato") == "finito" and r.get("versione_verifica") == 2
                and r.get("impostazioni", {}).get("modalita") != "finto"
                and (r.get("verifica") or {}).get("assegnabile"))


def controlla_fonti(kit):
    if kit.parent.resolve() == (azienda.CARTELLA / "training").resolve() and azienda.modifiche(
            carica_kit(kit), {d.nome: d.testo for d in azienda.documenti()}):
        raise HTTPException(409, "The documents have changed. Update the training before continuing.")


def sessione(codice, giro, runs, evento="", missione="", tentativo=""):
    with blocco:
        righe = elenco()
        r = trova(righe, codice)
        if giro not in [r["base"], *(g["giro"] for g in r["generazioni"])] or not giro:
            raise HTTPException(409, "This version is not assigned to this person.")
        cartella = runs / giro
        stato = azienda._leggi(cartella / "riepilogo.json", {})
        if not pronta(stato) or stato.get("kit") != r["kit"]:
            raise HTTPException(409, "It has to pass the check before anyone plays it.")
        kit = azienda.CARTELLA / "training" / r["kit"]
        if kit.is_dir():
            controlla_fonti(kit)
        progetto = azienda._leggi(cartella / "progetto.json", {})
        ids = [m["id"] for m in progetto.get("missioni", [])]
        if not ids:
            raise HTTPException(409, "The missions are missing.")
        if evento == "inizio":
            t = dict(id=uuid.uuid4().hex, giro=giro, inizio=adesso(), fine=None,
                     fatte=[], totale=len(ids), errori=0)
            r["tentativi"].append(t)
        else:
            t = next((x for x in r["tentativi"] if x["id"] == tentativo and x["giro"] == giro), None)
            if not t:
                raise HTTPException(409, "Open a game first.")
            if t["fine"]:
                return t
            if evento == "errore":
                t["errori"] += 1
                if missione in ids:
                    sbagli = t.setdefault("sbagli", {})
                    sbagli[missione] = sbagli.get(missione, 0) + 1
            elif evento == "missione" and missione in ids:
                if missione not in t["fatte"]:
                    t["fatte"].append(missione)
                if set(t["fatte"]) == set(ids):
                    t["fine"] = adesso()
            else:
                raise HTTPException(422, "Mission not recognised.")
        salva(righe)
        return t


def sostituisci(vecchia, nuova, giro):
    """Only moves the assignments of the version just updated. Keeps the previous games."""
    with blocco:
        righe = elenco()
        for r in righe:
            if r["kit"] != vecchia:
                continue
            r.setdefault("storico", []).append({k: r[k] for k in ("kit", "base", "generazioni", "tentativi")})
            r.update(kit=nuova, base=giro, generazioni=[], tentativi=[])
        salva(righe)
