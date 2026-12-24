import {AssegnaGioco} from './Percorsi.jsx';
import {useEffect, useRef, useState} from 'react';
import {dollari, durata, nomeRegola, perMissione, quando, storia, titoloDi} from './dati.js';
import {comeVa, Documento, Foto, Ic, Partite, Stato} from './pezzi.jsx';

// A finished training: four tabs. What is inside “Play” was written by the AI, this is only the frame.

export function Training(x) {
  const {scheda, s} = x;
  if (s.progetto && scheda === 'regole') return <Regole {...x}/>;
  if (s.progetto && scheda === 'prove' && s.giri.length) return <Prove {...x}/>;
  if (scheda === 'richiesta') return <Richiesta {...x}/>;
  return <Gioca {...x}/>;
}

/* The training is designed for a computer screen: if the frame is narrower, everything shrinks together. */
const LARGO = 980;
function Riquadro({src, titolo}) {
  const ref = useRef(null), [scala, setScala] = useState(1);
  useEffect(() => {
    const o = new ResizeObserver(([r]) => { const w = r.contentRect.width; setScala(w < 560 ? 1 : Math.min(1, w / LARGO)); });
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return <div className="riquadro" ref={ref}><iframe allow="fullscreen; autoplay" src={src} title={titolo} style={{width: `${100 / scala}%`, height: `${100 / scala}%`, transform: `scale(${scala})`}}/></div>;
}

const modo = r => r.impostazioni.modalita;
const tuttoSchermo = () => { const e = document.querySelector('.riquadro iframe'); e?.requestFullscreen?.().then(() => e.focus(), () => {}); };

function Gioca({s, giro, cartella, vai, rifai, rivedi, inizio, assegna, kit}) {
  const r = giro.riepilogo, p = giro.progetto;
  const suo = modo(r) === 'opus';
  return <main className={`due ${suo ? 'gioco3d' : ''}`}>
    <section className="centro gioca" aria-label="The training">{giro.ha_app ? <Riquadro src={`${cartella}app/index.html`} titolo={p?.esperienza.titolo || 'The training'}/>
      : <div className="vuoto"><p>Work stopped before the training was built, so there is nothing to play.</p></div>}</section>
    <aside className="lato">
      {kit.cambi?.length ? <div><h1>To be updated</h1><a className="link" href={'#aggiorna/' + kit.nome}>Compare the sources and update</a></div> : <Giudizio {...{s, r, rifai}}/>}
      {inizio.acceso && !kit.cambi?.length && r.stato === 'finito' && r.verifica?.assegnabile && r.versione_verifica === 2 && modo(r) !== 'finto' && <AssegnaGioco giro={r.id} {...{inizio, assegna, kit}}/>}
      {inizio.percorsi?.filter(x => x.generazioni.some(g => g.giro === r.id)).map(x => <a className="link" key={x.id} href={'#allenati/' + x.id}>Back to the path of {x.persona}</a>)}
      {r.integrazione && <p className="muto">{r.integrazione.tenuta ? 'The AI added the missing points and ran the tests again.' : 'An attempt to add the missing points was discarded. ' + r.integrazione.motivo}</p>}
      {p && <div><h2>{p.missioni.length} missions, about {p.esperienza.durata_minuti} minutes</h2><p>{p.esperienza.perche}</p></div>}
      <div className="fondo"><p className="muto">{suo ? `Published on ${quando(r.id)}. Written by Claude Opus 5.6 working on the code, not by the engine of this app` : <>Created on {quando(r.id)} in {durata(s.secondi)}</>}{suo ? '' : modo(r) === 'finto' ? ', with recorded answers' : modo(r) === 'abbonamento' ? ', with your subscription' : `, for ${dollari(s.costo)}`}.</p>
        {giro.ha_app && document.fullscreenEnabled && <button className="link" onClick={tuttoSchermo}>Play full screen</button>}
        {giro.ha_app && <a className="link" href={`${cartella}app/index.html`} target="_blank" rel="noreferrer">Open in a full page</a>}
        {!suo && <button className="link" onClick={rivedi}>Replay how it was made</button>}
        {giro.ha_rapporto && <a className="link" href={`${cartella}rapporto.html`} target="_blank" rel="noreferrer">Technical report</a>}</div>
    </aside>
    {s.giri.length > 0 && <Partite s={s} scegli={id => vai('prove', id)}/>}
  </main>;
}

function perche(m = '') {
  if (/login expired|claude auth login/i.test(m)) return 'Your Claude sign-in has expired. Run claude auth login in the Terminal and try again.';
  if (/^Stopped by hand/.test(m)) return "You stopped it. Whatever was ready is still here.";
  if (/^Spending cap/.test(m)) return 'It reached the spending limit and stopped by itself.';
  if (/refused/.test(m)) return 'The model did not want to answer this request. Try writing it in another way.';
  return 'Something broke along the way, it is not about what you wrote. The details are in the report.';
}

function Giudizio({s, r, rifai}) {
  const v = r.verifica, mancano = v?.punti.filter(p => !p.centrato) || [];
  if (s.stato !== 'finito') return <div><h1>{s.stato === 'fermato' ? 'Stopped before the end' : 'It did not work'}</h1><p>{perche(s.motivo)}</p>
    <button className="secondo" onClick={rifai}>Try again with the same request</button></div>;
  if (!v) return <div><h1>No final verdict</h1><p>This training was made before the check existed.</p></div>;
  if (v.assegnabile && r.versione_verifica !== 2) return <div><h1>Check to be updated</h1><button className="link" onClick={rifai}>Run the check again</button></div>;
  if (v.assegnabile) return <div><h1>Ready to be assigned</h1><p>{mancano.length ? `It meets ${v.punti.length - mancano.length} points of the request out of ${v.punti.length}. ${mancano.map(p => p.da_migliorare).join(' ')}` : `It meets all ${v.punti.length} points of the request.`}</p></div>;
  return <div><h1>To be reviewed before assigning it</h1>
    {mancano.length ? <><ul className="mancano">{mancano.slice(0, 3).map(p => <li key={p.id}>{p.da_migliorare || p.testo}</li>)}</ul>
      {rifai && <button className="secondo" onClick={rifai}>Make it again with {mancano.length === 1 ? 'this correction' : 'these corrections'}</button>}</> : rifai && <button className="secondo" onClick={rifai}>Try again</button>}
    {v.motivi?.filter(m => !m.startsWith('Points still open')).map(m => <p className="muto" key={m}>{m}</p>)}</div>;
}

const senzaProve = p => p.pezzi.filter(r => !p.prove.some(x => x.pezzo === r.id));
/* A rule can cite several documents: what counts is the one that really contains the sentence. */
const liscio = t => t.replace(/\*/g, '').replace(/\s+/g, ' ').toLowerCase();
const fonteDi = (kit, r) => (r.citazione && kit.fonti.find(f => liscio(f.testo).includes(liscio(r.citazione)))) || kit.fonti.find(f => r.fonte?.includes(f.nome));
const nomeFonte = (kit, r) => { const f = fonteDi(kit, r); return f ? titoloDi(f) : r.fonte; };

function Cita({kit, regola}) {
  return <>{regola.citazione && <blockquote>“{regola.citazione}”</blockquote>}<p className="fonte"><Ic n="doc" s={13}/>{nomeFonte(kit, regola)}</p></>;
}

function Voci({s, prove, vai}) {
  return <ul className="voci">{prove.map(p => { const c = storia(s, p.id).come;
    return <li key={p.id}><button disabled={c === 'spenta'} onClick={() => vai('prove', p.id)}><em>{p.id.replace(/^P/, '')}</em><span>{p.regola}</span><Stato come={c}/></button></li>; })}</ul>;
}

function Regole({s, kit, voce, vai}) {
  const p = s.progetto, r = p.pezzi.find(x => x.id === voce) || p.pezzi[0];
  const prove = p.prove.filter(x => x.pezzo === r.id), f = fonteDi(kit, r);
  const foglio = useRef(null);
  useEffect(() => { const e = foglio.current, t = e?.querySelector('.segnata'); if (e) e.scrollTop = t ? t.offsetTop - 60 : 0; }, [r.id]);
  return <main className="scelta">
    <nav className="indice" aria-label="The rules"><h2>{p.pezzi.length} rules</h2>
      {p.pezzi.map(x => { const c = comeVa(s, p.prove.filter(y => y.pezzo === x.id));
        return <button key={x.id} aria-current={x.id === r.id} onClick={() => vai('regole', x.id)}><i className={c}/><span>{nomeRegola(x)}{c === 'nessuna' && <small>No tests</small>}</span></button>; })}</nav>
    <section className="dettaglio">
      <div><h1>{nomeRegola(r)}</h1>{r.testo !== nomeRegola(r) && <p className="sotto">{r.testo}</p>}</div>
      <div className="affianca">
        <div><h2>{!prove.length ? 'Games' : prove.length === 1 ? 'The game that tests it' : `The ${prove.length} games that test it`}</h2>
          {prove.length ? <Voci s={s} prove={prove} vai={vai}/> : <p className="avviso"><Ic n="alt"/>No game tests this rule. It is worth checking it by hand, by playing.</p>}</div>
        {f && <div><h2>Where it comes from: {nomeFonte(kit, r)}</h2><article className="foglietto" ref={foglio} tabIndex={0}><Documento testo={f.testo} segna={r.citazione}/></article></div>}
      </div>
    </section>
  </main>;
}

function Prove({s, kit, cartella, voce, vai}) {
  const p = s.progetto, stati = Object.fromEntries(p.prove.map(x => [x.id, storia(s, x.id)]));
  const prova = p.prove.find(x => x.id === voce) || p.prove.find(x => stati[x.id].come === 'no') || p.prove.find(x => stati[x.id].come === 'corretta') || p.prove[0];
  const st = stati[prova.id], regola = p.pezzi.find(r => r.id === prova.pezzo), gruppi = perMissione(p);
  const gruppo = gruppi.find(g => g.prove.includes(prova)), altre = gruppo.prove.filter(x => x !== prova), scoperte = senzaProve(p);
  const giri = s.giri.filter(g => g.prove[prova.id]);
  return <main className="scelta">
    <nav className="indice largo" aria-label="The games">
      <div><h2 className="forte">The robot played {p.prove.length} games</h2><p className="muto">{s.giri.length === 1 ? 'One round' : `${s.giri.length} rounds`} on the same training the learner will use.</p></div>
      <ul className="giri">{s.giri.map((g, i) => g.totali && <li key={i}><span>{g.nome || `Round ${i + 1}`}</span><i><b style={{width: `${100 * g.passate / g.totali}%`}}/></i><em>{g.passate} of {g.totali}</em></li>)}</ul>
      <div>{gruppi.map(g => <div className="gruppo" key={g.id}><h3 className={g === gruppo ? 'ora' : ''}>{g.titolo}</h3><div>{g.prove.map(x =>
        <button key={x.id} className={stati[x.id].come} aria-current={x === prova} disabled={stati[x.id].come === 'spenta'} title={x.regola} aria-label={x.regola} onClick={() => vai('prove', x.id)}>{x.id.replace(/^P/, '')}</button>)}</div></div>)}</div>
      {scoperte.length > 0 && <div className="nota"><b><Ic n="alt"/>{scoperte.length === 1 ? 'One rule without tests' : `${scoperte.length} rules without tests`}</b>
        <ul>{scoperte.map(r => <li key={r.id}><button className="link" onClick={() => vai('regole', r.id)}>{nomeRegola(r)}</button></li>)}</ul><p>{scoperte.length === 1 ? 'Check it' : 'Check them'} by hand, by playing.</p></div>}
    </nav>
    <section className="dettaglio">
      <div><p className="muto">{gruppo.titolo}, game {prova.id.replace(/^P/, '')}</p><h1>{prova.regola}</h1></div>
      <ol className="tappe">{giri.map((g, i) => <li key={i} className={g.prove[prova.id].ok ? 'ok' : 'no'}><small>{g.nome || `Round ${i + 1}`}</small><b>{g.prove[prova.id].ok ? 'Passes' : i < giri.length - 1 ? 'Did not pass' : 'Does not pass'}</b></li>)}</ol>
      {st.come === 'corretta' && st.rotta.foto ? <div className="affianca foto2">
        <figure><figcaption>Before</figcaption><Scatto {...{cartella, p: st.rotta}}/></figure><figure><figcaption>After</figcaption><Scatto {...{cartella, p: st.ultima}}/></figure></div>
        : st.ultima?.foto && <Foto key={prova.id} cartella={cartella} prova={st.ultima}/>}
      <div className="affianca">
        {st.perche && <div><h2>{st.come === 'no' ? 'What is wrong' : 'What was wrong'}</h2><p>{st.perche}</p></div>}
        {regola && <div><h2>Where the rule comes from</h2><Cita kit={kit} regola={regola}/><button className="link" onClick={() => vai('regole', regola.id)}>Open the rule</button></div>}
      </div>
      {altre.length > 0 && <div><h2>The other games in this mission</h2><Voci s={s} prove={altre} vai={vai}/></div>}
    </section>
  </main>;
}
const Scatto = ({cartella, p}) => <a href={`${cartella}prove/${p.foto}`} target="_blank" rel="noreferrer"><img src={`${cartella}prove/${p.ritaglio || p.foto}`} alt="The screenshot of the test, opens full size"/></a>;

const PARTI = {progettazione: 'Design', costruzione: 'Build', smistamento: 'Understand the mistakes', correzione: 'Fix', rifinitura: "Polish the look", verifica: 'Check the request'};
function Richiesta({s, giro, kit, vai}) {
  const r = giro.riepilogo, v = r.verifica;
  return <main className="pagina">
    <section><h2>What you asked for</h2><p className="chiesto">{kit.obiettivo}</p>{r.richiesta && <p className="chiesto">{r.richiesta}</p>}{r.formato && <p>Chosen format: {r.formato}</p>}
      <p className="muto">{r.richiesta ? '' : "It is the goal written in the documents. "}Documents from {kit.azienda.split(',')[0]}: {kit.fonti.map(titoloDi).join(', ')}.</p></section>
    {v && <section><h2>Point by point</h2><ul className="punti">{v.punti.map(p => <li key={p.id}><span className={`stato ${p.centrato ? 'ok' : 'no'}`}>{p.centrato ? 'On target' : 'To be reviewed'}</span>
      <div>{p.testo}<small>{p.centrato ? p.riscontro : p.da_migliorare || p.riscontro}</small>
      {p.prove.length > 0 && <small className="quali">{p.prove.length === 1 ? 'Test' : 'Tests'}</small>}{p.prove.map(id => s.progetto?.prove.some(t => t.id === id) && <button className="link prova-link" key={id} aria-label={`Test ${id}`} onClick={() => vai('prove',id)}>{+id.replace(/\D/g, '') || id}</button>)}</div></li>)}</ul></section>}
    {r.costi_per_fase && <section><h2>What it costs</h2><ul className="costi">{Object.entries(r.costi_per_fase).map(([f, c]) => <li key={f}><span>{PARTI[f] || f}</span><em>{c.usd.toLocaleString('en-GB', {minimumFractionDigits: 3, maximumFractionDigits: 3})} $</em></li>)}
      <li><b>In all</b><em>{dollari(s.costo)}</em></li></ul>
      {modo(r) !== 'api' && <p className="muto">{modo(r) === 'finto' ? 'This is an estimate: with recorded answers you paid nothing.' : "This is the value at API prices: with the subscription you did not pay it separately."}</p>}</section>}
  </main>;
}
