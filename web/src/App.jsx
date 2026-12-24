import '@fontsource-variable/geist/wght.css';
import './stile.css';
import {useCallback, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import * as dati from './dati.js';
import {Marchio} from './pezzi.jsx';
import {Azienda, ULTIMO} from './Azienda.jsx';
import {Casa, nomeAzienda} from './Casa.jsx';
import {Crea} from './Crea.jsx';
import {Lavoro} from './Lavoro.jsx';
import {Percorsi, Aggiornamenti} from './Percorsi.jsx';
import {Training} from './Training.jsx';

/* The software around the trainings: describe the company, ask for one, watch it being made, play it and check it.
   The address says everything, so “back” and reload work:
   (empty) the home page, or onboarding the first time   #azienda/1…6   #crea   #crea/KIT
   #giro/ID   #giro/ID/regole/S01   #giro/ID/prove/P05   #giro/ID/richiesta */
const SCHEDE = [['gioca', 'Play'], ['regole', 'Rules'], ['prove', 'Tests'], ['richiesta', 'Request']];
function leggiIndirizzo() {
  const [tipo, nome = '', scheda = 'gioca', voce = ''] = location.hash.slice(1).split('/').map(decodeURIComponent);
  if (tipo === 'giro' && nome) return {id: nome, scheda, voce};
  return {id: '', pagina: ['azienda', 'crea', 'allenati', 'risultati', 'aggiorna'].includes(tipo) ? tipo : '', nome};
}
const indirizzo = (...parti) => '#' + parti.filter(Boolean).map(encodeURIComponent).join('/');

function App() {
  const [inizio, setInizio] = useState(null);
  const [errore, setErrore] = useState('');
  const [dove, setDove] = useState(leggiIndirizzo);
  const [giro, setGiro] = useState(null);          // answer from the backend, with all the events
  const [replica, setReplica] = useState(null);    // events shown so far, when replaying how it was made
  const [partenza, setPartenza] = useState({});    // what the “Before creating” page opens with
  const [proponendo, setProponendo] = useState(false);
  const [fermando, setFermando] = useState(false);
  const fermaReplica = useRef(() => {});
  const {id, scheda, voce} = dove;

  const ricarica = useCallback(() => dati.caricaInizio().then(setInizio, e => setErrore(e.message)), []);
  useEffect(() => {
    const cambia = () => { fermaReplica.current(); setReplica(null); setErrore(''); setDove(leggiIndirizzo()); };
    addEventListener('hashchange', cambia);
    return () => removeEventListener('hashchange', cambia);
  }, []);
  useEffect(() => { setFermando(false); if ((!id && dove.pagina !== 'azienda') || !inizio) ricarica(); }, [id, dove.pagina, ricarica]); // eslint-disable-line
  useEffect(() => { scrollTo(0, 0); }, [id, scheda, dove.pagina]);
  // On a phone the list sits below the detail: whoever taps an item must see what they opened.
  useEffect(() => { if (voce && innerWidth <= 860) scrollTo(0, 0); }, [voce]);

  // Reads the open run and, if it is in progress, keeps asking for news.
  useEffect(() => {
    setGiro(null);
    if (!id || !inizio) return;
    if (!inizio.acceso) { const d = inizio.demo[id]; if (d) setGiro({...d, ha_app: true, ha_rapporto: d.riepilogo.impostazioni.modalita !== 'opus'}); else setErrore('This training is not in the version without the engine.'); return; }
    let vivo = true, timer, eventi = [];
    const leggi = async () => {
      try {
        const d = await dati.leggiGiro(id, eventi.length);
        if (!vivo) return;
        eventi = eventi.concat(d.eventi);
        setGiro({...d, eventi}); setErrore('');
        if (eventi.at(-1)?.tipo !== 'fine' && d.riepilogo.stato === 'in_corso') timer = setTimeout(leggi, 450);
        else if (d.riepilogo.stato === 'in_corso') timer = setTimeout(leggi, 200);
        else ricarica();
      } catch (e) {
        if (!vivo) return;
        setErrore(e.message);
        timer = setTimeout(leggi, 3000);
      }
    };
    leggi();
    return () => { vivo = false; clearTimeout(timer); };
  }, [id, !!inizio, inizio?.acceso]); // eslint-disable-line

  const eventi = replica || giro?.eventi || [];
  const s = giro && dati.racconta(eventi, replica && eventi.at(-1)?.tipo !== 'fine' ? null : giro.riepilogo, giro.progetto);
  const pronto = !!s?.finito && !replica;
  const titolo = giro?.progetto?.esperienza.titolo;
  useEffect(() => { document.title = s && !pronto ? 'Working, Training AI' : pronto && titolo ? `${titolo}, Training AI` : 'Training AI'; }, [!!s, pronto, titolo]); // eslint-disable-line

  if (!inizio) return <p className="attesa">{errore || 'Opening Training AI…'}</p>;
  const kit = id ? inizio.kit.find(k => k.nome === giro?.riepilogo?.kit) || inizio.kit[0] : inizio.kit.find(k => k.nome === dove.nome);
  const az = inizio.azienda, nuova = az && !az.profilo.finito && !az.profilo.saltato;
  const pagina = !inizio.acceso && !id ? '' : dove.pagina || (nuova && !id ? 'azienda' : '');
  const cartella = id && dati.cartella(id, inizio.acceso);
  const vai = (scheda, voce) => { location.hash = indirizzo('giro', id, scheda, voce); };

  const rivedi = () => {
    fermaReplica.current = dati.rigioca(giro.eventi, visti => {
      setReplica(visti);
      if (visti.length === giro.eventi.length) setTimeout(() => setReplica(null), 900);
    });
    scrollTo(0, 0);
  };
  const avvia = async corpo => {
    setErrore('');
    try { const r = await dati.avvia(corpo); await ricarica(); location.hash = indirizzo('giro', r.id); }
    catch (e) { setErrore(e.message); scrollTo(0, 0); }
  };
  const assegna = async corpo => {
    try {
      const persone = await dati.assegna(corpo);
      await ricarica();
      location.hash = indirizzo('risultati', persone[0].id);
    } catch (e) { setErrore(e.message); scrollTo(0, 0); }
  };
  const esempio = async apri => {
    setErrore('');
    try { await (apri ? dati.apriEsempio() : dati.chiudiEsempio()); await ricarica(); location.hash = ''; }
    catch (e) { setErrore(e.message); scrollTo(0, 0); }
  };
  const crea = training => { setPartenza(training); location.hash = '#crea'; };
  const proponi = async () => {
    setErrore(''); setProponendo(true);
    try { const azienda = await dati.proponi(); setInizio(i => ({...i, azienda})); return true; }
    catch (e) { setErrore(e.message); return false; }
    finally { setProponendo(false); }
  };
  const aggiorna = azienda => setInizio(i => ({...i, azienda}));
  const rifai = () => {
    if (kit.cambi?.length) { location.hash = indirizzo('aggiorna', kit.nome); return; }
    const mancano = (giro.riepilogo.verifica?.punti || []).filter(p => !p.centrato && p.da_migliorare);
    setPartenza({kit: kit.nome, obiettivo: [...new Set([...(giro.riepilogo.richiesta || kit.obiettivo).split('\n'), ...mancano.map(p => p.da_migliorare)])].join('\n')});
    location.hash = indirizzo('crea', kit.nome);
  };
  const ferma = () => { setFermando(true); dati.ferma(id).catch(e => { setErrore(e.message); setFermando(false); }); };
  const puo = {gioca: true, richiesta: true, regole: !!s?.progetto, prove: !!s?.progetto && s.giri.length > 0};
  const aperta = puo[scheda] ? scheda : 'gioca';
  const comuni = {s, giro, kit, cartella, assegna, inizio};

  if (pagina === 'azienda') return <>
    {errore && <p className="errore" role="alert">{errore}</p>}
    <Azienda {...{inizio, esempio, ricarica, proponi, proponendo, aggiorna, setErrore}} passo={Math.min(Math.max(+dove.nome || (az.profilo.finito ? ULTIMO : 1), 1), ULTIMO)}
      vai={n => { location.hash = n ? `#azienda/${n}` : ''; }}/></>;
  return <>
    <header className="testa"><Marchio/>
      {id ? giro && <p className="briciole"><span>{nomeAzienda(kit)}</span><b>{s.progetto?.esperienza.titolo || 'New training'}</b></p>
        : inizio.acceso && <nav className="menu" aria-label="App"><a href="#" aria-current={pagina ? undefined : 'page'}>Training</a><a href="#allenati" aria-current={pagina === 'allenati' ? 'page' : undefined}>Practise</a><a href="#risultati" aria-current={pagina === 'risultati' ? 'page' : undefined}>Results</a><a href="#azienda">{az.profilo.nome || 'Your company'}</a></nav>}
      {pronto && <nav aria-label="The training">{SCHEDE.filter(([k]) => puo[k]).map(([k, nome]) =>
        <a key={k} href={indirizzo('giro', id, k === 'gioca' ? '' : k)} aria-current={aperta === k ? 'page' : undefined}>{nome}</a>)}</nav>}
      <div className="azioni">
        {s && !pronto && (replica ? <button className="secondo" onClick={() => { fermaReplica.current(); setReplica(null); }}>Skip to the end</button>
          : <button className="secondo" disabled={fermando} onClick={ferma}>{fermando ? 'Stopping in a moment…' : 'Stop'}</button>)}
        {!id && inizio.inCorso && <a className="secondo" href={indirizzo('giro', inizio.inCorso)}>See how it was made</a>}
        {pronto && <a className="secondo" href="#">All trainings</a>}
      </div>
    </header>
    {az?.profilo.demo && !id && <p className="di-esempio">Company Z Systems is made up, and so are its people and results.<button className="link" onClick={() => esempio(false)}>Close the example</button></p>}
    {errore && <p className="errore" role="alert">{errore}</p>}
    {!id && ['allenati','risultati'].includes(pagina) ? <Percorsi key={pagina + dove.nome} {...{inizio, avvia, setErrore, pagina, crea, ricarica}} codice={dove.nome}/>
      : !id && pagina === 'aggiorna' && kit ? <Aggiornamenti {...{inizio, avvia, kit}}/>
      : !id ? pagina === 'crea' && !(dove.nome && !kit)
        ? <Crea key={dove.nome} {...{inizio, kit, avvia, assegna, aggiorna, setErrore}} partenza={kit ? {obiettivo: kit.obiettivo, ...(partenza.kit === kit.nome ? partenza : {})} : partenza.kit ? {} : partenza}/>
        : <Casa {...{inizio, proponi, proponendo, esempio}} crea={crea}/>
      : !s ? <p className="attesa">{errore ? <a className="link" href="#">Back to the start</a> : 'Opening the training…'}</p>
      : pronto ? <Training {...comuni} scheda={aperta} voce={voce} vai={vai} rifai={inizio.acceso ? rifai : null} rivedi={rivedi}/>
      : <Lavoro {...comuni} dalVivo={!replica}/>}
  </>;
}

createRoot(document.getElementById('app')).render(<App/>);
