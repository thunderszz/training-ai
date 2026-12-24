"""The report of a run, in static HTML: rules checked, failed tests, time and cost."""
from __future__ import annotations

import html
from pathlib import Path

E = lambda s: html.escape(str(s if s is not None else ""))

CSS = """
:root{--bg:#f4f4f1;--ink:#111;--mute:#6b6b66;--line:#e4e4de;--ok:#0f8a5f;--okbg:#e2f3eb;--bad:#e0453a;--badbg:#fde8e6;--warn:#8a6500;--warnbg:#fff4c2}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 Inter,system-ui,sans-serif;padding:28px max(4vw,16px)}
.w{max-width:1100px;margin:0 auto}h1,h2{font-family:Manrope,Inter,system-ui,sans-serif;font-weight:800;letter-spacing:-.03em;margin:0 0 10px}
h1{font-size:34px}h2{font-size:21px;margin-top:28px}.mute{color:var(--mute)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:18px 0}
.k{background:#fff;border-radius:22px;padding:16px 18px}.k.dark{background:var(--ink);color:#fff}.k p{margin:0;font-size:13px;color:var(--mute)}.k.dark p{color:#b9b9b2}
.k b{display:block;font:800 32px/1.1 Manrope,Inter,sans-serif;letter-spacing:-.04em;margin-top:4px}
.p{background:#fff;border-radius:22px;padding:18px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:top;font-size:14px}
th{font-size:12.5px;color:var(--mute);font-weight:600}.t{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:99px}
.ok{background:var(--okbg);color:var(--ok)}.no{background:var(--badbg);color:var(--bad)}.so{background:var(--warnbg);color:var(--warn)}
a{color:inherit}.btns a{display:inline-block;background:var(--ink);color:#fff;text-decoration:none;border-radius:99px;padding:9px 18px;font-weight:600;margin-right:8px}
.btns a.g{background:#fff;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--line)}ul{padding-left:18px}li{margin:4px 0}
"""


def scrivi_rapporto(cartella: Path, stato: dict, progetto: dict | None):
    giri = stato.get("giri_prove", [])
    ultimo = giri[-1] if giri else None
    esp = (progetto or {}).get("esperienza", {})
    imp = stato.get("impostazioni", {})
    sospese = {s["id"]: s["motivo"] for s in stato.get("sospese", [])}
    tag_stato = {"finito": "so", "fermato": "so", "errore": "no"}.get(stato["stato"], "so")

    kpi = [
        ("Tests passed", f"{ultimo['passate']}/{ultimo['totali']}" if ultimo else "—", True),
        ("Rounds of fixes", stato.get("correzioni", 0), False),
        ("Cost of the run", f"${stato.get('costo_usd', 0):.3f}", False),
        ("Time", f"{stato.get('secondi', 0):.0f} s", False),
    ]
    righe = []
    for pr in (progetto or {}).get("prove", []):
        celle = []
        for g in giri:
            r = next((x for x in g["prove"] if x["id"] == pr["id"]), None)
            if r is None:
                celle.append('<td class="mute">—</td>')
            else:
                shot = f' <a href="prove/{E(r.get("screenshot"))}" class="mute">screenshot</a>' if r.get("screenshot") else ""
                celle.append(f'<td><span class="t {"ok" if r["ok"] else "no"}">{"passes" if r["ok"] else "fails"}</span>{shot}</td>')
        ultimo_r = next((x for x in (ultimo or {}).get("prove", []) if x["id"] == pr["id"]), None)
        nota = ""
        if pr["id"] in sospese:
            nota = f'<span class="t so">test suspended</span> {E(sospese[pr["id"]])}'
        elif ultimo_r and not ultimo_r["ok"]:
            nota = E(f"{ultimo_r['dove']}: {ultimo_r['visto']}")
        righe.append(f"<tr><td><b>{E(pr['id'])}</b></td><td>{E(pr['regola'])}<br><span class='mute'>{E(pr['pezzo'])}</span></td>{''.join(celle)}<td>{nota}</td></tr>")
    intest_giri = "".join(f"<th>{E(g.get('nome') or f'Round {i}')}</th>" for i, g in enumerate(giri))

    pezzi = "".join(f"<li><b>{E(p['id'])}</b> {E(p['testo'])} <span class='mute'>— {E(p['fonte'])}</span></li>"
                    for p in (progetto or {}).get("pezzi_di_sapere", []))
    missioni = "".join(f"<li><b>{E(m['titolo'])}</b> — {E(m['consegna'])}</li>" for m in (progetto or {}).get("missioni", []))
    costi = "".join(f"<tr><td>{E(f)}</td><td>{d['chiamate']}</td><td>{d['input']:,}</td><td>{d['output']:,}</td><td>${d['usd']:.4f}</td></tr>"
                    for f, d in stato.get("costi_per_fase", {}).items())
    contratto = "".join(f"<li>{E(x)}</li>" for x in (progetto or {}).get("_problemi_contratto", []))
    apertura = (ultimo or {}).get("apertura") or {}
    ap = ("<span class='t ok'>opens without errors</span>" if apertura.get("ok")
          else f"<span class='t no'>problems when it opens</span> {E('; '.join(apertura.get('errori_console') or []))}") if ultimo else ""

    verifica = stato.get("verifica")
    if verifica:
        giudizio = "Ready to be assigned" if verifica["assegnabile"] else "To be reviewed before assigning"
        classe = "ok" if verifica["assegnabile"] else "so"
        punti = []
        for punto in verifica["punti"]:
            esito = "On target" if punto["centrato"] else "To be reviewed"
            prove = ", ".join(punto["prove"])
            punti.append(f"<tr><td>{E(punto['testo'])}</td><td>{esito}</td>"
                         f"<td>{E(punto['riscontro'])} {E(prove)}</td><td>{E(punto['da_migliorare'])}</td></tr>")
        motivi = "".join(f"<li>{E(m)}</li>" for m in verifica["motivi"])
        copertura = (f"<h2>Check of the request</h2><p class='t {classe}'>{giudizio}</p><ul>{motivi}</ul>"
                     "<div class='p' style='overflow-x:auto'><table><thead><tr><th>Point of the brief</th>"
                     "<th>Outcome</th><th>Where it shows in the game</th><th>Suggested change</th></tr></thead>"
                     f"<tbody>{''.join(punti)}</tbody></table></div>")
    else:
        copertura = "<h2>Check of the request</h2><p>Check incomplete. Whether it can be assigned is still to be decided.</p>"

    rif = stato.get("rifinitura")
    rifinitura = ""
    if rif:
        fatto = {True: "Touch-ups kept.", False: "Touch-ups undone: they broke a test."}.get(rif.get("tenuta"), "No touch-ups.")
        voci = "".join(f"<li><b>{E(i['dove'])}</b> {E(i['problema'])} {E(i['cosa_fare'])}</li>" for i in rif["interventi"])
        rifinitura = f"<h2>Polishing the look</h2><div class='p'><p>{E(rif['giudizio'])} {fatto}</p><ul>{voci}</ul></div>"

    pagina = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Report · {E(esp.get('titolo') or stato['kit'])}</title><style>{CSS}</style></head><body><div class="w">
<p class="mute">Report of run <b>{E(stato['id'])}</b> · kit “{E(stato['kit'])}” · <span class="t {tag_stato}">{E(stato['stato'])}</span></p>
<h1>{E(esp.get('titolo') or 'Run without a design')}</h1>
<p class="mute">{E(esp.get('formato', ''))}{' — ' + E(esp.get('perche')) if esp.get('perche') else ''}</p>
{f"<p><span class='t no'>{E(stato.get('motivo'))}</span></p>" if stato.get('motivo') else ''}
{copertura}
<div class="kpis">{''.join(f'<div class="k{" dark" if d else ""}"><p>{E(t)}</p><b>{E(v)}</b></div>' for t, v, d in kpi)}</div>
<div class="btns"><a href="app/index.html" target="_blank">Open the generated app</a><a class="g" href="specifica.md" target="_blank">Specification</a><a class="g" href="events.jsonl" target="_blank">Log</a></div>
<p class="mute" style="margin-top:14px">Models: designer {E(imp.get('progettista'))}, builder {E(imp.get('costruttore'))} · mode {E(imp.get('modalita'))} · {ap}</p>
{rifinitura}
<h2>Rules checked</h2><div class="p" style="overflow-x:auto"><table><thead><tr><th>Test</th><th>Rule and piece of knowledge</th>{intest_giri}<th>What can be seen</th></tr></thead><tbody>{''.join(righe) or '<tr><td colspan=4 class=mute>No tests run.</td></tr>'}</tbody></table></div>
{f"<h2>Warnings on the contract</h2><div class='p'><ul>{contratto}</ul></div>" if contratto else ''}
<h2>Pieces of knowledge extracted</h2><div class="p"><ul>{pezzi or '<li class=mute>—</li>'}</ul></div>
<h2>Missions</h2><div class="p"><ul>{missioni or '<li class=mute>—</li>'}</ul></div>
<h2>Where the money went</h2><div class="p"><table><thead><tr><th>Phase</th><th>Calls</th><th>Tokens read</th><th>Tokens written</th><th>Cost</th></tr></thead><tbody>{costi or '<tr><td colspan=5 class=mute>No calls.</td></tr>'}</tbody></table>
<p class="mute" style="margin:10px 0 0">With the fake model the tokens are estimated and nothing is paid. With the subscription the tokens are real and the cost is what they would have cost through the API: it uses up the plan's limits, not money.</p></div>
</div></body></html>"""
    (cartella / "rapporto.html").write_text(pagina, encoding="utf-8")
