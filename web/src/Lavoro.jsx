import {useEffect, useState} from 'react';
import {FASI, dollari, durata, nomeRegola, storia} from './dati.js';
import {comeVa, Documento, Foto, Ic, Partite} from './pezzi.jsx';

const fallite = s => s.progetto ? s.progetto.prove.filter(p => storia(s, p.id).come === 'no') : [];
const prove = n => n === 1 ? 'one test' : `${n} tests`;

export function Lavoro({s, giro, kit, cartella, dalVivo}) {
  const p = s.progetto, gioco = s.inGioco && p?.prove.find(x => x.id === s.inGioco);
  const rotte = fallite(s).length, giocate = Object.keys(s.giri[s.giro]?.prove || {}).length;
  const [titolo, sotto] = {
    lettura: ['Reads the documents', `${kit.fonti.length} documents from ${kit.azienda.split(',')[0]}`],
    progettazione: ['Looks for what to teach', 'Then decides the missions and how to put them to the test'],
    costruzione: ['Builds the training', p?.esperienza.titolo],
    prove: [gioco ? `Plays game ${giocate} of ${p.prove.length}` : 'Starts playing', gioco?.regola || 'Opens the training in a real browser'],
    smistamento: [`Looks into why ${prove(rotte)} ${rotte === 1 ? 'fails' : 'fail'}`, 'The training may be wrong, or the test itself'],
    correzione: ['Fixes the training', `${prove(rotte)} to get passing`],
    rifinitura: ["Polishes the look", 'Looks at the screenshots and touches up what jars'],
    verifica: ['Compares it with your request', 'Point by point']
  }[s.fase] || ['Getting ready', ''];
  return <main className="tre">
    <Fasi s={s} kit={kit}/>
    <section className="centro"><div className="detto"><h1>{titolo}</h1><p>{sotto}</p></div><Scena {...{s, giro, kit, cartella}}/></section>
    <Lato {...{s, giro, dalVivo}}/>
    <Partite s={s}/>
  </main>;
}

function Scena({s, giro, kit, cartella}) {
  const rotta = fallite(s)[0];
  if (s.fase === 'prove' && s.inGioco) return <Foto cartella={cartella} prova={s.giri[s.giro]?.prove[s.inGioco]}/>;
  if (rotta && ['smistamento', 'correzione'].includes(s.fase)) {
    const st = storia(s, rotta.id);
    return <><Foto cartella={cartella} prova={st.rotta}/><p className="didascalia"><b>{rotta.regola}.</b> {st.perche}</p></>;
  }
  if (s.fase === 'verifica') return <div className="carta cita"><p>{giro.riepilogo.richiesta || kit.obiettivo}</p></div>;
  if (s.progetto) return <div className="carta"><h2>{s.progetto.esperienza.titolo}</h2>
    <ol className="missioni">{s.progetto.missioni.map(m => <li key={m.id}>{m.titolo}</li>)}</ol></div>;
  return <div className="carta leggio">{kit.fonti.map(f => <article key={f.nome}><Documento testo={f.testo}/></article>)}</div>;
}

const BREVI = {lettura: 'Reads the documents', progettazione: 'Design', costruzione: 'Build', prove: 'Play and test', smistamento: 'Find the mistakes', correzione: 'Fix', rifinitura: 'Polish', verifica: 'Check the request'};
function Fasi({s, kit}) {
  const p = s.progetto, ultimo = s.giri.filter(g => g?.totali).at(-1), n = Object.keys(s.verdetti).length;
  const detto = {lettura: `${kit.fonti.length} documents`, progettazione: p && `${p.pezzi.length} rules, ${p.missioni.length} missions`,
    prove: ultimo && `${ultimo.passate} of ${ultimo.totali}`, smistamento: n > 0 && `${n} to fix`};
  return <nav className="fasi" aria-label="Where it is at"><ol>{FASI.map((f, i) => {
    const ora = f.id === s.fase, fatta = !ora && s.fasi.has(f.id);
    return <li key={f.id} className={ora ? 'ora' : fatta ? 'fatta' : ''} aria-current={ora ? 'step' : undefined}>
      <i>{fatta ? <Ic n="ok" s={12} w={2.2}/> : i + 1}</i><span>{BREVI[f.id]}{s.fasi.has(f.id) && detto[f.id] && <small>{detto[f.id]}</small>}</span></li>;
  })}</ol></nav>;
}

function Lato({s, giro, dalVivo}) {
  const m = /^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/.exec(giro.riepilogo.id || '');
  const inizio = m && new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  const [adesso, setAdesso] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAdesso(Date.now()), 1000); return () => clearInterval(t); }, []);
  const secondi = dalVivo && inizio ? Math.max(s.secondi, (adesso - inizio) / 1000) : s.secondi;
  const imp = giro.riepilogo.impostazioni, p = s.progetto;
  return <aside className="lato">
    <div><p className="muto">At work for</p><p className="grande">{durata(secondi)}</p>
      <p className="muto">{imp.modalita === 'finto' ? `Recorded answers: you spend nothing. ${s.costo ? `With real models it would be ${dollari(s.costo)}.` : ''}`
        : imp.modalita === 'abbonamento' ? 'It uses your subscription.' : `Spent ${dollari(s.costo)}, at most ${dollari(imp.tetto_giro_usd)}.`}</p></div>
    {p && <div><h2>{p.pezzi.length} rules found</h2><ul className="regole">{p.pezzi.map(r => {
      const c = comeVa(s, p.prove.filter(x => x.pezzo === r.id));
      return <li key={r.id}><i className={c}/>{nomeRegola(r)}{c === 'nessuna' && <small>no tests</small>}</li>;
    })}</ul></div>}
  </aside>;
}
