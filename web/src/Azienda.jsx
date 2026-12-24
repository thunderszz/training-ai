import {useEffect, useRef, useState} from 'react';
import * as dati from './dati.js';
import {Ic, Marchio} from './pezzi.jsx';
import {Ufficio} from './Ufficio.jsx';

// Onboarding: five questions, one at a time, with the company profile being written alongside.
// The same page, at the last step, is the company profile that can be reopened from the menu.

const DOMANDE = [
  {campo: 'cosa', voce: 'What you do', titolo: 'What are you called, and what do you do?', etichetta: 'What you do, in one sentence',
    aiuto: () => 'The trainings will use your names, your tools and your cases. There are five questions.', esempio: 'For example: we sell electrical supplies to installers'},
  {campo: 'persone', voce: 'Who you are', titolo: 'How many are you, and who does what?', etichetta: 'Your answer',
    aiuto: () => "Departments are enough. If there is someone everyone asks when in doubt, write their name.", esempio: "For example: there are twelve of us, three in the office and nine in the warehouse. For returns, ask Laura"},
  {campo: 'strumenti', voce: 'Tools', titolo: 'Which tools do you work with every day?', etichetta: 'Your answer',
    aiuto: () => 'Tap the ones you use and add the others.', esempio: 'Write any missing ones here',
    pronte: ['AI assistant', 'Management system', 'CRM', 'Email and calendar', 'Spreadsheets', 'Design software']},
  {campo: 'errore', voce: "The costliest mistake", titolo: "Which mistake costs you the most?", etichetta: 'Your answer',
    aiuto: p => `${/ai assistant/i.test(p.strumenti || '') ? 'You use an AI assistant: does anyone ever trust its answers too much? '
      : /management system/i.test(p.strumenti || '') ? "You use a management system: is there a field that many people get wrong? " : ''}This is the most important question, because the first training starts from here.`,
    esempio: 'For example: promising a delivery without checking whether the goods are there'},
  {campo: 'documenti', voce: 'Documents', titolo: 'Do you already have anything in writing?',
    aiuto: () => 'Procedures, rules, notes, even untidy ones. The more there is here, the less the AI has to guess.'}
];
export const ULTIMO = DOMANDE.length + 1;
export const conosciuta = a => !!a && DOMANDE.some(d => a.profilo[d.campo]);

export function Azienda({inizio, ricarica, passo, vai, aggiorna, setErrore, proponi, proponendo, esempio}) {
  const {profilo, documenti} = inizio.azienda;
  const [bozza, setBozza] = useState(profilo);
  const [domanda, setDomanda] = useState('');
  const [attesa, setAttesa] = useState(false);
  const approfondisci = async () => {
    setAttesa(true); setErrore('');
    try { setDomanda((await dati.domanda(bozza.errore)).domanda); }
    catch (e) { setErrore(e.message); } finally { setAttesa(false); }
  };
  const [salvo, setSalvo] = useState(false);
  const n = passo - 1, d = DOMANDE[n], rivede = !!profilo.finito;
  const titolo = useRef(null);
  useEffect(() => { titolo.current?.focus({preventScroll: true}); scrollTo(0, 0); }, [passo]);

  const salva = async (cambi, dopo) => {
    setSalvo(true); setErrore('');
    try { aggiorna(await dati.salvaAzienda(cambi)); dopo(); } catch (e) { setErrore(e.message); }
    setSalvo(false);
  };
  const avanti = () => vai(rivede ? ULTIMO : passo + 1);
  const invia = e => {
    e.preventDefault();
    if (d.campo === 'documenti') return avanti();
    salva({...(d.campo === 'errore' ? {esempio: bozza.errore?.trim() ? bozza.esempio || '' : ''} : {}), [d.campo]: bozza[d.campo] || '', ...(n ? {} : {nome: bozza.nome || ''})}, avanti);
  };
  const pronte = d?.pronte, scritte = (bozza.strumenti || '').split(',').map(x => x.trim()).filter(Boolean);
  const tocca = x => setBozza({...bozza, strumenti: (scritte.includes(x) ? scritte.filter(y => y !== x) : [...scritte, x]).join(', ')});

  return <main className="intervista">
    <section className="chiede">
      <div className="alto"><Marchio/>
        {rivede ? <a className="link" href="#">Back to the trainings</a>
          : <button className="link" disabled={salvo} onClick={() => salva({saltato: true}, () => vai(0))}>Skip, I’ll do it later</button>}</div>
      <div className="passi" role="img" aria-label={d ? `Question ${passo} of ${DOMANDE.length}` : 'Questions finished'}>{DOMANDE.map((x, i) => <i key={x.campo} className={i < passo ? 'fatto' : ''}/>)}</div>
      {d ? <form className="domanda" onSubmit={invia}>
        <h1 ref={titolo} tabIndex={-1}>{d.titolo}</h1><p className="aiuto">{d.aiuto(bozza)}</p>
        {!n && <label>Company name<input value={bozza.nome || ''} maxLength={120} onChange={e => setBozza({...bozza, nome: e.target.value})} autoComplete="organization"/></label>}
        {pronte && <div className="pronte">{pronte.map(x => <button type="button" key={x} aria-pressed={scritte.includes(x)} onClick={() => tocca(x)}>{x}</button>)}</div>}
        {d.campo === 'documenti' ? <Carica {...{documenti, aggiorna, setErrore}}/>
          : <label>{d.etichetta}<textarea value={bozza[d.campo] || ''} placeholder={d.esempio} maxLength={2000} onChange={e => { if (d.campo === 'errore') setDomanda(''); setBozza({...bozza, [d.campo]: e.target.value}); }}/></label>}
        {d.campo === 'errore' && bozza.errore?.trim().length >= 5 && <details className="approfondisci">
          <summary>Add a real case · optional</summary>
          <label>{domanda || (/figure|number|source/i.test(bozza.errore) ? 'Which figure should have been checked, and where could it be found?' : /order|deliver/i.test(bozza.errore) ? 'What should have been checked before confirming?' : 'What happened, and which decision would have avoided the problem?')}
            <textarea maxLength={2000} value={bozza.esempio || ''} onChange={e => setBozza({...bozza, esempio:e.target.value})} placeholder="One example is enough, without confidential data"/></label>
          {!inizio.manca.abbonamento && !domanda && <button type="button" className="link" disabled={attesa} onClick={approfondisci}>{attesa ? 'Reading your answers…' : 'Ask Claude for a tailored question, on your own plan'}</button>}
        </details>}
        <div className="fila"><button className="primo" disabled={salvo}>{rivede ? 'Save' : passo === DOMANDE.length ? 'Finish' : 'Next'}</button>
          {!rivede && <button type="button" className="link" onClick={avanti}>Skip this one</button>}
          {!rivede && n > 0 && <button type="button" className="link" onClick={() => vai(passo - 1)}>Back</button>}</div>
        {!n && !rivede && !conosciuta(inizio.azienda) && <p className="guarda">Just want a look around? <button type="button" className="link" onClick={() => esempio(true)}>Open a sample company</button></p>}
      </form>
        : <Riepilogo {...{inizio, ricarica, setErrore, titolo, rivede, salvo, salva, vai, proponi, proponendo}}/>}
    </section>
    <aside className="sfondo"><Ufficio {...costruito(bozza, documenti)}/><Scheda {...{bozza, documenti, n, vai}} apribile={!d}/></aside>
  </main>;
}

/* The office next to the questions fills up with the answers: first the room, then the people, the tools, the papers. */
function costruito(b, documenti) {
  const c = x => !!b[x]?.trim();
  return {nome: b.nome?.trim() || '', guaio: c('errore') && c('strumenti'), parti: [...(c('cosa') ? ['arredi', 'reception'] : []), ...(c('persone') ? ['scrivanie', 'persone', 'direzione', 'vetrata'] : []),
    ...(c('strumenti') ? ['scrivanie', 'strumenti', 'cavo'] : []), ...(documenti.length ? ['documenti'] : [])]};
}

function Riepilogo({inizio, ricarica, setErrore, titolo, rivede, salvo, salva, vai, proponi, proponendo}) {
  const a = inizio.azienda, mancano = DOMANDE.filter(d => d.campo === 'documenti' ? !a.documenti.length : !a.profilo[d.campo]).length;
  const collegato = !inizio.manca.abbonamento, serve = conosciuta(a) && collegato && (!a.proposte || a.proposte.vecchie);
  const chiudi = () => salva({finito: true, saltato: false}, () => serve ? proponi().then(ok => ok && vai(0)) : vai(0));
  return <div className="domanda">
    <h1 ref={titolo} tabIndex={-1}>{rivede ? 'Your company' : 'Did I get it right?'}</h1>
    <p className="aiuto">Every training starts from this profile. Tap a line to change it.</p>
    {mancano > 0 && <p>{mancano === DOMANDE.length ? 'It is empty for now' : mancano === 1 ? 'One answer is missing' : `${mancano} answers are missing`}: trainings will be more generic until you complete it.</p>}
    <div className="fila"><button className="primo" disabled={salvo || proponendo} onClick={chiudi}>{proponendo ? 'Reading answers and documents…' : serve ? (a.proposte ? 'Redo the suggestions' : 'Suggest three trainings') : rivede ? 'Back to the trainings' : 'All good, let’s go'}</button>
      {serve && <button className="link" disabled={salvo || proponendo} onClick={() => salva({finito: true, saltato: false}, () => vai(0))}>Not now</button>}</div>
    {rivede && inizio.kit.some(k => k.vostro) && <details className="approfondisci"><summary>Automatic updates</summary>
      <p className="muto">When you replace a document, the selected trainings use the Claude plan. The new game replaces the previous one only after it has been checked.</p>
      {inizio.kit.filter(k => k.vostro && !k.rinnovo?.sostituito && k.fonti.some(f => f.nome !== 'azienda.md')).map(k =>
        <label key={k.nome} className="spunta"><input type="checkbox" checked={k.automatico} disabled={!k.automatico && !!k.cambi?.length}
          onChange={e => dati.rinnovo(k.nome, e.target.checked).then(ricarica, err => setErrore(err.message))}/>{k.titolo}</label>)}
    </details>}
    {serve && <p className="muto">The AI writes the suggestions, using your subscription.</p>}
  </div>;
}

function Scheda({bozza, documenti, n, vai, apribile}) {
  return <div className={`scheda ${apribile ? '' : 'breve'}`}><p>What I know about you</p><h2>{bozza.nome || 'Your company'}</h2>
    <dl>{DOMANDE.map((d, i) => {
      const v = d.campo === 'documenti' ? documenti.map(x => dati.titoloDi(x)).join('\n') : d.campo === 'errore' ? [bozza.errore, bozza.esempio].filter(Boolean).join('\n') : bozza[d.campo];
      const testo = v ? <span>{v}</span> : <span className="vuota">{apribile ? 'To be completed' : ''}</span>;
      return <div key={d.campo} className={i === n ? 'ora' : ''}><dt>{d.voce}</dt>
        <dd>{testo}{apribile && <button className="link" onClick={() => vai(i + 1)} aria-label={`Change: ${d.voce}`}>{v ? 'Change' : 'Answer'}</button>}</dd></div>;
    })}</dl></div>;
}

/* Documents are read straight away: if one does not open, you know now and not halfway through the training. */
export function Carica({documenti, aggiorna, setErrore}) {
  const [leggo, setLeggo] = useState(''), [sopra, setSopra] = useState(false);
  const prendi = async file => {
    setErrore('');
    const guai = [];
    for (const f of file) {
      setLeggo(f.name);
      try { aggiorna(await dati.caricaDocumento(f)); } catch (e) { guai.push(e.message); }
    }
    setLeggo('');
    if (guai.length) setErrore(guai.join(' '));
  };
  const togli = d => dati.togliDocumento(d.nome).then(aggiorna, e => setErrore(e.message));
  return <div>
    <label className={`lascia ${sopra ? 'sopra' : ''}`} onDragOver={e => { e.preventDefault(); setSopra(true); }} onDragLeave={() => setSopra(false)}
      onDrop={e => { e.preventDefault(); setSopra(false); prendi([...e.dataTransfer.files]); }}>
      <input type="file" multiple accept=".pdf,.docx,.md,.txt,.csv" disabled={!!leggo} onChange={e => { prendi([...e.target.files]); e.target.value = ''; }}/>
      <b role="status">{leggo ? `Reading ${leggo}…` : 'Choose the files or drag them here'}</b><small>PDF, Word (.docx) or text, up to 10 MB. The AI only reads them when you ask for suggestions or create a training.</small></label>
    {documenti.length > 0 && <ul className="caricati">{documenti.map(d => <li key={d.nome}><Ic n="doc"/><span>{dati.titoloDi(d)}<small>{parole(d.testo)}</small></span>
      <button type="button" className="link" onClick={() => togli(d)} aria-label={`Remove ${dati.titoloDi(d)}`}>Remove</button></li>)}</ul>}
  </div>;
}
const parole = t => { const n = t.split(/\s+/).filter(Boolean).length; return `${n.toLocaleString('en-GB')} words read`; };
