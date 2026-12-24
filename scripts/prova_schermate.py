"""Goes through onboarding, home page and creation in a browser, on temporary copies of the data and without real models.
It needs one finished run of the wholesaler kit in runs/.

    .venv/bin/python scripts/prova_schermate.py <folder-for-the-screenshots>
"""
import asyncio, shutil, sys, tempfile, threading, time
from pathlib import Path
R = Path(__file__).resolve().parents[1]; sys.path[:0] = [str(R / "harness"), str(R / "backend")]
FOTO = Path(sys.argv[1]); T = Path(tempfile.mkdtemp()); PORTA = 8797
(T / "runs").mkdir()
VECCHIO = sorted((R / "runs").glob("*-wholesaler-finto"))[-1].name
shutil.copytree(R / "runs" / VECCHIO, T / "runs" / VECCHIO)
from tai_harness import azienda, config
config.CARTELLA_RUNS = T / "runs"; azienda.CARTELLA = T / "azienda"
import app as A, uvicorn
from tai_harness import pipeline
if hasattr(pipeline, "CARTELLA_RUNS"): pipeline.CARTELLA_RUNS = T / "runs"
A.PORTA = PORTA
collegato = {"si": False}
A.manca_per = lambda m, imp=None: "Your subscription is not connected yet. Open the Terminal, type “claude auth login” and then reload the page." if m == "abbonamento" and not collegato["si"] else ""
class Finto:
    def __init__(s, *a): pass
    def chiedi(s, fase, ruolo, testo, schema, sforzo):
        time.sleep(.4)
        d = [x.nome for x in azienda.documenti()]
        return {"proposte": [
            dict(titolo="Checking what the AI says before sending it to the customer", perche="Practise finding made-up figures and sources in texts that look right, before a customer sees them.", frase="The customer receives a figure made up by the AI.", obiettivo="Checks every figure and every source before sending a text written with AI.", errore="Trusts a made-up figure.", per_chi="Account managers and copywriters", minuti=15, documenti=d[:1]),
            dict(titolo="What can be pasted into the assistant and what cannot", perche="Contracts, payslips and customers' contacts must not get out. People learn to recognise them at a glance.", frase="", obiettivo="Knows what not to paste.", errore="Pastes a contract.", per_chi="Everyone", minuti=10, documenti=d),
            dict(titolo="What has changed this month", perche="A rule from six months ago may have changed. It is done again when the new update sheet comes out.", frase="", obiettivo="Knows the news of the month.", errore="Works with old rules.", per_chi="Everyone", minuti=5, documenti=d[:1])]}
azienda.LLM = Finto
threading.Thread(target=uvicorn.Server(uvicorn.Config(A.app, port=PORTA, log_level="error")).run, daemon=True).start()
from playwright.async_api import async_playwright, expect
U = f"http://127.0.0.1:{PORTA}/app/"; errori = []
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def pagina(w):
            g = await b.new_page(viewport={"width": w, "height": 900 if w > 500 else 844})
            g.on("pageerror", lambda e: errori.append(str(e))); g.on("console", lambda m: m.type == "error" and errori.append(m.text)); return g
        g, t = await pagina(1440), await pagina(390)
        async def scatta(nome, h=None):
            async def una(x, w):
                if x is t or h is not None:
                    await x.goto(U + "#" + (h if h is not None else g.url.partition("#")[2])); await x.reload()
                await x.wait_for_selector("main"); await x.wait_for_load_state("networkidle")
                if await x.evaluate("document.documentElement.scrollWidth") > w: print("TOO WIDE", nome, w)
                await x.screenshot(path=FOTO / f"{nome}-{w}.png", full_page=True)
            await asyncio.gather(una(g, 1440), una(t, 390))
        for _ in range(100):
            try: await g.goto(U); break
            except Exception: await asyncio.sleep(.1)
        avanti = g.get_by_role("button", name="Next")
        await expect(g.locator("h1")).to_have_text("What are you called, and what do you do?")
        await scatta("1-empty")
        await g.get_by_role("button", name="Skip, I’ll do it later").click(); await expect(g.locator("h1")).to_have_text("Your first training")
        await g.reload(); await expect(g.locator("h1")).to_have_text("Your first training"); await scatta("7-skipped")
        await g.get_by_role("link", name="Start").click()
        await g.get_by_label("Company name").fill("Company Y"); await g.locator("textarea").fill("Communications agency. We make websites, campaigns and texts for other companies.")
        alti = [(await g.locator("h1").bounding_box())["y"]]
        await avanti.click(); await expect(g.locator("h1")).to_contain_text("How many are you"); alti.append((await g.locator("h1").bounding_box())["y"])
        await g.locator("textarea").fill("Thirty people: account managers, copywriters, designers and accounts. When in doubt, ask Davide."); await avanti.click()
        await expect(g.locator("h1")).to_contain_text("tools"); alti.append((await g.locator("h1").bounding_box())["y"])
        for x in ("AI assistant", "Management system", "Email and calendar"): await g.get_by_role("button", name=x, exact=True).click()
        await g.get_by_role("button", name="Management system", exact=True).click(); await expect(g.locator("textarea")).to_have_value("AI assistant, Email and calendar")
        await g.screenshot(path=FOTO / "3-tools-1440.png"); await avanti.click()
        await expect(g.locator(".aiuto")).to_contain_text("You use an AI assistant"); alti.append((await g.locator("h1").bounding_box())["y"])
        await g.locator("textarea").fill("The customer receives a figure made up by the AI. In October seven jobs came back.")
        await g.screenshot(path=FOTO / "4-mistake-1440.png"); await avanti.click()
        await expect(g.locator("h1")).to_contain_text("in writing"); alti.append((await g.locator("h1").bounding_box())["y"]); print("height of the questions:", alti)
        K = R / "kits/ai-tools"; foto = T / "foto.png"; foto.write_bytes(b"x" * 60)
        await g.locator("input[type=file]").set_input_files([K / "rules.md", K / "updates.md", foto])
        await expect(g.locator(".caricati li")).to_have_count(2); await expect(g.get_by_role("alert")).to_contain_text("foto.png"); await scatta("5-documents")
        await g.get_by_role("button", name="Finish").click(); await expect(g.locator("h1")).to_have_text("Did I get it right?"); await scatta("6-summary")
        await g.get_by_role("button", name="All good, let’s go").click(); await expect(g.locator("blockquote")).to_contain_text("figure made up"); await scatta("8-home-without-ai")
        await g.get_by_role("button", name="Create a training on this").click(); await expect(g.locator("#obiettivo")).to_have_value("No longer makes this mistake: The customer receives a figure made up by the AI. In October seven jobs came back.")
        await expect(g.locator("button.primo")).to_be_disabled(); await g.screenshot(path=FOTO / "9-create-1440.png", full_page=True); await g.go_back()
        collegato["si"] = True; await g.reload(); await g.get_by_role("button", name="Suggest three trainings").click(); await expect(g.locator(".altre li")).to_have_count(2); await scatta("8-home")
        await g.get_by_role("button", name="Create this training").click(); await expect(g.locator("#per_chi")).to_have_value("Account managers and copywriters")
        print("documents chosen:", await g.locator(".spunta input[type=checkbox]").evaluate_all("x=>x.map(y=>y.checked)")); await g.screenshot(path=FOTO / "9-create-suggestion-1440.png", full_page=True)
        await g.go_back(); await g.locator("#scrivi").fill("Answering an angry customer"); await g.get_by_role("button", name="Next").click(); await expect(g.locator("#obiettivo")).to_have_value("Answering an angry customer")
        await g.goto(U + "#azienda"); await expect(g.locator("h1")).to_have_text("Your company"); await g.get_by_role("button", name="Change: Who you are").click(); await g.locator("textarea").fill("There are thirty-two of us."); await g.get_by_role("button", name="Save").click()
        await expect(g.locator(".scheda")).to_contain_text("thirty-two"); await g.get_by_role("link", name="Back to the trainings").click(); await expect(g.locator(".avviso-riga")).to_contain_text("You have changed"); print("old suggestions flagged")
        await g.locator("a", has_text="Free to try").click(); await expect(g.locator("h1")).to_contain_text("sales office"); await scatta("9-example")
        await g.get_by_role("button", name="Create the training").click(); await g.locator(".fasi .ora", has_text="Play").wait_for(timeout=30000); await g.wait_for_timeout(900); await g.screenshot(path=FOTO / "10-work-1440.png")
        await g.get_by_role("button", name="Stop").click(); await expect(g.locator(".lato h1")).to_have_text("Stopped before the end", timeout=30000)
        await g.goto(U + "#giro/" + VECCHIO); await expect(g.locator(".lato h1")).to_contain_text("To be reviewed"); await scatta("11-play")
        await g.get_by_role("button", name="Make it again").click(); await expect(g.locator("#obiettivo")).to_have_value(__import__("re").compile("five twenty-minute sessions")); print("make again:", g.url.partition("#")[2])
        await g.goto(U + "#crea/inesistente"); await expect(g.locator("h1")).to_contain_text("Which training")
        assert await g.locator(".errore").count() == 0
        spento = await b.new_page(viewport={"width": 1440, "height": 900}); await spento.route("**/api/**", lambda r: r.abort())
        await spento.goto(U); await expect(spento.locator("h1")).to_have_text("Training games, written by AI for one company at a time"); await spento.screenshot(path=FOTO / "12-off-1440.png")
        await spento.locator(".righe a").last.click(); await expect(spento.locator(".lato h1")).to_contain_text("To be reviewed")
        print("errors in the console:", errori); await b.close()
asyncio.run(main())
