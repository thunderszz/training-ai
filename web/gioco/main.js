import '@fontsource-variable/geist/wght.css';
import './stile.css';
import * as T from 'three';
import procedura from '../../kits/security/procedure.md?raw';
import esempi from '../../kits/security/examples.md?raw';
import persone from '../../kits/security/people.md?raw';
import {creaMondo, creaRenderer, morbido, preparaLuci, scatola, mat} from './mondo.js';
import {creaPercorso} from './percorso.js';
import {creaInterfaccia, markdown} from './interfaccia.js';
import {EPISODI} from './storia.js';
import {attiva, muto, suona} from './suoni.js';

/* The same contract as the games written by the AI (tai-kit.js): a state readable from outside, and events for the log.
   The automated tests look at TAI.stato. Parameters: ?da=clic starts from one episode, ?veloce=1 removes the waits. */
const par = new URLSearchParams(location.search), VELOCE = par.has('veloce'), CALMO = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAI = window.TAI = {stato: {missioni: Object.fromEntries(EPISODI.map(e => [e.id, {fatta: false, errori: []}])), missione_corrente: null, vero: {}}, eventi: [],
  evento(nome, dati) { TAI.eventi.push({nome, dati, t: Date.now()}); document.dispatchEvent(new CustomEvent('tai:evento', {detail: {nome, dati}})); }};

const radice = document.getElementById('gioco'), $ = s => radice.querySelector(s), canvas = $('canvas');
const ui = creaInterfaccia(radice, suona);
let renderer;
try { renderer = creaRenderer(canvas); } catch { radice.classList.add('senza'); $('.inizio div').innerHTML = '<h1>The 3D does not start here</h1><p>The browser cannot use the graphics card. Try an up-to-date Chrome or Safari.</p>'; throw new Error('WebGL not available'); }
const scena = new T.Scene(); scena.background = new T.Color('#d3e2d8'); scena.fog = new T.Fog('#d3e2d8', 42, 80);
const sole = preparaLuci(scena, renderer), mondo = creaMondo(); scena.add(mondo.mondo);
const suolo = new T.Mesh(new T.CircleGeometry(60, 48), new T.ShadowMaterial({color: '#1d4a36', opacity: .16})); suolo.rotation.x = -Math.PI / 2; suolo.position.y = -.56; suolo.receiveShadow = true; scena.add(suolo);
const strade = creaPercorso(mondo.ostacoli), tu = mondo.persone.tu, camera = new T.PerspectiveCamera(27, 1, .1, 120);
for (const p of Object.values(mondo.persone)) { const c = scatola(.045, .19, .05, mat('#23262d', .4), .185, -.13, .03, .015); c.visible = false; p.testa.add(c); p.cornetta = c; }
mondo.persone.tecnico.radice.visible = false;

// ---------------------------------------------------------------------- where you can go
const LUOGHI = {
  pc: {nome: 'Your computer', su: [-1.25, 1.3, .72], sta: [-1.2, 1.6], guarda: [-1.2, .5], siede: true},
  telefono: {nome: 'Phone', su: [-.5, .92, .95], sta: [-.05, 1.62], guarda: [-.6, .9]},
  cellulare: {nome: 'Mobile', su: [-1.8, .86, 1.08], sta: [-2.05, 1.72], guarda: [-1.75, 1.0]},
  cavo: {nome: 'Network cable', su: [-.43, .14, .1], sta: [.05, .2], guarda: [-.45, .6]},
  libero: {nome: 'Free desk', su: [6.4, 1.28, 3.2], sta: [6.4, 4.05], guarda: [6.4, 3], siede: true},
  carla: {nome: 'Carla', sta: [2.75, 2.1], guarda: [3.3, .5], chi: true},
  nadir: {nome: 'Nadir', sta: [-5.1, -1.75], guarda: [-5.7, -3.6], chi: true},
  titolare: {nome: 'The owner', sta: [5.15, -3.75], guarda: [5.55, -4.95], chi: true},
  tecnico: {nome: 'Reception', sta: [-4.65, 3.45], guarda: [-7, 3.45], chi: true}
};
const etichette = {}, v = new T.Vector3(), v2 = new T.Vector3();
for (const [id, l] of Object.entries(LUOGHI)) {
  const b = document.createElement('button'); b.className = 'et'; b.dataset.testid = `vai-${id}`; b.innerHTML = `<i></i><span>${l.nome}</span>`; b.hidden = true;
  b.addEventListener('click', () => vai(id)); $('.etichette').append(b); etichette[id] = {b, x: 0, y: 0, dx: 0, dy: 0, w: 0};
}
const punto = id => { const l = LUOGHI[id]; if (!l.chi) return v.set(...l.su); mondo.persone[id].testa.getWorldPosition(v); v.y += .3; return v; };

// ---------------------------------------------------------------------- the state of the game
let ep = null, st = {}, occupato = true, nuovi = new Set(), finito = null, conto = null, nadirDopo = '', giocando = false, passando = false;
const vista = {giro: 0, giroV: 0, zoom: 1, centro: new T.Vector3(0, .5, 0), pos: new T.Vector3(), mira: new T.Vector3(0, .5, 0), fissa: null, dist: 30};
const aspetta = ms => new Promise(ok => setTimeout(ok, VELOCE ? 0 : ms));
const angolo = (da, a) => Math.atan2(a[0] - da[0], a[1] - da[1]);

const viaggi = new Map();
function cammina(chi, punti, {vel = 3.3} = {}) {
  viaggi.get(chi)?.ok(false);
  const p = mondo.persone[chi];
  if (VELOCE) { const f = punti.at(-1); p.radice.position.set(f[0], 0, f[1]); return Promise.resolve(true); }
  return new Promise(ok => viaggi.set(chi, {punti: [...punti], vel, ok: r => { viaggi.delete(chi); ok(r); }}));
}
const dove = chi => { const p = mondo.persone[chi].radice.position; return [p.x, p.z]; };

async function vai(id) {
  if (occupato || !ep) return; const l = LUOGHI[id]; ferma(); tu.posa('piedi'); segno.visible = false;
  const arrivato = await cammina('tu', strade.strada(dove('tu'), l.sta)); if (!arrivato || occupato || !ep) return;
  occupato = true; guardaVerso('tu', l.guarda); if (l.siede) tu.posa('scrive');
  if (l.chi) { guardaVerso(id, l.sta, true); }
  inquadra(id); await aspetta(l.siede || l.chi ? 420 : 260);
  try { await tocca(id); } finally { ui.via(); if (l.chi && mondo.persone[id]) mondo.persone[id].stato.parla = 0; }
  for (const p of Object.values(mondo.persone)) p.cornetta.visible = false;
  tu.posa('piedi'); tu.stato.parla = 0;
  if (l.siede) { const lato = strade.strada(l.sta, [l.sta[0] + .1, l.sta[1] + .45]); mondo.persone.tu.radice.position.set(lato.at(-1)[0], 0, lato.at(-1)[1]); }
  if (l.chi) guardaVerso(id, null);
  if (!passando) vista.fissa = null; occupato = passando;
}
async function tocca(id) {
  const f = ep.tocca[id]; nuovi.delete(id); segna();
  if (f) return f(g, st);
  const solite = {pc: 'There’s nothing else to do on the computer for now.', telefono: 'You don’t need to call anyone now.', cellulare: 'No new messages.', cavo: 'It’s your computer’s network cable. There’s no reason to unplug it now.', libero: 'A free desk. You don’t need it now.', carla: null, nadir: null, titolare: null};
  if (solite[id]) return g.parla('tu', solite[id]);
  return g.parla(id, {carla: 'Everything all right? I’m on invoices until lunch.', nadir: 'If something looks wrong, call me. Extension 210.', titolare: 'Hi! This ficus drinks more than I do.'}[id] || '…');
}
const ferma = () => { viaggi.get('tu')?.ok(false); };
const naturale = {carla: 0, nadir: 0, titolare: -Math.PI * .72, tecnico: Math.PI / 2}, mete = {};
function guardaVerso(chi, verso) { mete[chi] = verso ? angolo(dove(chi), verso) : naturale[chi]; if (VELOCE) mondo.persone[chi].radice.rotation.y = mete[chi]; }

// ---------------------------------------------------------------------- the camera
const stretto = () => innerWidth / innerHeight < .8;
function inquadra(id) {
  const l = LUOGHI[id], s = stretto() ? 1.45 : 1;
  if (id === 'pc' || id === 'libero') { const m = mondo.vetri[id === 'pc' ? 'tuo' : 'libero'].getWorldPosition(new T.Vector3()); vista.fissa = {pos: m.clone().add(v2.set(.0, .02, .92 * s)), mira: m.clone(), schermo: true}; return; }
  const a = l.sta, b = l.chi ? dove(id) : l.guarda, c = new T.Vector3((a[0] + b[0]) / 2, id === 'cavo' ? .35 : l.chi ? .92 : .85, (a[1] + b[1]) / 2);
  const d = id === 'cavo' ? [-.95, .95, -.75] : id === 'tecnico' ? [.5, .45, 1] : [.5, .5, 1], k = (l.chi ? 6.3 : 4.6) * s;
  const alto = id === 'cavo' ? .1 : -.35 * s;
  vista.fissa = {pos: c.clone().add(v2.set(...d).normalize().multiplyScalar(k)), mira: c.clone().add(v2.set(0, alto, 0)), dentro: id === 'titolare'};
}
function muoviCamera(dt) {
  mondo.gruppi.vetrata.visible = !vista.fissa?.dentro;
  tu.radice.visible = !(vista.fissa?.schermo && vista.pos.distanceTo(vista.fissa.pos) < 2.2);
  const k = VELOCE || CALMO ? 60 : 1; let pos, mira, vel = 3.4;
  if (vista.fissa) { pos = vista.fissa.pos; mira = vista.fissa.mira; vel = 4.4; }
  else if (!giocando) { const a = .56 + Math.sin(performance.now() / 9000) * (CALMO ? 0 : .13), d = stretto() ? 62 : 54; mira = v2.set(stretto() ? .4 : -6.6, stretto() ? -4.5 : .2, stretto() ? 0 : 3.4); pos = v.set(Math.sin(a) * d * .78, d * .56, Math.cos(a) * d * .78).add(mira); vel = 60; }
  else {
    const p = tu.radice.position; vista.centro.set(morbido(vista.centro.x, T.MathUtils.clamp(p.x, -6.2, 6), 4 * k, dt), .7, morbido(vista.centro.z, T.MathUtils.clamp(p.z, -3.6, 3.4), 4 * k, dt));
    vista.giro = morbido(vista.giro, vista.giroV, 9, dt); const a = .5 + vista.giro, d = (stretto() ? 25 : 17.5) * vista.zoom; mira = vista.centro; pos = v.set(Math.sin(a) * d * .74, d * .62, Math.cos(a) * d * .74).add(mira);
  }
  const f = 1 - Math.exp(-vel * k * dt); vista.pos.lerp(pos, vista.pos.lengthSq() ? f : 1); vista.mira.lerp(mira, f); camera.position.copy(vista.pos); camera.lookAt(vista.mira);
}

// ---------------------------------------------------------------------- what the episodes can do
const orologio = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const minutiDi = o => { const [a, b] = o.split(':').map(Number); return a * 60 + b; };
const durata = s => { const m = Math.floor(s / 60), r = Math.round(s % 60); return `${m ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : ''}${m && r ? ' and ' : ''}${r || !m ? `${r} seconds` : ''}`; };
function segna() { for (const [id, e] of Object.entries(etichette)) e.b.classList.toggle('nuovo', nuovi.has(id)); }
const g = {
  suona, stato(k, x) { TAI.stato.vero[k] = x; },
  compito(testo, dove = []) { nuovi = new Set(dove); segna(); const c = $('.compito .cosa'); c.textContent = testo; c.parentElement.classList.remove('lampo'); void c.offsetWidth; c.parentElement.classList.add('lampo'); },
  async parla(chi, testo) {
    const p = mondo.persone[chi]; if (p) p.stato.parla = 1; const r = await ui.parla(chi, testo); if (p) p.stato.parla = 0; return r;
  },
  scegli: (chi, t, o) => ui.scegli(chi, t, o), posta: (m, a, visto) => ui.posta(m, a, visto), gestionale: k => ui.gestionale(k), chat: c => ui.chat(c), accesso: () => ui.accesso(),
  async chiudi() { ui.via(); await aspetta(150); },
  async squilla() { ui.via(); tu.posa('telefono'); tu.cornetta.visible = true; suona('squillo'); await aspetta(1150); },
  async sbaglio(v, penale = 0) {
    const m = TAI.stato.missioni[ep.id]; if (!m.errori.includes(v)) m.errori.push(v);
    TAI.evento('spiegazione', {titolo: v, tono: 'errore', missione: ep.id}); suona('sbagliato'); radice.classList.add('sbagliato'); if (conto) conto.fermo = true;
    await ui.sbaglio(v); radice.classList.remove('sbagliato'); if (conto) { conto.fermo = false; conto.passati = Math.min(conto.passati + penale, 3599); } ui.via();
  },
  schermo: (c, n) => mondo.schermo(c, n),
  cellulare(acceso) { mondo.cellulare.userData.vibra = acceso; mondo.cellulare.material.color.set(acceso ? '#ef5a1f' : '#2b3a34'); },
  allarme(si) { mondo.cavo.perde(si); if (si) { mondo.cavo.attacca(); $('.conto').hidden = false; } },
  async staccaCavo() { tu.posa('annaffia'); await aspetta(480); mondo.cavo.stacca(); suona('stacca'); vista.scossa = 1; await aspetta(900); tu.posa('piedi'); },
  segnaNadir() { nadirDopo = durata(conto.passati); conto.ferma = true; $('.conto').classList.add('ok'); $('.conto small').textContent = 'Nadir found out after'; },
  entraTecnico(subito) {
    const p = mondo.persone.tecnico; p.radice.visible = true; ferma2('tecnico');
    if (subito || VELOCE) { p.radice.position.set(-7, 0, 3.45); mete.tecnico = Math.PI / 2; return; }
    p.radice.position.set(-10.2, 0, 3.45); p.radice.rotation.y = Math.PI / 2; cammina('tecnico', [[-7, 3.45]], {vel: 1.7}).then(() => { mete.tecnico = Math.PI / 2; });
  },
  async scappaTecnico() { ui.via(); if (VELOCE) return; const via = strade.strada(dove('tecnico'), [-3.5, -4.7]); vista.fissa = {segui: 'tecnico', pos: new T.Vector3(), mira: new T.Vector3()}; suona('passo'); await cammina('tecnico', via, {vel: 3.6}); mete.tecnico = Math.PI; await aspetta(600); inquadra('tecnico'); },
  async esceTecnico() { ui.via(); if (!VELOCE) await cammina('tecnico', [[-10.2, 3.45]], {vel: 2.4}); mondo.persone.tecnico.radice.visible = false; },
  async arrivaNadir() { ui.via(); const p = mondo.persone.nadir; p.posa('piedi'); vista.fissa = null; const [x, z] = dove('tu'), a = strade.strada(dove('nadir'), [x - 1.0, z + .35]); if (!VELOCE) p.radice.position.set(-4.4, 0, -2.6); vista.fissa = {segui: 'nadir', pos: new T.Vector3(), mira: new T.Vector3()}; tu.posa('piedi'); await cammina('nadir', VELOCE ? a : strade.strada([-4.4, -2.6], [x - 1.0, z + .35]), {vel: 4.6}); mete.nadir = angolo(dove('nadir'), [x, z]); mete.tu = angolo([x, z], dove('nadir')); const c = new T.Vector3(x - .5, .75, z); vista.fissa = {pos: c.clone().add(new T.Vector3(2.6, 2.4, 5)), mira: c}; await aspetta(500); },
  fatto() { passando = true; finito?.(); }
};
const ferma2 = chi => viaggi.get(chi)?.ok(false);

async function velo(testo, dentro) {
  const w = $('.velo'); $('.velo b').textContent = testo; w.classList.add('su'); await aspetta(520); dentro(); await aspetta(900); w.classList.remove('su'); await aspetta(250);
}
async function gioca(da = 0) {
  const righe = [];
  for (let n = da; n < EPISODI.length; n++) {
    const e = EPISODI[n]; occupato = true;
    await velo(e.ora, () => {
      ep = e; st = {}; conto = null; giocando = true; vista.fissa = null; TAI.stato.missione_corrente = e.id; TAI.stato.vero = {rete: true};
      radice.classList.add('gioca'); $('.inizio').hidden = true; $('.compito').hidden = false; $('.compito time').textContent = e.ora; $('.compito b').textContent = e.titolo; $('.conto').hidden = true; $('.conto').classList.remove('ok');
      $('.tacche').innerHTML = EPISODI.map((x, i) => `<i class="${i < n ? (TAI.stato.missioni[x.id].errori.length ? 'no' : 'ok') : i === n ? 'ora' : ''}"></i>`).join(''); $('.tacche').setAttribute('aria-label', `Episode ${n + 1} of ${EPISODI.length}`);
      if (n === da) { mondo.persone.tu.radice.position.set(.6, 0, 2.6); vista.centro.set(.6, .7, 2.6); mete.tu = -.8; }
      tu.posa('piedi'); mondo.colloca('nadir', -5.7, -3.58, 0, 'scrive'); mete.nadir = 0; mondo.persone.tecnico.radice.visible = false; mondo.cavo.attacca(); mondo.cavo.perde(false); g.cellulare(false); mondo.schermo('tuo', 'fermo'); mondo.schermo('libero', 'fermo');
      if (e.conto) conto = {passati: 0, tetto: e.conto, ora: minutiDi(e.ora)};
    });
    passando = false; g.compito(e.consegna, e.nuovi); const fine = new Promise(ok => { finito = ok; }); e.prepara(g); occupato = false;
    await fine; TAI.stato.missioni[e.id].fatta = true; TAI.evento('missione_completata', {id: e.id}); occupato = true; ui.via(); await aspetta(200); suona('giusto');
    righe.push({titolo: e.titolo, errori: TAI.stato.missioni[e.id].errori});
    const ultimo = n === EPISODI.length - 1;
    if (e.fine) await ui.episodio(e, ultimo); ui.via();
  }
  giocando = false; ep = null; vista.fissa = null; radice.classList.remove('gioca'); $('.compito').hidden = $('.conto').hidden = true; mondo.cavo.perde(false); TAI.stato.finito = true;
  TAI.evento('training_finito', {missioni: TAI.stato.missioni});
  await ui.fine(righe, nadirDopo); ui.via();
  for (const m of Object.values(TAI.stato.missioni)) Object.assign(m, {fatta: false, errori: []}); TAI.stato.finito = false; nadirDopo = ''; $('.conto small').textContent = 'Since you clicked';
  gioca(0);
}

// ---------------------------------------------------------------------- controls
const anello = new T.Mesh(new T.RingGeometry(.17, .24, 40), new T.MeshBasicMaterial({color: '#14573d', transparent: true, opacity: .75, depthWrite: false})); anello.rotation.x = -Math.PI / 2; anello.position.y = .02; anello.visible = false; scena.add(anello);
const segno = anello, raggio = new T.Raycaster(), piano = new T.Plane(new T.Vector3(0, 1, 0), 0), tasti = new Set(); let giu = null;
canvas.addEventListener('pointerdown', e => { giu = {x: e.clientX, y: e.clientY, g: vista.giroV, mosso: false}; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!giu) return; const d = e.clientX - giu.x; if (Math.hypot(d, e.clientY - giu.y) > 7) giu.mosso = true; if (giu.mosso) vista.giroV = T.MathUtils.clamp(giu.g - d * .005, -.75, .62); });
canvas.addEventListener('pointerup', e => {
  const m = giu; giu = null; if (!m || m.mosso || occupato || !giocando) return; attiva();
  raggio.setFromCamera(new T.Vector2(e.offsetX / canvas.clientWidth * 2 - 1, 1 - e.offsetY / canvas.clientHeight * 2), camera); const p = raggio.ray.intersectPlane(piano, v); if (!p) return;
  const a = [T.MathUtils.clamp(p.x, -8.7, 8.7), T.MathUtils.clamp(p.z, -5.7, 5.7)], via = strade.strada(dove('tu'), a), f = strade.libero(...a) ? a : via.at(-2) || via[0]; if (!strade.libero(...a)) via.pop();
  if (!via.length) return; tu.posa('piedi'); segno.position.set(f[0], .02, f[1]); segno.visible = true; segno.userData.t = 0; cammina('tu', via).then(ok => { if (ok) segno.visible = false; });
});
canvas.addEventListener('wheel', e => { e.preventDefault(); vista.zoom = T.MathUtils.clamp(vista.zoom * Math.exp(e.deltaY * .001), .6, 1.75); }, {passive: false});
const FRECCE = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0]};
addEventListener('keydown', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (FRECCE[k] && giocando && !occupato) { tasti.add(k); e.preventDefault(); } });
addEventListener('keyup', e => tasti.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => tasti.clear());
$('nav').addEventListener('click', async e => {
  const b = e.target.closest('[data-fa]'); if (!b) return;
  if (b.dataset.fa === 'suono') { const si = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', si); b.textContent = si ? 'Sound' : 'Muted'; attiva(); muto(!si); return; }
  if (occupato || !giocando) return; occupato = true; ferma(); await ui.procedura(markdown([procedura, esempi, persone].join('\n\n'))); ui.via(); occupato = false;
});
$('[data-testid=comincia]').addEventListener('click', () => { attiva(); suona('tocco'); $('.inizio').classList.add('via'); gioca(0); });

// ---------------------------------------------------------------------- drawing
let prima = performance.now(), passo = 0, lenti = 0, fotogrammi = 0, battito = 0;
function misura() { const w = radice.clientWidth, h = radice.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); for (const e of Object.values(etichette)) e.w = 0; }
new ResizeObserver(misura).observe(radice); misura();
const gira = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

function muovi(dt) {
  for (const [chi, w] of viaggi) {
    const p = mondo.persone[chi], r = p.radice, [x, z] = w.punti[0], dx = x - r.position.x, dz = z - r.position.z, d = Math.hypot(dx, dz), s = w.vel * dt; delete mete[chi];
    p.stato.cammina = morbido(p.stato.cammina, 1, 10, dt); p.stato.passo = (p.stato.passo || 0) + s * 3.5;
    if (d > .02) r.rotation.y = gira(r.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-13 * dt));
    if (d <= s) { r.position.x = x; r.position.z = z; w.punti.shift(); if (!w.punti.length) w.ok(true); } else { r.position.x += dx / d * s; r.position.z += dz / d * s; }
  }
  let mx = 0, mz = 0; for (const k of tasti) { mx += FRECCE[k][0]; mz += FRECCE[k][1]; }
  if ((mx || mz) && giocando && !occupato) {
    if (viaggi.has('tu')) ferma(); segno.visible = false; const a = Math.atan2(mx, mz) + .5 + vista.giro, r = tu.radice, s = 3.4 * dt, x = r.position.x + Math.sin(a) * s, z = r.position.z + Math.cos(a) * s; delete mete.tu;
    if (strade.libero(x, z)) { r.position.x = x; r.position.z = z; } else if (strade.libero(x, r.position.z)) r.position.x = x; else if (strade.libero(r.position.x, z)) r.position.z = z;
    r.rotation.y = gira(r.rotation.y, a, 1 - Math.exp(-13 * dt)); tu.stato.cammina = morbido(tu.stato.cammina, 1, 10, dt); tu.stato.passo = (tu.stato.passo || 0) + s * 3.5;
  } else for (const [n, p] of Object.entries(mondo.persone)) if (!viaggi.has(n)) p.stato.cammina = morbido(p.stato.cammina, 0, 12, dt);
  const f = Math.floor((tu.stato.passo || 0) / Math.PI); if (f !== passo) { passo = f; if (tu.stato.cammina > .5) suona('passo'); }
  for (const [n, a] of Object.entries(mete)) { const r = mondo.persone[n].radice; r.rotation.y = gira(r.rotation.y, a, 1 - Math.exp(-9 * dt)); }
}
function disegnaEtichette(dt) {
  const mostra = giocando && !occupato, w = radice.clientWidth, h = radice.clientHeight, vive = [];
  for (const [id, e] of Object.entries(etichette)) {
    const c = mostra && ep && (id !== 'tecnico' || mondo.persone.tecnico.radice.visible); if (e.b.hidden === c) e.b.hidden = !c; if (!c) continue;
    punto(id).project(camera); e.ax = (v.x + 1) / 2 * w; e.ay = (1 - v.y) / 2 * h; e.w ||= e.b.offsetWidth; const m = e.w / 2 + 8;
    e.fuori = e.ax < -30 || e.ax > w + 30 || e.ay < 40 || e.ay > h + 30; e.tx = T.MathUtils.clamp(e.ax, m, w - m); e.ty = T.MathUtils.clamp(e.ay - 20, 128, h - 26); vive.push(e);
  }
  for (let k = 0; k < 14; k++) for (let i = 0; i < vive.length; i++) for (let j = i + 1; j < vive.length; j++) {
    const a = vive[i], b = vive[j], ox = (a.w + b.w) / 2 + 6 - Math.abs(a.tx - b.tx), oy = 38 - Math.abs(a.ty - b.ty); if (ox <= 0 || oy <= 0) continue;
    if (oy < ox) { const s = a.ty < b.ty || (a.ty === b.ty && i < j) ? 1 : -1; a.ty -= s * oy / 2; b.ty += s * oy / 2; } else { const s = a.tx < b.tx ? 1 : -1; a.tx -= s * ox / 2; b.tx += s * ox / 2; }
  }
  for (const e of vive) {
    const dx = e.tx - e.ax, dy = e.ty - e.ay, salto = e.nuova !== true; e.nuova = true; e.dx = salto ? dx : morbido(e.dx, dx, 14, dt); e.dy = salto ? dy : morbido(e.dy, dy, 14, dt);
    const x = e.ax + e.dx, y = e.ay + e.dy; e.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; e.b.classList.toggle('fuori', e.fuori);
    const lx = e.ax - x, ly = e.ay - y; e.b.firstChild.style.cssText = `height:${Math.hypot(lx, ly).toFixed(1)}px;transform:rotate(${(Math.atan2(-lx, ly)).toFixed(3)}rad)`; e.b.classList.toggle('lontana', e.fuori || Math.hypot(lx, ly) > 170);
  }
  if (!mostra) for (const e of Object.values(etichette)) e.nuova = false;
}
let ultimoConto = '';
function tic(ora) {
  requestAnimationFrame(tic); const dt = Math.max(0, Math.min(.05, (ora - prima) / 1000)), grezzo = ora - prima; prima = ora; const t = ora / 1000; if (document.hidden) return;
  muovi(dt); mondo.aggiorna(dt, t);
  if (vista.fissa?.segui) { const [x, z] = dove(vista.fissa.segui); vista.fissa.mira.set(x, .7, z); vista.fissa.pos.set(x + 4.2, 5.4, z + 8.4); }
  muoviCamera(dt); if (vista.scossa > 0) { vista.scossa -= dt * 3; camera.position.x += Math.sin(t * 70) * .03 * Math.max(0, vista.scossa); }
  if (mondo.cellulare.userData.vibra) mondo.cellulare.parent.position.x = -1.78 + (Math.sin(t * 2.2) > .1 ? Math.sin(t * 90) * .007 : 0);
  if (segno.visible) { const k = segno.userData.t += dt; segno.scale.setScalar(1 + Math.sin(k * 6) * .09); }
  if (conto) {
    if (!conto.fermo && !conto.ferma && !(occupato && !ui.aperto())) conto.passati += dt * 1.6;
    const s = Math.floor(conto.passati), testo = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (testo !== ultimoConto) { ultimoConto = testo; $('.conto b').textContent = testo; $('.compito time').textContent = orologio(conto.ora + s / 60); }
    if (TAI.stato.vero.rete && t - battito > 1.5 && giocando) { battito = t; suona('battito'); }
  }
  disegnaEtichette(dt); renderer.render(scena, camera);
  // If the graphics card struggles, lower the sharpness instead of dropping frames.
  if (++fotogrammi > 40 && fotogrammi < 400 && grezzo < 400) { lenti += grezzo > 30 ? 1 : 0; if (lenti > 45) { lenti = -9999; renderer.setPixelRatio(1); sole.shadow.mapSize.set(1024, 1024); sole.shadow.map?.dispose(); sole.shadow.map = null; misura(); } }
}
document.fonts?.ready.then(() => { mondo.scrivi('Company Z Systems'); mondo.schermo('tuo', 'fermo'); mondo.schermo('libero', 'fermo'); });
requestAnimationFrame(tic);
const da = EPISODI.findIndex(e => e.id === par.get('da')); if (da >= 0) gioca(da);
