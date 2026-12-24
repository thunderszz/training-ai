# Training AI

You describe your company and the mistake that costs you most. The AI writes the training on the spot, as a quiz, a simulated conversation, a copy of your management system or a game, and a robot plays it before your people do.

**Live demo: _link added after deployment_** (it plays two trainings already made; the engine that writes new ones runs locally)

![The home page of the demo](docs/home.png)

## The idea

Company training is usually the same slides for everybody. Here every training is written for one company, from its own words and documents:

1. **You describe the company.** Five short questions: what you do, who works there, which tools you use, the mistake that costs you most, the documents you have. Untidy ones are fine.
2. **The AI designs it.** It takes the rules out of the documents, each with the sentence it comes from, and picks the format that fits the goal. A rule whose sentence is not in the documents is refused.
3. **The AI builds it.** It writes a working web page with missions, mistakes and their consequences.
4. **A robot plays it.** One game for every rule, in a real browser. Where a game fails, the AI fixes the training and the robot plays again.
5. **A last check** compares the result with every point of the request. A training that misses one cannot be assigned.

Once people have played, you see who made which mistake. When a document changes, the trainings that quote it are marked as out of date.

## What is real today

| Part | Status |
| --- | --- |
| Engine: design, build, robot games, fixes, final check | Written. It runs end to end with recorded model answers, free of charge |
| The same engine with live Claude models | Connected (Claude subscription or API key), not tried yet on a full training |
| “The first week in GX” in the demo | Made by the engine with recorded answers. Costs in its report are computed on those answers: nothing was paid |
| “One of those days” in the demo | A 3D game written with Claude Opus 5.6 working on the code, outside the engine. The robot games are real: 29 out of 29 pass |
| Company profile, documents, assignments, results | Work in the local version. Not in the public demo, which has no server |

![A 3D office where someone tries to trick you](docs/game.png)

![A copy of the management system, with the games played by the robot](docs/simulator.png)

## Run it

Python 3.12 and Node 22:

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/playwright install chromium
npm ci --prefix web && npm run build --prefix web
.venv/bin/uvicorn --app-dir backend app:app --port 8794    # http://127.0.0.1:8794/app/
```

The engine from the command line, with recorded answers:

```sh
cd harness && ../.venv/bin/python -m tai_harness ../kits/wholesaler
```

`--modelli abbonamento` uses a Claude subscription through Claude Code, `--modelli api` an API key. Every run has a spending cap (`--tetto`, in dollars).

The server is meant for one person on their own computer: it has no accounts, so do not expose it to the internet.

## Tests

```sh
.venv/bin/python scripts/prova_azienda.py                  # profile, documents, suggestions
.venv/bin/python scripts/prova_percorsi.py                 # assignments, updates, results
.venv/bin/python scripts/prova_schermate.py /tmp/screens   # onboarding and creation in a browser (after one run of the wholesaler kit)
npm run gioco --prefix web && .venv/bin/python scripts/pubblica_gioco.py   # the robot plays the 3D game
```

They work on temporary data and never call a model.

## How it is built

| Folder | Content |
| --- | --- |
| `harness/` | the engine (Python, Claude, Playwright) |
| `backend/` | FastAPI: profile, runs, assignments |
| `web/src/` | the interface (React, Vite) |
| `web/gioco/` | the 3D game (Three.js) |
| `web/public/demo/` | the two trainings recorded for the public demo |
| `kits/` | three made-up companies with their documents |

The interface, texts, prompts, tests and comments are in English. The code was first written in Italian and identifiers still are. The main ones:

| Italian | English | Italian | English |
| --- | --- | --- | --- |
| `azienda` | company | `progettista` | designer |
| `giro` | run | `costruttore` | builder |
| `prova` | test, robot game | `rifinitura` | polish |
| `regola`, `pezzo` | rule | `verifica` | final check |
| `missione` | mission | `percorso` | assignment |
| `finto` | recorded answers | `abbonamento` | subscription |

All companies, people and documents are made up.
