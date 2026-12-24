import {useEffect, useRef, useState} from 'react';
import {partita} from './dati.js';
import {Ic} from './pezzi.jsx';

const FORMATI = [
  ['Let the AI choose', 'The format that best suits my goal'],
  ['Spot the mistakes', 'I look for slips in a finished piece of work'],
  ['Simulated conversation', 'I choose how to reply, one line at a time'],
  ['Timed challenge', 'I make decisions before time runs out'],
  ['I have my own idea', 'I describe the game I would like to try']
];
const nomi = rs => [...new Set(rs.map(r => r.persona))];
const kitDi = (inizio, r) => inizio.kit.find(k => k.nome === r.kit);
const quando = t => new Date(t).toLocaleString('en-GB', {dateStyle:'short', timeStyle:'short'});
const stato = r => r.cambi.length ? 'To be updated' : r.tentativi.some(t => t.fine) ? 'Completed'
  : r.tentativi.length ? 'In progress' : r.base || r.generazioni.some(g => g.pronta) ? 'To be played'
  : r.generazioni.at(-1)?.stato === 'in_corso' ? 'Being prepared' : r.generazioni.length ? 'To be reviewed' : 'To be created';

export function Percorsi(props) {
  const {inizio, pagina, codice, crea} = props;
  const rs = inizio.percorsi.filter(r => kitDi(inizio, r));
  const corrente = rs.find(r => r.id === codice);
  if (!rs.length) return <main className="casa"><div className="testa-casa">
    <h1>{pagina === 'allenati' ? 'What do you want to practise?' : 'The first assignments'}</h1>
    <p>{pagina === 'allenati' ? 'Write what you want to learn and choose the format before playing.' : 'Assign a goal or a checked game. Here you will see the missions each person has completed.'}</p>
    <button className="primo avvio" onClick={() => crea({obiettivo:'', libero:true})}>Choose a goal</button>
    </div></main>;
  if (pagina === 'risultati') return <Risultati {...{rs, inizio, corrente}}/>;
  const r = corrente || rs[0];
  return <Allenati {...props} {...{r, rs}} kit={kitDi(inizio,r)}/>;
}

/* The engine's games say there was a mistake, but not in which mission: so it is just counted. */
const senzaPosto = t => t.errori - Object.values(t.sbagli || {}).reduce((a, b) => a + b, 0);
/* How a mission went in a game, in words: so the table can be read without a key. */
function esito(t, id) {
  if (!t) return ['Has not played', 'manca'];
  const n = t.sbagli?.[id] || 0;
  if (!t.fatte.includes(id)) return [n ? `${n} ${n === 1 ? 'mistake' : 'mistakes'}, not finished` : 'Not finished', 'manca'];
  if (!n && senzaPosto(t)) return ['Finished', 'bene'];
  return n ? [n === 1 ? 'After 1 mistake' : `After ${n} mistakes`, 'dopo'] : ['First time', 'bene'];
}
const giorno = t => new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'long'});

function Risultati({rs, inizio, corrente}) {
  const perGioco = Object.values(Object.groupBy(rs.filter(r => r.missioni?.length), r => r.kit + '|' + r.gioco)), senza = rs.filter(r => !r.missioni?.length);
  return <main className="casa registro">
    <div className="testa-casa"><h1>Results</h1><p>Who has played, and where people go wrong.</p></div>
    {corrente && !corrente.tentativi.length && <p className="conferma" role="status">Assignment saved on this computer. <a className="link" href={'#allenati/' + corrente.id}>Open as {corrente.persona}</a></p>}
    {perGioco.map(g => <Tabella key={g[0].id} righe={g} inizio={inizio}/>)}
    {senza.length > 0 && <section className="sezione"><h2>Goals still without a game</h2>
      <ul className="righe">{senza.map(r => <li key={r.id}><a href={(r.cambi.length ? '#aggiorna/' + r.kit : '#allenati/' + r.id)}><b>{r.persona}</b><span>{kitDi(inizio, r).titolo}</span><em>{stato(r)}</em></a></li>)}</ul></section>}
  </main>;
}

function Tabella({righe, inizio}) {
  const missioni = righe[0].missioni, ultime = righe.map(r => r.tentativi.at(-1)), giocate = ultime.filter(Boolean);
  const finite = ultime.filter(t => t?.fine).length, errati = m => giocate.filter(t => t.sbagli?.[m.id]).length;
  const dura = [...missioni].sort((a, b) => errati(b) - errati(a))[0], quanti = errati(dura), base = righe.find(r => r.base)?.base;
  return <section className="sezione tabella"><div className="testina"><h2>{righe[0].gioco || kitDi(inizio, righe[0]).titolo}</h2>{base && <a className="link" href={'#giro/' + base}>Open the training</a>}</div>
    <p className="muto">{finite === righe.length ? 'Everyone has finished it.' : `${finite === 1 ? 'One person has finished it' : `${finite} people have finished it`} out of ${righe.length}.`}</p>
    {quanti > 0 && <div className="punto-debole"><p>To go over together</p><h3>{dura.titolo}</h3><p>{quanti === 1 ? 'One person got it wrong' : `Got it wrong: ${quanti}`} out of {giocate.length}.</p></div>}
    <div className="scorre"><table><thead><tr><th scope="col">Person</th>{missioni.map(m => <th scope="col" key={m.id} className={quanti && m === dura ? 'qui' : ''}>{m.titolo}</th>)}</tr></thead>
      <tbody>{righe.map((r, i) => <tr key={r.id} className={ultime[i] ? '' : 'vuota'}><th scope="row"><a href={'#allenati/' + r.id}>{r.persona}</a><small>{r.cambi.length ? 'To be updated' : ultime[i] ? giorno(ultime[i].inizio) : 'Has not played yet'}{r.tentativi.length > 1 && `, ${r.tentativi.length} games`}{ultime[i] && senzaPosto(ultime[i]) > 0 && `, ${senzaPosto(ultime[i])} ${senzaPosto(ultime[i]) === 1 ? 'mistake' : 'mistakes'} in all`}</small></th>
        {missioni.map(m => { const [detto, come] = esito(ultime[i], m.id); return <td key={m.id} className={come} data-missione={m.titolo}>{ultime[i] ? detto : ''}</td>; })}</tr>)}</tbody></table></div>
    {righe.some(r => r.storico?.length) && <details><summary>Previous versions</summary>{righe.flatMap(r => (r.storico || []).map(v => <p key={r.id + v.kit}>{r.persona}: {v.tentativi.length ? v.tentativi.map(t => `${quando(t.inizio)}, ${t.fatte.length} missions out of ${t.totale}`).join('; ') : 'no games'}</p>))}</details>}
  </section>;
}

function Allenati({inizio, r, rs, kit, avvia, setErrore, ricarica, crea}) {
  const [formato, setFormato] = useState(0), [testo, setTesto] = useState('');
  const [gioco, setGioco] = useState(null);
  const apri = async giro => {
    try { setGioco(await partita(r.id,{giro, evento:'inizio'})); }
    catch (e) { setErrore(e.message); }
  };
  if (gioco) return <Partita {...{r, kit, gioco, setErrore}} esci={() => {setGioco(null); ricarica();}}/>;
  const pronti = [...r.generazioni].reverse().filter(g => g.pronta);
  if (r.base) pronti.push({giro:r.base, formato:'Manager’s game'});
  const altri = rs.filter(x => x.persona === r.persona);
  return <main className="casa palestra">
    <div className="scegli-persona"><label>I practise as <select value={r.persona} onChange={e => location.hash = '#allenati/' + rs.find(x => x.persona === e.target.value).id}>
      {nomi(rs).map(n => <option key={n}>{n}</option>)}</select></label>
      <button className="link" onClick={() => crea({libero:true, nomi:r.persona})}>Choose another goal</button></div>
    <div className="lastra obiettivo"><div><h2>{r.gioco || kit.titolo}</h2>{kit.titolo !== kit.obiettivo && <p>{kit.obiettivo}</p>}{r.richiesta && <p>{r.richiesta}</p>}</div>
      <div className="perche"><p>{stato(r)}</p>
        {!r.cambi.length && pronti.map(g => <button key={g.giro} className="chiaro" onClick={() => apri(g.giro)}><Ic n="play"/>{pronti.length > 1 ? `Play: ${g.formato}` : r.tentativi.length ? 'Play again' : 'Play'}</button>)}
        {!!r.cambi.length && <p>The sources have changed. The manager has to update the training.</p>}
      </div></div>
    {r.missioni?.length > 0 && r.tentativi.length > 0 && <section className="sezione"><h2>Your last game, {giorno(r.tentativi.at(-1).inizio)}</h2>
      <ul className="righe andata">{r.missioni.map(m => { const [detto, come] = esito(r.tentativi.at(-1), m.id); return <li key={m.id}><b>{m.titolo}</b><em className={come}>{detto}</em></li>; })}</ul></section>}
    {!r.cambi.length && <>
      {r.generazioni.filter(g => !g.pronta).map(g => <p className="in-attesa" key={g.giro}><a className="link" href={'#giro/' + g.giro}>{g.formato}: {g.stato === 'in_corso' ? 'watch it being made' : 'open the check'}</a></p>)}
      <section className="formati"><div><h1>{pronti.length ? 'Want to try another format?' : 'How do you want to practise?'}</h1>
        <p>The goal stays the same. The AI builds the game and tests it before you use it.</p></div>
        <div>{FORMATI.map(([nome, nota], i) => <label key={nome} className="opzione">
          <input type="radio" name="formato" checked={i === formato} onChange={() => setFormato(i)}/>
          <span>{nome}<small>{nota}</small></span></label>)}
          {formato === 4 && <textarea aria-label="My idea" value={testo} maxLength={760} placeholder="Imagine it is my first day at the agency…" onChange={e => setTesto(e.target.value)}/>}
          <Genera {...{inizio, avvia}} disabilitato={formato === 4 && !testo.trim()} corpo={{percorso:r.id, formato: formato === 4 ? testo.trim() : FORMATI[formato][0]}}/>
        </div></section>
    </>}
    {altri.length > 1 && <section className="sezione"><h2>Your goals</h2><ul className="righe">{altri.map(x => <li key={x.id}><a href={'#allenati/' + x.id}><b>{kitDi(inizio,x).titolo}</b><span>{stato(x)}</span></a></li>)}</ul></section>}
  </main>;
}

function Genera({inizio, avvia, corpo, disabilitato}) {
  const [modalita, scegli] = useState('abbonamento'), [parte, setParte] = useState(false);
  const motivo = inizio.inCorso ? 'A game is already being created.' : inizio.manca[modalita];
  return <div className="genera"><select aria-label="How to create it" value={modalita} onChange={e => scegli(e.target.value)}>
    <option value="abbonamento">Claude subscription</option><option value="api">Paid API · $0.70 threshold</option></select>
    <button className="primo" disabled={!!motivo || disabilitato || parte} onClick={async () => {setParte(true); await avvia({...corpo, modalita}); setParte(false);}}>{parte ? 'Starting…' : 'Create the game'}</button>
    <small>{motivo || (modalita === 'abbonamento' ? 'Creating it uses your plan’s limits.' : 'The cost is checked after every call.')}</small></div>;
}

function Partita({r, kit, gioco, esci, setErrore}) {
  const [t, aggiorna] = useState(gioco);
  const frame = useRef(null);
  useEffect(() => {
    let coda = Promise.resolve();
    function ricevi(e) {
      if (e.source !== frame.current?.contentWindow || !['missione','errore'].includes(e.data?.tai)) return;
      coda = coda.then(() => partita(r.id, {giro:gioco.giro, tentativo:gioco.id, evento:e.data.tai, missione:e.data.missione}))
        .then(aggiorna).catch(err => setErrore(err.message));
    }
    window.addEventListener('message', ricevi);
    return () => window.removeEventListener('message', ricevi);
  },[gioco,r.id,setErrore]);
  return <main className="partita"><div><b>{r.persona}, {r.gioco || kit.titolo}</b>
    <span role="status">{t.fine ? 'Training completed' : `${t.fatte.length} ${t.fatte.length === 1 ? "missione" : "missions"} out of ${t.totale}`}</span>
    <button className="secondo" onClick={esci}>{t.fine ? 'Back to the goals' : 'Leave the game'}</button></div>
    <iframe ref={frame} allow="fullscreen; autoplay" sandbox="allow-scripts" title={kit.titolo} src={'/api/giri/' + encodeURIComponent(gioco.giro) + '/gioca'}/></main>;
}

export function Aggiornamenti({inizio, kit, avvia}) {
  const [edizione, set] = useState('intera');
  const persone = nomi(inizio.percorsi.filter(r => r.kit === kit.nome));
  const cambi = kit.cambi || [];
  return <main className="casa registro"><div className="testa-casa"><h1>{kit.titolo}</h1>
    <p>{cambi.length ? 'The documents have changed. The original version and its results stay available in the history.' : 'The documents are up to date.'}</p></div>
    {kit.rinnovo?.avviso && <p>{kit.rinnovo.avviso} {kit.rinnovo.giro && <a className="link" href={'#giro/' + kit.rinnovo.giro}>Open the check</a>}</p>}
    {persone.length > 0 && <p>People involved: {persone.join(', ')}</p>}
    {cambi.map(d => <details className="confronto" key={d.nome}><summary>{d.titolo}: {d.rimossa ? 'removed' : 'changed'}</summary>
      <div>{[kit.fonti, inizio.azienda.documenti].map((fs,i) => <section key={i}><h2>{i ? 'Now' : 'Before'}</h2><p>{fs.find(f => f.nome === d.nome)?.testo || 'Document missing'}</p></section>)}</div></details>)}
    {cambi.some(d => d.rimossa) ? <a href="#azienda/5" className="link">Upload the missing documents</a> : !!cambi.length && <>
      <label className="opzione"><input type="radio" checked={edizione === 'intera'} onChange={() => set('intera')}/>Create the full training again</label>
      <label className="opzione"><input type="radio" checked={edizione === 'breve'} onChange={() => set('breve')}/>Prepare a 5-minute refresher on the changes</label>
      <Genera {...{inizio, avvia}} corpo={{kit:kit.nome, edizione}}/></>}
  </main>;
}

export function AssegnaGioco({giro, kit, assegna, inizio}) {
  const [persone, set] = useState(nomi(inizio.percorsi.filter(r => r.kit === kit.edizione)).join(', '));
  const [salva, attesa] = useState(false);
  return <form className="nomi" onSubmit={async e => {e.preventDefault(); attesa(true); await assegna({giro, persone:persone.split(/[,;\n]/)}); attesa(false);}}>
    <label>Assign to<input placeholder="Anna, Luke" value={persone} required onChange={e => set(e.target.value)}/></label>
    <small>One name per person, separated by commas. On this computer only.</small>
    <button disabled={salva || !persone.trim()} className="primo">Assign the game</button>
  </form>;
}
