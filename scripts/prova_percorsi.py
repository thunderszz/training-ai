"""End-to-end test in temporary folders. It only simulates the AI's answers, checks and browser stay real."""
import json, socket, sys, tempfile, threading, time
from pathlib import Path
from types import SimpleNamespace
from playwright.sync_api import sync_playwright, expect
import uvicorn

R = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(R / "harness"), str(R / "backend")]
from tai_harness import config, azienda, pipeline, progettista
from tai_harness.kit import carica_kit
T = Path(tempfile.mkdtemp())
print("Testing in", T)
config.CARTELLA_RUNS = pipeline.CARTELLA_RUNS = T / "runs"
azienda.CARTELLA = T / "azienda"
import app as A
import percorsi
A.manca_per = lambda *a: ""
testo = "When a complaint arrives, suggest a solution and give the date."
azienda.salva_profilo(dict(nome="Studio", finito=True, errore="The AI makes up a figure."))
azienda.aggiungi_documento("Complaints.txt", testo.encode())
azienda.aggiungi_documento("Other.txt", ("Another document that is not included in the path.").encode())
scelta = "Answering complaints and agreeing a date"
chiamate = []

def prova(id, elemento, ok):
    return dict(id=id, regola="Answer " + elemento, pezzo="S", missione="M",
                passi=[dict(azione="click", testid=elemento, valore="")],
                attese=[dict(tipo="stato",percorso="missioni.M.fatta", valore=str(ok).lower(),testid="")])

class Modello:
    def __init__(self, imp, diario):
        self.imp, self.totale, self.per_fase = imp, 0, {}
    def chiedi(self, fase, ruolo, richiesta, *args, **kwargs):
        chiamate.append(fase)
        if ruolo.startswith("[SKILLS]"):
            return {"origini":[dict(id=x["id"], azioni=["Suggest a solution","Set a date"]) for x in json.loads(richiesta)]}
        if fase == "progettazione":
            assert "makes up a figure" not in richiesta
            return dict(esperienza=dict(titolo="Handle the complaint", durata_minuti=5, perche="One test", formato="game"),
                pezzi_di_sapere=[dict(id="S", testo="Suggest a solution", nome="Solution",fonte="complaints.md",citazione="suggest a solution")],
                missioni=[dict(id="M",titolo="Request", consegna="One test", pezzi=["S"])],
                specifica="Only for the automated tests", interfaccia=dict(testid=[{"id":e} for e in ["bene","male"]], stato=[]),
                prove=[prova("P1","bene",True),prova("P2","male",False)])
        if fase == "verifica":
            d = json.loads(richiesta)
            def giudica(x):
                # The judge tries to approve even without a test. The code must prevent it.
                ids = ["P1"] if x["richiede_prova"] else []
                if x["testo"] == "Set a date":
                    ids = ["P3"] if len(d["prove"]) > 2 else []
                return dict(id=x["id"],centrato=True,riscontro="The control is visible",prove=ids,da_migliorare="")
            return {"punti": [giudica(x) for x in d["punti"]]}
        if fase == "rifinitura":
            return dict(giudizio="Fine", interventi=[])
        if fase == "correzione":
            return dict(missioni=[],pezzi_di_sapere=[],specifica="Add a date",
                        interfaccia=dict(testid=[{"id":"data"}],stato=[]), prove=[prova("P3","data",True)])
        raise AssertionError(fase)
    def costruisci(self, fase, richiesta, cartella):
        extra = '<button data-testid="data" onclick="TAI.completa(\'M\')">Date</button>' if fase == "correzione" else ""
        cartella.scrivi("index.html", """<!doctype html><html><head><script src="tai-kit.js"></script></head><body>
          <script>TAI.missioni([{id:'M'}])</script>
          <button data-testid="male" onclick="TAI.spiega('Try again','The date is missing','errore')">Go wrong</button>
          <button data-testid="bene" onclick="TAI.completa('M')">Solve</button>""" + extra + "</body></html>")
        return "Ready"

pipeline.LLM = Modello
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    A.PORTA = sock.getsockname()[1]
url = f"http://127.0.0.1:{A.PORTA}"
server = uvicorn.Server(uvicorn.Config(A.app, port=A.PORTA, log_level="error"))
threading.Thread(target=server.run,daemon=True).start()
for i in range(100):
    if server.started: break
    time.sleep(.04)
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    g = browser.new_page(viewport={"width":1280,"height":920})
    g.set_default_timeout(7000)
    errori = []
    g.on("pageerror", lambda e: errori.append(str(e)))
    g.on("console", lambda m: print("console",m.text[:200]) if m.type=="error" else None)
    g.goto(url + "/app/")
    g.locator("#scrivi").fill(scelta)
    g.get_by_text("Next", exact=True).click()
    g.get_by_label("Other",exact=False).first.uncheck()
    g.get_by_text("The learner chooses", exact=False).click()
    g.get_by_placeholder("Anna, Luke, Sara").fill("Anna, Luke")
    g.get_by_text("Assign the goal",exact=True).click()
    g.get_by_text("Open as Anna").click()
    g.get_by_text("I have my own idea", exact=False).click()
    g.get_by_label("My idea").fill("Conversation with a customer")
    g.screenshot(path=T/"allenati.png", full_page=True)
    g.set_viewport_size({"width":390,"height":844})
    g.screenshot(path=T/"mobile.png", full_page=True)
    assert g.evaluate("document.documentElement.scrollWidth") == 390
    g.set_viewport_size({"width":1280,"height":920})
    g.get_by_text("Create the game",exact=True).click()
    expect(g.locator(".lato h1")).to_have_text("Ready to be assigned",timeout=35000)
    r = percorsi.elenco()[0]
    assert len(percorsi.elenco()) == 2 and r["persona"] == "Anna"
    giro = r["generazioni"][0]["giro"]
    stato = json.loads((config.CARTELLA_RUNS/giro/"riepilogo.json").read_text())
    assert stato["formato"] == "Conversation with a customer" and stato["integrazione"]["tenuta"]
    assert not stato["integrazione"]["prima"]["assegnabile"] and stato["verifica"]["assegnabile"]
    assert len(stato["giri_prove"]) == 2
    assert g.request.post(url+"/api/percorsi",data={"giro":giro,"persone":["Paolo"]}).ok
    g.get_by_text("Back to the path of Anna").click()
    g.get_by_role("button", name="Play").first.click()
    gioco = g.frame_locator("iframe")
    gioco.get_by_text("Go wrong").click()
    gioco.get_by_text("Got it").click()
    gioco.get_by_text("Solve").click()
    g.get_by_text("Back to the goals").click()
    g.get_by_text("Results",exact=True).click()
    expect(g.locator(".tabella tr", has_text="Anna").first).to_contain_text("1 mistake in all")
    g.screenshot(path=T/"risultati.png", full_page=True)
    assert g.request.post(url+"/api/percorsi/"+percorsi.elenco()[1]["id"]+"/partita",data={"giro":giro,"evento":"inizio"}).status==409
    azienda.aggiungi_documento("Other.txt", (testo+" Unrelated source.").encode())
    assert not g.request.get(url+"/api/stato").json()["percorsi"][0]["cambi"]
    g.goto(url+"/app/#azienda/5")
    g.locator("input[type=file]").set_input_files({"name":"Complaints.txt", "mimeType":"text/plain", "buffer":(testo+" Within 48 hours.").encode()})
    g.wait_for_function("document.body.innerText.includes('Complaints')")
    expect(g.locator(".caricati")).to_contain_text("Complaints")
    g.wait_for_load_state("networkidle")
    g.get_by_text("Back to the trainings").click()
    g.get_by_text("Changed documents").wait_for()
    g.locator('a[href^="#aggiorna/"]').first.click()
    expect(g.locator(".casa")).to_contain_text("People involved")
    g.locator("summary").first.click()
    g.screenshot(path=T/"aggiorna.png",full_page=True)
    assert g.request.post(url+"/api/percorsi/"+r["id"]+"/partita",data={"giro":giro,"evento":"inizio"}).status == 409
    vecchio = carica_kit(azienda.CARTELLA/"training"/r["kit"])
    breve = carica_kit(azienda.aggiorna_kit(vecchio, True))
    assert "48 hours" in breve.come_testo() and "48 hours" not in vecchio.come_testo()
    assert breve.brief["tempo"].startswith("5 minutes")
    # Explicit opt-in, then a new source is uploaded, and the replacement happens only after the check.
    azienda.aggiungi_documento("Complaints.txt", testo.encode())
    assert g.request.put(url+"/api/training/"+r["kit"]+"/rinnovo",data={"attivo":True}).ok
    import base64
    carica = g.request.post(url+"/api/azienda/documenti", data={"nome":"Complaints.txt", "contenuto":base64.b64encode((testo+" Within 48 hours.").encode()).decode()})
    assert carica.ok
    for _ in range(250):
        if not A._in_corso["id"]: break
        time.sleep(.1)
    aggiornati = percorsi.elenco()
    assert all(x["kit"] != r["kit"] and x["base"] and not x["tentativi"] for x in aggiornati), aggiornati
    assert aggiornati[0]["storico"][0]["tentativi"][0]["fine"]
    assert not errori, errori
    print("OK • assignments, format, fixes, double check, missions, results, updates", chiamate)
    browser.close()
