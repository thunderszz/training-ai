import {useState} from 'react';
import {titoloDi} from './dati.js';
import {nomeAzienda} from './Casa.jsx';
import {Carica} from './Azienda.jsx';
import {Documento} from './pezzi.jsx';

// The last page before creating: what they learn, for whom, with which documents and which model.

const MODELLI = [
  {id: 'finto', nome: 'Free trial', nota: "Recorded answers: it always makes the same training and costs nothing."},
  {id: 'abbonamento', nome: 'Your Claude subscription', nota: 'It uses up your plan’s limits.'},
  {id: 'api', nome: 'Paid API', nota: 'A $0.70 threshold, checked after every call. The cost can go over it.'}
];

export function Crea({inizio, kit, partenza, avvia, assegna, aggiorna, setErrore}) {
  const documenti = kit ? kit.fonti.filter(f => !kit.vostro || f.nome !== 'azienda.md') : inizio.azienda.documenti;
  const [t, setT] = useState({obiettivo: '', per_chi: '', minuti: 15, ...partenza});
  const [tolti, setTolti] = useState(() => partenza.documenti ? documenti.map(d => d.nome).filter(n => !partenza.documenti.includes(n)) : []);
  // The paid API is never chosen automatically.
  const [modello, setModello] = useState(kit?.registrato ? 'finto' : 'abbonamento');
  const [libero, setLibero] = useState(!kit && !!partenza.libero);
  const [nomi, setNomi] = useState(partenza.nomi || '');
  const [automatico, setAutomatico] = useState(false);
  const [parte, setParte] = useState(false);
  const scelte = MODELLI.filter(m => m.id !== 'finto' || kit?.registrato), blocco = inizio.manca[modello];
  const cambia = campo => e => setT({...t, [campo]: e.target.value});
  const minuti = [...new Set([5, 10, 15, 20, 30, +t.minuti])].sort((a, b) => a - b);

  const invia = async e => {
    e.preventDefault(); setParte(true);
    const obiettivo = t.obiettivo.trim();
    const nuovo = {obiettivo, automatico, titolo: t.titolo || '', per_chi: t.per_chi, errore: t.errore || '', minuti: +t.minuti,
      documenti: documenti.map(d => d.nome).filter(n => !tolti.includes(n))};
    if (libero) await assegna({nuovo, persone: nomi.split(/[,;\n]/).filter(n => n.trim())});
    else await avvia({modalita: modello, ...(kit ? {kit: kit.nome, richiesta: obiettivo === kit.obiettivo ? '' : obiettivo} : {nuovo})});
    setParte(false);
  };
  return <main className="crea"><form onSubmit={invia}>
    <div className="testa-casa"><h1>{kit && !kit.vostro ? kit.titolo.split(':')[0] : 'Before creating'}</h1>
      <p>{kit && !kit.vostro ? `An example with ${nomeAzienda(kit)}, a made-up company.` : "Check that this is what you need. Then the AI builds it and tests it by itself."}</p></div>
    <div className="campo"><label htmlFor="obiettivo">What they learn</label>
      <div><textarea id="obiettivo" required minLength={5} maxLength={4000} value={t.obiettivo} onChange={e => setT({...t, obiettivo:e.target.value, titolo:'', errore:''})} placeholder="What must people be able to do once they finish the training"/>
        {modello === 'finto' && t.obiettivo !== kit.obiettivo && <small>The free trial makes the same example again and does not read this change.</small>}</div></div>
    <div className="campo"><label htmlFor="per_chi">Who it is for</label>{kit ? <p>{kit.per_chi}</p> : <div><input id="per_chi" maxLength={400} value={t.per_chi} onChange={cambia('per_chi')} placeholder="Everyone, or one department"/></div>}</div>
    {!kit && <div className="campo"><label htmlFor="minuti">How long it takes</label><div><select id="minuti" value={t.minuti} onChange={cambia('minutes')}>{minuti.map(m => <option key={m} value={m}>{m} minutes</option>)}</select></div></div>}
    <div className="campo" role="group" aria-label="Documents"><span>Documents</span><div>
      {kit ? documenti.map(d => <details key={d.nome}><summary>{titoloDi(d)}</summary><article tabIndex={0}><Documento testo={d.testo}/></article></details>)
        : <>{documenti.map(d => <label className="spunta" key={d.nome}><input type="checkbox" checked={!tolti.includes(d.nome)} onChange={() => setTolti(tolti.includes(d.nome) ? tolti.filter(n => n !== d.nome) : [...tolti, d.nome])}/>{titoloDi(d)}</label>)}
          {!documenti.length && <p className="sopra">Without documents the AI only has what you told it, and the training will be more generic.</p>}
          <Carica documenti={[]} {...{aggiorna, setErrore}}/></>}</div></div>
    {!kit && documenti.some(d => !tolti.includes(d.nome)) && <div className="campo"><span>Updates</span><label className="spunta">
      <input type="checkbox" checked={automatico} onChange={e => setAutomatico(e.target.checked)}/><span>Regenerate when I replace a source<small>It uses the Claude subscription for every new version. Assignments move to the new game only if it passes every check. You can turn it off from the company profile.</small></span></label></div>}
    {!kit && <fieldset className="campo"><legend>Who chooses the format</legend><div>
      <label className="spunta"><input type="radio" name="scelta" checked={!libero} onChange={() => setLibero(false)}/><span>I’ll create the game now<small>You can try it and assign it after the check.</small></span></label>
      <label className="spunta"><input type="radio" name="scelta" checked={libero} onChange={() => setLibero(true)}/><span>The learner chooses<small>It assigns the same goal to several people. Each one can create their own game.</small></span></label>
      {libero && <label>People<input required value={nomi} onChange={e => setNomi(e.target.value)} placeholder="Anna, Luke, Sara"/><small>Separate names with a comma. They stay on this computer.</small></label>}
    </div></fieldset>}
    {!libero && <fieldset className="campo"><legend>What it is created with</legend><div>{scelte.map(m => <label className="spunta" key={m.id}><input type="radio" name="modello" checked={modello === m.id} onChange={() => setModello(m.id)}/>
      <span>{m.nome}<small>{m.nota}</small></span></label>)}</div></fieldset>}
    <div className="campo ultimo"><span/><div>{!libero && blocco && <p className="blocco" role="status">{blocco}</p>}
      <div className="fila"><button className="primo" disabled={(!libero && !!blocco) || parte || (libero && !nomi.trim())}>{parte ? 'Starting…' : libero ? 'Assign the goal' : 'Create the training'}</button><a className="link" href="#">Go back</a></div></div></div>
  </form></main>;
}
