"""The full run: from the kit to a tested app, with its report.

    reading → design (Sonnet) → building (Haiku) → tests (Playwright)
            → [triage (Sonnet) → fixes (Haiku) → tests] × at most N
            → polishing the look (Sonnet looks, Haiku touches up, everything is tested again)
            → check against the brief (Sonnet) → report

Everything ends up in runs/<id>/:
    progetto.json   everything the designer decided
    specifica.md    what the builder sees (and nothing else)
    app/            the generated app, with the fixed kit
    prove/          screenshots of every test in every round
    events.jsonl    the log
    riepilogo.json  final numbers
    rapporto.html   the report to open next to the app

The tests live in progetto.json, outside app/: the builder never sees them.
"""
from __future__ import annotations

import json
import shutil
import time
import traceback
from pathlib import Path

from . import progettista
from .browser import esegui_prove
from .config import CARTELLA_RUNS, Impostazioni
from .costruttore import Cartella
from .diario import Diario, Fermato
from .kit import carica_kit
from .llm import LLM, Rifiuto, TettoSuperato
from .report import scrivi_rapporto


def nuovo_id(nome_kit: str, imp: Impostazioni) -> str:
    return f"{time.strftime('%Y%m%d-%H%M%S')}-{nome_kit}-{imp.modalita}"


def genera(cartella_kit: str | Path, imp: Impostazioni, id_giro: str | None = None, stampa: bool = False,
           richiesta: str = "") -> Path:
    giro = Giro(Path(cartella_kit), imp, id_giro, stampa, richiesta)
    giro.esegui()
    return giro.cartella


class Giro:
    def __init__(self, cartella_kit: Path, imp: Impostazioni, id_giro: str | None, stampa: bool, richiesta: str):
        self.cartella_kit, self.imp, self.richiesta = cartella_kit, imp, richiesta.strip()
        id_giro = id_giro or nuovo_id(cartella_kit.name, imp)
        self.cartella = CARTELLA_RUNS / id_giro
        self.cartella.mkdir(parents=True)
        self.diario = Diario(self.cartella, stampa)
        self.stato = {"id": id_giro, "kit": cartella_kit.name, "impostazioni": imp.__dict__.copy(), "stato": "in_corso",
                      "fase": "lettura", "giri_prove": [], "sospese": [], "correzioni": 0, "richiesta": self.richiesta}
        self._scrivi("riepilogo.json", self.stato)
        self.llm = LLM(imp, self.diario)
        self.progetto = None

    # ------------------------------------------------------------------ the path
    def esegui(self):
        stato = self.stato
        try:
            self._percorso()
            stato["stato"] = "finito"
        except Fermato as e:
            stato.update(stato="fermato", motivo=str(e))
        except TettoSuperato as e:
            stato.update(stato="fermato", motivo=f"Spending cap: {e}")
        except Rifiuto as e:
            stato.update(stato="errore", motivo=f"The model refused: {e}")
        except Exception as e:   # even an error must leave a readable report
            stato.update(stato="errore", motivo=f"{type(e).__name__}: {e}")
            (self.cartella / "errore.txt").write_text(traceback.format_exc(), encoding="utf-8")
        if self.diario.ferma.is_set():
            self.diario.ferma.clear()
            stato.update(stato="fermato", motivo="Stopped by hand")
        if stato.get("motivo"):
            self.diario.scrivi(stato["fase"], "errore", stato["motivo"])
        stato.update(fase="rapporto", secondi=self.diario.secondi(), costo_usd=self.llm.totale,
                     costi_per_fase=self.llm.per_fase)
        self._scrivi("riepilogo.json", stato)
        scrivi_rapporto(self.cartella, stato, self.progetto)
        self.diario.scrivi("rapporto", "fine", f"End: {stato['stato']}. {stato['secondi']} s, ${stato['costo_usd']:.4f}")

    def _percorso(self):
        imp = self.imp
        self._fase("lettura", f"Reading the kit “{self.cartella_kit.name}”")
        self.kit = carica_kit(self.cartella_kit)
        if getattr(self, "formato", ""):
            self.kit.brief["preferenza_dipendente"] = self.stato["formato"] = self.formato
        if self.richiesta:
            self.kit.brief["richiesta_autore"] = self.richiesta
        self._nota(f"{len(self.kit.fonti)} sources: {', '.join(f.nome for f in self.kit.fonti)}")

        self._fase("progettazione", f"The designer ({imp.progettista}) reads the sources and writes the specification and the tests")
        p = self.progetto = progettista.progetta(self.kit, self.llm)
        self.stato["versione_verifica"] = 2
        self._scrivi("progetto.json", p)
        (self.cartella / "specifica.md").write_text(p["specifica"], encoding="utf-8")
        self._nota(f"Format: {p['esperienza']['formato']} — “{p['esperienza']['titolo']}”. {len(p['pezzi_di_sapere'])} "
                   f"pieces of knowledge, {len(p['missioni'])} missions, {len(p['prove'])} tests")
        for problema in p["_problemi_contratto"]:
            self._nota(problema)

        self._fase("costruzione", f"The builder ({imp.costruttore}) writes the app")
        self.app = Cartella(self.cartella / "app", lambda t: self.diario.scrivi(self.stato["fase"], "file", t))
        self._costruisci("Build the app described below, in the working folder.")
        esito = self._prova("Round 0")

        for n in range(1, imp.max_correzioni + 1):
            problemi = self._smista(esito)
            if not problemi:
                break
            self._fase("correzione", f"Fix {n} of {imp.max_correzioni}: {len(problemi)} problems go back to the builder")
            self.stato["correzioni"] = n
            self._costruisci("CORRECTION. The app in the folder already exists. The automated tests found these "
                             "problems:\n\n" + "\n".join(problemi))
            esito = self._prova(f"Round {n}")

        if imp.rifinitura and esito["apertura"]["ok"]:
            esito = self._rifinisci(esito)

        self._fase("verifica", "Comparing the finished game with every point of the brief")
        self.stato["verifica"] = progettista.verifica(self.kit, p, self.app.radice, esito, self.stato["sospese"], self.llm)

        self._integra_se_serve(esito)

    def _integra_se_serve(self, esito):
        """One extra attempt only, within the shared limit. No change to the game until it is better."""
        prima = self.stato["verifica"]
        if (prima["assegnabile"] or self.imp.modalita == "finto" or self.stato["sospese"]
                or self.stato["correzioni"] >= self.imp.max_correzioni or not esito["apertura"]["ok"]
                or self.llm.totale >= self.imp.tetto_giro_usd * .8):
            return
        app, progetto = self.app, self.progetto
        dettaglio = self.stato["integrazione"] = {"prima": prima, "tenuta": False}
        self.stato["correzioni"] += 1
        self._fase("correzione", "Adding the missing skills and putting them to the test")
        quanti = len(self.stato["giri_prove"])
        try:
            self.progetto = progettista.integra(self.kit, progetto, prima, self.llm)
            candidata = self.cartella / "app-integrazione"
            shutil.copytree(app.radice, candidata)
            self.app = Cartella(candidata, app.registro)
            self._costruisci("CORRECTION. Apply the additions at the end of the specification. Preserve the existing features.")
            dopo = self._prova("Additions")
            self._fase("verifica", "Checking all the points and tests again after the changes")
            nuova = progettista.verifica(self.kit, self.progetto, candidata, dopo, [], self.llm)
            def centrate(v):
                return {p["id"] for p in v["punti"] if p["centrato"]}
            def superate(e):
                return {r["id"] for r in e["prove"] if r["ok"] and not r["errori_console"]}
            if (not dopo["apertura"]["ok"] or not superate(esito) <= superate(dopo)
                    or not centrate(prima) <= centrate(nuova)
                    or not set(nuova["motivi"]) <= set(prima["motivi"])
                    or (centrate(nuova) == centrate(prima) and nuova["motivi"] == prima["motivi"])):
                dettaglio["motivo"] = "The change did not improve the result without breaking something."
                return
            originale = self.cartella / "app-prima-integrazione"
            app.radice.rename(originale)
            try:
                candidata.rename(app.radice)
            except Exception:
                originale.rename(app.radice)
                raise
            self.app = app
            dettaglio["tenuta"] = True
            self.stato["verifica"] = nuova
            self._scrivi("progetto.json", self.progetto)
            (self.cartella / "specifica.md").write_text(self.progetto["specifica"], encoding="utf-8")
        except Fermato:
            raise
        except Exception as e:
            if dettaglio["tenuta"]:
                raise
            dettaglio["motivo"] = str(e)[:300]
        finally:
            if not dettaglio["tenuta"]:
                self.app, self.progetto = app, progetto
                del self.stato["giri_prove"][quanti:]
                self._nota("The previous game stays. " + dettaglio.get("motivo", "Attempt interrupted."))

    # ------------------------------------------------------------------ the pieces
    def _costruisci(self, consegna: str):
        p = self.progetto
        testo = (f"{consegna}\n\nDo not change the data-testids or the state paths of the contract.\n\n"
                 f"<specifica>\n{p['specifica']}\n</specifica>\n\n"
                 f"<interfaccia>\n{json.dumps(p['interfaccia'], ensure_ascii=False)}\n</interfaccia>\n\n"
                 f"<missioni>\n{json.dumps(p['missioni'], ensure_ascii=False)}\n</missioni>")
        self._nota(self.llm.costruisci(self.stato["fase"], testo, self.app))

    def _prova(self, nome: str) -> dict:
        sospese = {s["id"] for s in self.stato["sospese"]}
        attive = [x for x in self.progetto["prove"] if x["id"] not in sospese]
        self._fase("prove", f"Playwright opens the app and runs {len(attive)} tests")
        prefisso = f"g{len(self.stato['giri_prove'])}-"
        esito = esegui_prove(self.app.radice, attive, self.cartella / "prove", prefisso, a_ogni_prova=lambda r: self.diario.scrivi(
            "prove", "prova", f"{r['id']}: {'passed' if r['ok'] else 'failed'} — {r['regola']}",
            prova=r["id"], ok=r["ok"], giro=len(self.stato["giri_prove"]), screenshot=r["screenshot"], ritaglio=r.get("ritaglio"),
            fuoco=r.get("fuoco"), visto=r["visto"]))
        esito["nome"] = nome
        self.stato["giri_prove"].append(esito)
        self.diario.scrivi("prove", "esito", f"{nome}: {esito['passate']} tests passed out of {esito['totali']}")
        return esito

    def _smista(self, esito: dict) -> list[str]:
        """The lines to send to the builder. Wrong tests are suspended, not fixed in the app."""
        righe = []
        if not esito["apertura"]["ok"]:
            righe.append("- When the page opens: " + ("; ".join(esito["apertura"]["errori_console"])
                                                            or "TAI is not loaded (is tai-kit.js missing from the head?)"))
        fallite = {r["id"]: r for r in esito["prove"] if not r["ok"]}
        if not fallite:
            return righe
        self._fase("smistamento", f"The designer looks at the {len(fallite)} failed tests: is the app wrong, or the test?")
        for v in progettista.smista(list(fallite.values()), self.progetto, self.kit, self.llm):
            if v["id"] not in fallite:
                continue
            dell_app = v["colpa"] == "app"
            self.diario.scrivi("smistamento", "verdetto", f"{v['id']}: the fault is {'in the app' if dell_app else 'in the test'} — {v['spiegazione'][:160]}")
            if dell_app:
                f = fallite[v["id"]]
                righe.append(f"- Rule: {f['regola']}\n  What can be seen: {f['visto']}\n  To fix: {v['correzione']}")
            else:
                self.stato["sospese"].append({"id": v["id"], "motivo": v["spiegazione"]})
        return righe

    def _rifinisci(self, esito: dict) -> dict:
        """Sonnet looks at the app and asks for touch-ups, Haiku makes them. If something breaks, it goes back to how it was."""
        self._fase("rifinitura", "The designer looks at the finished app and decides whether to improve its look")
        r = progettista.rifinisci(self.progetto, self.app.radice, self._foto(esito), self.llm)
        self.stato["rifinitura"] = r
        self._nota(r["giudizio"])
        if not r["interventi"]:
            return esito
        prima = self.cartella / "app-prima-della-rifinitura"
        shutil.copytree(self.app.radice, prima)
        self._costruisci("POLISH. The app in the folder already exists and works. Improve only its look, with these "
                         "changes:\n\n" + "\n".join(f"- {i['dove']}: {i['problema']} To do: {i['cosa_fare']}"
                                                       for i in r["interventi"]))
        dopo = self._prova("Polish")
        passate = {x["id"] for x in esito["prove"] if x["ok"]}
        r["tenuta"] = dopo["apertura"]["ok"] and passate <= {x["id"] for x in dopo["prove"] if x["ok"]}
        if r["tenuta"]:
            return dopo
        shutil.rmtree(self.app.radice)
        shutil.copytree(prima, self.app.radice)
        self.stato["giri_prove"].pop()
        self._nota("The polish broke something that worked: going back to the previous version")
        return esito

    def _foto(self, esito: dict) -> list[Path]:
        """The opening screen and one screenshot per mission, so Sonnet sees the app in use and not just empty."""
        missione = {x["id"]: x["missione"] for x in self.progetto["prove"]}
        una_per_missione = {missione[r["id"]]: r["screenshot"] for r in esito["prove"] if r["ok"] and r["screenshot"]}
        nomi = [esito["apertura"]["screenshot"], *list(una_per_missione.values())[:6]]
        return [self.cartella / "prove" / n for n in nomi if n]

    def _fase(self, nome: str, testo: str):
        self.stato["fase"] = nome
        self._scrivi("riepilogo.json", {**self.stato, "costo_usd": self.llm.totale})
        self.diario.scrivi(nome, "fase", testo)

    def _nota(self, testo: str):
        self.diario.scrivi(self.stato["fase"], "info", testo)

    def _scrivi(self, nome: str, dati):
        temporaneo = self.cartella / (nome + ".tmp")
        temporaneo.write_text(json.dumps(dati, ensure_ascii=False, indent=2), encoding="utf-8")
        temporaneo.replace(self.cartella / nome)
