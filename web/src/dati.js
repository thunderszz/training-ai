// The data: what arrives from the backend and how the screens read it.
// Without the backend it uses the run recorded in demo/ (made by scripts/registra_demo.py).

async function chiedi(url, opzioni) {
  const r = await fetch(url, opzioni);
  if (!r.ok) {
    const corpo = await r.json().catch(() => ({}));
    throw new Error(typeof corpo.detail === 'string' ? corpo.detail : `The server answered ${r.status}`);
  }
  return r.json();
}

export async function caricaInizio() {
  try {
    const [stato, giri] = await Promise.all([chiedi('/api/stato'), chiedi('/api/giri')]);
    return {acceso: true, percorsi: stato.percorsi || [], kit: stato.kit, manca: stato.manca, inCorso: stato.in_corso, azienda: stato.azienda, giri};
  } catch {
    const {giri} = await chiedi('demo/elenco.json');
    const demo = Object.fromEntries(await Promise.all(giri.map(async id => [id, await chiedi(`demo/${id}/giro.json`)])));
    return {
      acceso: false, demo, kit: Object.values(demo).map(d => d.kit), manca: {}, inCorso: null, azienda: null, percorsi: [],
      giri: giri.map(id => { const d = demo[id], ultimo = d.riepilogo.giri_prove.at(-1); return {...d.riepilogo, modalita: d.riepilogo.impostazioni.modalita, passate: ultimo.passate, totali: ultimo.totali,
        titolo: d.progetto.esperienza.titolo, foto: ultimo.apertura?.screenshot, assegnabile: d.riepilogo.verifica?.assegnabile}; })
    };
  }
}

const manda = (url, corpo, method = 'POST') =>
  chiedi(url, {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(corpo)});

export const avvia = corpo => manda('/api/giri', corpo);
export const salvaAzienda = cambi => manda('/api/azienda', cambi, 'PUT');
export const proponi = () => manda('/api/azienda/proposte', {modalita: 'abbonamento'});
export const togliDocumento = nome => chiedi(`/api/azienda/documenti/${encodeURIComponent(nome)}`, {method: 'DELETE'});
export async function caricaDocumento(file) {
  if (file.size > 10_000_000) throw new Error(`“${file.name}”: larger than 10 MB.`);
  const contenuto = await new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1] || '');
    r.onerror = () => no(new Error(`“${file.name}”: I cannot read it.`));
    r.readAsDataURL(file);
  });
  return manda('/api/azienda/documenti', {nome: file.name, contenuto});
}

export const apriEsempio = () => manda('/api/esempio', {});
export const chiudiEsempio = () => chiedi('/api/esempio', {method: 'DELETE'});
export const ferma = id => chiedi(`/api/giri/${encodeURIComponent(id)}/ferma`, {method: 'POST'});

export const leggiGiro = (id, dopo = 0) => chiedi(`/api/giri/${encodeURIComponent(id)}?dopo=${dopo}`);

export const cartella = (id, acceso) => `${acceso ? '/runs' : 'demo'}/${encodeURIComponent(id)}/`;

export const FASI = [
  {id: 'lettura', nome: 'Reads the material'},
  {id: 'progettazione', nome: 'Designs the training'},
  {id: 'costruzione', nome: 'Builds it'},
  {id: 'prove', nome: 'Plays every rule'},
  {id: 'smistamento', nome: 'Works out what is wrong'},
  {id: 'correzione', nome: 'Fixes it'},
  {id: 'rifinitura', nome: "Polishes the look"},
  {id: 'verifica', nome: 'Compares it with the request'}
];

const foto = p => ({ok: p.ok, foto: p.screenshot, ritaglio: p.ritaglio, fuoco: p.fuoco, visto: p.visto});

/* From the log (a list of events) to the state to draw. It works halfway through a run and on a finished one. */
export function racconta(eventi, riepilogo, progetto) {
  const s = {fase: null, fasi: new Set(), giro: 0, giri: [], verdetti: {}, costo: 0, secondi: 0, finito: false, stato: 'in_corso', ultimo: ''};
  let correzioni = 0, prima = null;   // the phase that leads to the tests gives the round its name
  const giroN = n => (s.giri[n] ||= {prove: {}, passate: null, totali: null});
  for (const e of eventi) {
    s.secondi = e.t;
    if (e.totale != null) s.costo = e.totale;
    if (e.tipo === 'fase') {
      if (e.fase === 'prove') giroN(s.giro).nome = prima === 'correzione' ? (correzioni++ ? `Fix ${correzioni}` : 'After the fix') : prima === 'rifinitura' ? 'After the polish' : s.giro ? `Round ${s.giro + 1}` : 'First round';
      else prima = e.fase;
      s.fase = e.fase; s.fasi.add(e.fase); if (e.fase !== 'prove') s.inGioco = null;
    }
    if (e.tipo === 'fase' || e.tipo === 'errore') s.ultimo = e.testo;
    if (e.tipo === 'prova') { s.inGioco = e.prova; giroN(e.giro).prove[e.prova] = foto(e); }
    if (e.tipo === 'esito') { const [passate, totali] = e.testo.match(/\d+/g).slice(-2).map(Number); Object.assign(giroN(s.giro), {passate, totali}); s.giro++; }
    if (e.tipo === 'verdetto') s.verdetti[e.prova || e.testo.split(':')[0]] = e.testo.replace(/^.*? — /, '');
    if (e.tipo === 'fine') { s.finito = true; s.inGioco = null; s.stato = e.stato || riepilogo?.stato || 'finito'; }
  }
  if (s.finito && riepilogo) {
    s.stato = riepilogo.stato; s.costo = riepilogo.costo_usd ?? s.costo; s.secondi = riepilogo.secondi ?? s.secondi; s.motivo = riepilogo.motivo;
  }
  if (s.finito && riepilogo?.giri_prove?.length) {
    // Discarded attempts and undone touch-ups are not part of the final result.
    s.giri = s.giri.slice(0, riepilogo.giri_prove.length);
    s.giro = s.giri.length;
  }
  // Old runs do not have a line for every test: the outcomes are only in the summary.
  (riepilogo?.giri_prove || []).forEach((g, n) => {
    if (!s.giri[n] || Object.keys(s.giri[n].prove).length || s.giri[n].totali == null) return;
    g.prove.forEach(p => { s.giri[n].prove[p.id] = foto(p); });
  });
  s.progetto = s.fasi.has('costruzione') || s.finito ? progetto : null;
  return s;
}

/* The story of a test: the last outcome and, if there was one, the round where it did not pass. */
export function storia(s, id) {
  const esiti = s.giri.map(g => g.prove[id]).filter(Boolean);
  const ultima = esiti.at(-1);
  if (!ultima) return {come: 'spenta'};
  const rotta = esiti.findLast(e => !e.ok);
  return {come: !ultima.ok ? 'no' : rotta ? 'corretta' : 'ok', ultima, rotta, perche: s.verdetti[id]};
}

/* The tests grouped by mission, in the order of the training. Those without a mission go last. */
export function perMissione(progetto) {
  const gruppi = progetto.missioni.map(m => ({...m, prove: progetto.prove.filter(p => p.missione === m.id)}));
  const note = new Set(progetto.missioni.map(m => m.id)), altre = progetto.prove.filter(p => !note.has(p.missione));
  return [...gruppi, {id: '-', titolo: gruppi.some(g => g.prove.length) ? 'Others' : 'All the tests', prove: altre}].filter(g => g.prove.length);
}

export const titoloDi = f => f.titolo.replace(/ \([^)]*\)/, '').replace(/ — /, ', ');
export const nomeRegola = p => p.nome || p.testo;

/* Replays a finished run: the same events, faster. Returns the function that stops it. */
export function rigioca(eventi, aOgniEvento, {massimo = 900} = {}) {
  let i = 0, timer;
  const passo = () => {
    i++;
    aOgniEvento(eventi.slice(0, i));
    if (i < eventi.length) {
      const e = eventi[i], attesa = e.tipo === 'fase' ? massimo : e.tipo === 'prova' ? 150 : 260;
      timer = setTimeout(passo, attesa);
    }
  };
  passo();
  return () => clearTimeout(timer);
}

export const dollari = n => `$${(n || 0).toLocaleString('en-GB', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
export function durata(s) {
  s = Math.round(s || 0);
  return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}
export function quando(id) {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(id);
  return m ? `${new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString('en-GB', {day: 'numeric', month: 'long'})}, ${m[4]}:${m[5]}` : '';
}

export const assegna = corpo => manda('/api/percorsi', corpo);
export const partita = (id, corpo) => manda('/api/percorsi/' + encodeURIComponent(id) + '/partita', corpo);
export const domanda = errore => manda('/api/azienda/domanda', {errore});

export const rinnovo = (kit, attivo) => manda('/api/training/' + encodeURIComponent(kit) + '/rinnovo', {attivo}, 'PUT');
