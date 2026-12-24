import {useEffect, useState} from 'react';
import {perMissione, storia} from './dati.js';

// The pieces that come back on several screens: icons, document, screenshot of a test, row of games.

const SEGNI = {
  play: <path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>,
  ok: <path d="M3.5 8.5l3 3 6-7"/>,
  doc: <><path d="M4 1.8h5l3 3v9.4H4z"/><path d="M9 1.8v3h3"/></>,
  alt: <><path d="M8 2.2l6 11H2z"/><path d="M8 6.5v3M8 11.3v.2"/></>,
  x: <path d="M4 4l8 8M12 4l-8 8"/>
};
export const Ic = ({n, s = 16, w = 1.6}) => <svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={w}
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ic">{SEGNI[n]}</svg>;

export const Marchio = () => <a className="marchio" href="#"><i><Ic n="play" s={12}/></i><span>Training AI</span></a>;

/* The Markdown of the documents, just as much as needed to read it: headings, lists, bold. */
export function Documento({testo, segna}) {
  const blocchi = testo.split(/\n\s*\n|\n(?=#|- |\d+\. )/).map(b => b.replace(/\n\s*/g, ' ').trim()).filter(Boolean);
  const pulito = t => t.replace(/\*/g, '').toLowerCase();
  return blocchi.map((b, i) => {
    const t = b.replace(/^(#+|- )\s*/, '').split('**').map((x, j) => j % 2 ? <b key={j}>{x}</b> : x);
    const qui = segna && pulito(b).includes(pulito(segna));
    return b.startsWith('# ') ? <h2 key={i}>{t}</h2> : b.startsWith('#') ? <h3 key={i}>{t}</h3>
      : <p key={i} className={`${/^(-|\d+\.) /.test(b) ? 'voce' : ''} ${qui ? 'segnata' : ''}`}>{t}</p>;
  });
}

/* The real screenshot of a test, with a frame on the point that decided it. */
export function Foto({cartella, prova}) {
  const [vista, setVista] = useState(null);
  useEffect(() => {
    if (!prova?.foto) return;
    let vivo = true;
    const img = new Image();
    img.onload = () => vivo && setVista(prova);
    img.src = `${cartella}prove/${prova.foto}`;
    return () => { vivo = false; };
  }, [cartella, prova?.foto, prova?.ok]); // eslint-disable-line
  const f = vista?.fuoco;
  return <div className={`foto ${vista && !vista.ok ? 'rotta' : ''}`}>
    {vista && <img src={`${cartella}prove/${vista.foto}`} alt="The training’s screen during the test"/>}
    {f && <i style={{left: `${f.x / 12.8}%`, top: `${f.y / 8.6}%`, width: `${f.width / 12.8}%`, height: `${f.height / 8.6}%`}}/>}
  </div>;
}

/* All the robot’s games: one row per round, one box per test, grouped by mission. */
const DETTO = {ok: 'passes', no: 'does not pass', corretta: 'fixed', spenta: 'to be played', gioca: 'being played'};
export function Partite({s, scelta, scegli}) {
  const p = s.progetto;
  if (!p) return null;
  const gruppi = perMissione(p), giri = s.giri.length ? s.giri : [{prove: {}, nome: 'First round'}];
  const come = (g, n, id) => {
    const e = g.prove[id];
    if (!e) return 'spenta';
    if (n === s.giro && s.inGioco === id) return 'gioca';
    return !e.ok ? 'no' : n && giri[n - 1].prove[id]?.ok === false ? 'corretta' : 'ok';
  };
  return <section className="partite" aria-label="The robot’s games">
    <div className="testina"><h2>{p.prove.length} games played by the robot{giri.length > 1 && `, in ${giri.length} rounds`}</h2>
      <ul className="legenda"><li><i data-s="ok"/>Passes</li><li><i data-s="no"/>Does not pass</li><li><i data-s="corretta"/>Fixed</li></ul></div>
    <div className="scorre"><div className="griglia">
      <div className="riga nomi"><span/>{gruppi.map(g => <b key={g.id} style={{flexGrow: g.prove.length}} className={g.prove.some(x => x.id === scelta) ? 'ora' : ''}>{g.titolo}</b>)}</div>
      {giri.map((g, n) => <div className="riga" key={n}>
        <span>{g.nome || `Round ${n + 1}`}<em>{g.totali ? `${g.passate}/${g.totali}` : ''}</em></span>
        {gruppi.map(m => <div key={m.id} style={{flexGrow: m.prove.length}}>{m.prove.map(x => {
          const c = come(g, n, x.id), nota = `${x.regola}: ${DETTO[c]}`;
          return scegli ? <button key={x.id} data-s={c} title={nota} aria-label={`${g.nome || `Round ${n + 1}`}, ${nota}`} disabled={c === 'spenta'} onClick={() => scegli(x.id)}/>
            : <i key={x.id} data-s={c} title={nota}/>;
        })}</div>)}
      </div>)}
    </div></div>
  </section>;
}

export const Stato = ({come}) => <span className={`stato ${come}`}>{{ok: 'Passes', corretta: 'Fixed, now passes', no: 'Does not pass', spenta: 'Not played'}[come]}</span>;
export const comeVa = (s, prove) => {
  const c = prove.map(p => storia(s, p.id).come);
  return !c.length ? 'nessuna' : c.includes('no') ? 'no' : c.every(x => x === 'spenta') ? 'spenta' : c.includes('corretta') ? 'corretta' : 'ok';
};
