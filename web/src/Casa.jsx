import {useState} from 'react';
import {quando, titoloDi} from './dati.js';
import {conosciuta} from './Azienda.jsx';
import {cartella} from './dati.js';
import {Ufficio} from './Ufficio.jsx';
import {Ic} from './pezzi.jsx';

// The home page: which training to start from, and the ones already made. One main choice at a time.

export const nomeAzienda = k => k.azienda.split(',')[0];

export function Casa({inizio, crea, proponi, proponendo, esempio}) {
  const a = inizio.azienda, nota = conosciuta(a), [testo, setTesto] = useState('');
  const collegato = inizio.acceso && !inizio.manca.abbonamento, esempi = inizio.kit.filter(k => !k.vostro);
  const pronto = inizio.giri.find(g => g.modalita === 'opus' && g.assegnabile), scena = pronto && <InScena {...{pronto, inizio}}/>;
  return <main className="casa">
    {!inizio.acceso ? <><Testa h="Training games, written by AI for one company at a time" p="You describe your company and the mistake that costs you most. The AI writes the quiz or the game on the spot, and a robot plays it before your people do."/>{scena}<ComeNasce/></>
      : a.proposte ? <Proposte {...{a, crea, proponi, proponendo, collegato}}/>
      : nota ? <Primo {...{a, crea, proponi, proponendo, collegato}}/> : <Inizio {...{scena, esempio}}/>}
    {inizio.acceso && (nota || a.proposte) && <form className="scrivi" onSubmit={e => { e.preventDefault(); crea({obiettivo: testo}); }}>
      <label htmlFor="scrivi">Or write yourself what they need to learn</label>
      <div><input id="scrivi" value={testo} maxLength={4000} required minLength={5} onChange={e => setTesto(e.target.value)} placeholder="For example: answering a complaint"/><button className="secondo">Next</button></div></form>}
    {inizio.acceso && (nota || a.proposte) && scena && <section className="sezione"><h2>Ready to play</h2>{scena}</section>}
    {inizio.acceso && <Cambi inizio={inizio}/>}
    <Fatti inizio={inizio}/>
    {inizio.acceso && <section className="sezione"><h2>Examples to try</h2><p className="muto">Made-up companies, with their documents.</p>
      <ul className="righe">{esempi.map(k => <li key={k.nome}><a href={`#crea/${encodeURIComponent(k.nome)}`}><b>{k.titolo.split(':')[0]}</b><span>{nomeAzienda(k)}</span><em>{k.registrato ? 'Free to try' : ''}</em></a></li>)}</ul></section>}
  </main>;
}

const Testa = ({h, p}) => <div className="testa-casa"><h1>{h}</h1><p>{p}</p></div>;

function Proposte({a, crea, proponi, proponendo, collegato}) {
  const [prima, ...altre] = a.proposte.elenco;
  const fonte = p => a.documenti.find(d => p.documenti.includes(d.nome));
  return <>
    <Testa h="Which training shall we start with?" p="Here are three suggestions, based on what you told me."/>
    <section className="lastra"><div><h2>{prima.titolo}</h2><p>{prima.perche}</p></div>
      <div className="perche">{prima.frase && <><p>It comes from this sentence of yours</p><blockquote>“{prima.frase}”</blockquote></>}
        <dl><div><dt>Who it is for</dt><dd>{prima.per_chi}</dd></div><div><dt>How long it takes</dt><dd>{prima.minuti} minutes</dd></div>{fonte(prima) && <div><dt>Document</dt><dd>{titoloDi(fonte(prima))}</dd></div>}</dl></div>
      <button className="chiaro" onClick={() => crea(prima)}>Create this training</button></section>
    <ul className="altre">{altre.map((p, i) => <li key={i}><div><h3>{p.titolo}</h3><p>{p.perche}</p></div><span>{p.per_chi}, {p.minuti} minutes</span><button className="secondo" onClick={() => crea(p)} aria-label={`Create: ${p.titolo}`}>Create</button></li>)}</ul>
    {a.proposte.vecchie && <p className="avviso-riga">You have changed the company profile since these suggestions. {collegato && <button className="link" disabled={proponendo} onClick={proponi}>{proponendo ? 'Redoing them…' : 'Redo the suggestions'}</button>}</p>}
  </>;
}

/* The company has described itself but the AI has not suggested anything yet: start from the mistake they wrote. */
function Primo({a, crea, proponi, proponendo, collegato}) {
  const e = a.profilo.errore;
  return <>
    <Testa h="Which training shall we start with?" p={e ? "With the mistake that costs you most, which is the first one to remove." : 'From the company profile I can suggest your first three.'}/>
    <section className="lastra">
      {e ? <div className="perche grande"><p>You wrote</p><blockquote>“{e}”</blockquote></div>
        : <div><h2>The mistake that costs you most is missing</h2><p>It is the answer the first training comes from. Two lines are enough.</p></div>}
      <div className="fila">{collegato && <button className="chiaro" disabled={proponendo} onClick={proponi}>{proponendo ? 'Reading answers and documents…' : 'Suggest three trainings'}</button>}
        {e ? <button className={collegato ? 'link' : 'chiaro'} onClick={() => crea({obiettivo: `No longer makes this mistake: ${e}`, errore: e})}>Create a training on this</button>
          : <a className={collegato ? 'link' : 'chiaro'} href="#azienda/4">Answer</a>}</div>
      {!collegato && <p className="piccolo">To have the AI suggest trainings, connect your subscription: type “claude auth login” in the Terminal and reload the page.</p>}
    </section></>;
}

/* What the public version cannot do live: how a training comes to life when the engine is on. */
function ComeNasce() {
  return <section className="sezione"><h2>How a training is born</h2>
    <ol className="come-nasce">
      <li><h3>You describe the company</h3><p>What you do, who works there, which tools you use, the mistake that costs you most. Add your procedures as they are, even untidy ones.</p></li>
      <li><h3>The AI writes it on the spot</h3><p>It takes the rules out of your documents and chooses the format that fits: a quiz, a simulated conversation, a copy of your management system, a game.</p></li>
      <li><h3>A robot plays it first</h3><p>One game for every rule, in a real browser. Where a game fails the AI fixes the training, and the robot plays again.</p></li>
    </ol>
    <p className="muto">This public version plays the two examples below, already recorded. The engine that writes new ones runs on a computer connected to a Claude account, so here it is off.</p></section>;
}

/* The finished game, with its moving office. */
function InScena({pronto, inizio}) {
  const vai = `#giro/${encodeURIComponent(pronto.id)}`;
  return <section className="in-scena"><Ufficio foto={pronto.foto && `${cartella(pronto.id, inizio.acceso)}prove/${pronto.foto}`} nome="Company Z Systems"/>
    <div><h2>{pronto.titolo}</h2><p>A 3D office where someone tries to trick you five times: by email, on your mobile, at the door.</p>
      <a className="primo" href={vai}><Ic n="play"/>Play</a><small>Eight minutes, on a computer or a phone</small></div></section>;
}

function Inizio({scena, esempio}) {
  return <>
    <Testa h="Your first training" p={scena ? 'Try one that is ready, then create one for your company.' : 'I don’t know your company yet. There are two ways to start.'}/>
    {scena}
    <div className="due-modi"><section className="lastra"><div><h2>Tell me about the company</h2><p>Five questions. Then the trainings will use your names, your tools and your cases.</p></div><a className="chiaro" href="#azienda/1">Start</a></section>
      <section><h2>Create one now</h2><p>Write what they need to learn and add a document. You can answer the questions another time.</p><a className="secondo" href="#crea">Write what you need</a></section></div>
    <p className="guarda">Want to see how it looks when everything is filled in? <button className="link" onClick={() => esempio(true)}>Open a sample company</button></p></>;
}

function esito(g) {
  if (g.stato === 'in_corso') return ["The AI is building it", 'ora'];
  if (g.stato !== 'finito') return [g.stato === 'fermato' ? 'Stopped halfway' : 'Failed', 'spenta'];
  return g.assegnabile ? ['Ready', 'ok'] : ['To be reviewed', 'no'];
}

function Fatti({inizio}) {
  const [tutti, setTutti] = useState(false), {giri} = inizio;
  if (!giri.length) return null;
  const di = g => { const k = inizio.kit.find(x => x.nome === g.kit); return k ? nomeAzienda(k) : ''; };
  return <section className="sezione"><div className="testina"><h2>Trainings already made</h2>
    {giri.length > 3 && <button className="link" onClick={() => setTutti(!tutti)}>{tutti ? 'Show fewer' : `Show all, ${giri.length}`}</button>}</div>
    <ul className="righe">{(tutti ? giri : giri.slice(0, 3)).map(g => { const [detto, come] = inizio.kit.find(k => k.nome === g.kit)?.cambi?.length ? ['To be updated', 'no'] : esito(g);
      return <li key={g.id}><a href={`#giro/${encodeURIComponent(g.id)}`}><b>{g.titolo || g.richiesta?.split('\n')[0] || 'Untitled'}</b><span>{di(g)}, {quando(g.id)}</span><em className={`punto ${come}`}>{detto}</em></a></li>; })}</ul></section>;
}

function Cambi({inizio}) {
  const vecchi = inizio.kit.filter(k => k.cambi?.length && !k.rinnovo?.sostituito);
  if (!vecchi.length) return null;
  return <section className="sezione"><h2>Changed documents</h2>
    <p className="muto">The assignments affected are on hold. Choose which version to prepare.</p>
    <ul className="righe">{vecchi.map(k => <li key={k.nome}><a href={'#aggiorna/' + k.nome}>
      <b>{k.titolo}{k.rinnovo?.avviso && <small> · {k.rinnovo.avviso}</small>}</b><span>{k.cambi.map(d => d.titolo).join(', ')}</span>
      <em className="punto no">{inizio.percorsi.filter(r => r.kit === k.nome).length} assignments</em></a></li>)}</ul>
  </section>;
}
