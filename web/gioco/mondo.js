import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {persona} from './persone.js';

// Company Z's office in miniature: everything is made of shapes and canvases drawn here, no files to download.
// Sizes in metres. The room goes from -9 to 9 in x and from -6 to 6 in z; the walls are at the back (-z) and on the left (-x).

export const LARGO = 9, FONDO = 6;
const V = (x, y, z) => new T.Vector3(x, y, z);
const memoria = new Map();
export const mat = (colore, ruvido = .75, altro) => {
  const k = colore + ruvido + JSON.stringify(altro || '');
  if (!memoria.has(k)) memoria.set(k, new T.MeshStandardMaterial({color: colore, roughness: ruvido, ...altro}));
  return memoria.get(k);
};
const C = {muro: '#eef0ea', zocco: '#2b6a4f', legno: '#dcb98a', chiaro: '#eedcbd', bianco: '#f6f6f2', scuro: '#2a2e36', grigio: '#a9b0b5', verde: '#14573d', foglia: '#3c8a5a', coccio: '#c98a63'};

export function scatola(l, h, p, m, x = 0, y = 0, z = 0, raggio = .025) {
  const o = new T.Mesh(raggio ? new RoundedBoxGeometry(l, h, p, 3, Math.min(raggio, l / 2.01, h / 2.01, p / 2.01)) : new T.BoxGeometry(l, h, p), m);
  o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; return o;
}
const tondo = (r1, r2, h, m, x = 0, y = 0, z = 0, lati = 28) => { const o = new T.Mesh(new T.CylinderGeometry(r1, r2, h, lati), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; return o; };
const gruppo = (x = 0, z = 0, giro = 0, ...figli) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = giro; g.add(...figli); return g; };

export function tela(w, h, disegna) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; disegna(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const FONT = "'Geist Variable', 'Geist', system-ui, sans-serif";

/* A soft shadow drawn under the furniture: it adds weight at no cost to the graphics card. */
let texOmbra;
function ombra(l, p, x, z, forza = .34) {
  texOmbra ||= tela(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 8, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(38,30,20,1)'); g.addColorStop(.55, 'rgba(38,30,20,.55)'); g.addColorStop(1, 'rgba(38,30,20,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
  const o = new T.Mesh(new T.PlaneGeometry(l * 1.45, p * 1.45), new T.MeshBasicMaterial({map: texOmbra, transparent: true, opacity: forza, depthWrite: false}));
  o.rotation.x = -Math.PI / 2; o.position.set(x, .012, z); o.renderOrder = 1; o.userData.libero = true; return o;
}

/* Merges still shapes with the same material: from hundreds of draw calls to a few dozen. */
function salda(g) {
  g.updateMatrixWorld(true);
  const inverso = g.matrixWorld.clone().invert(), per = new Map(), via = [];
  g.traverse(o => {
    if (!o.isMesh || o.userData.libero || o.material.transparent) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inverso.clone().multiply(o.matrixWorld));
    for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
    if (!per.has(o.material)) per.set(o.material, []);
    per.get(o.material).push(geo); via.push(o);
  });
  via.forEach(o => o.removeFromParent());
  for (const [m, gs] of per) { const o = new T.Mesh(mergeGeometries(gs), m); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}

// ---------------------------------------------------------------------- furniture
function scrivania(l = 1.7, p = .8) {
  const g = new T.Group(), gamba = mat(C.bianco, .5);
  g.add(scatola(l, .045, p, mat(C.chiaro, .55), 0, .7, 0, .018));
  for (const x of [-1, 1]) g.add(scatola(.05, .7, p * .86, gamba, x * (l / 2 - .09), 0, 0, .015));
  g.add(scatola(l - .2, .3, .02, gamba, 0, .38, -p * .3, 0), ombra(l, p, 0, 0));
  return g;
}
function sedia(colore = '#35604f') {
  const g = new T.Group(), m = mat(colore, .9), f = mat(C.scuro, .5);
  g.add(scatola(.46, .07, .44, m, 0, .37, 0, .03), scatola(.42, .42, .06, m, 0, .5, .23, .03), tondo(.028, .028, .3, f, 0, .08, 0, 12));
  for (let i = 0; i < 5; i++) { const r = scatola(.26, .03, .045, f, 0, .05, 0, .012), a = i * Math.PI * 2 / 5; r.position.x = Math.cos(a) * .13; r.position.z = Math.sin(a) * .13; r.rotation.y = -a; g.add(r); }
  g.add(ombra(.5, .5, 0, 0, .28)); return g;
}
function monitor(l = .62) {
  const g = new T.Group(), n = mat(C.scuro, .4);
  g.add(scatola(l, l * .62, .035, n, 0, .13, 0, .012), scatola(.05, .16, .04, n, 0, 0, -.03, .01), scatola(.24, .015, .16, n, 0, 0, -.01, .007));
  const v = new T.Mesh(new T.PlaneGeometry(l - .035, l * .62 - .035), new T.MeshBasicMaterial({color: '#fff', toneMapped: false}));
  v.position.set(0, .13 + l * .31, .0185); v.userData.libero = true; g.add(v); g.userData.vetro = v; return g;
}
const tastiera = () => scatola(.4, .018, .14, mat('#d9dcdb', .6), 0, 0, 0, .008);
function telefono() {
  const g = new T.Group(), n = mat(C.scuro, .45), b = scatola(.19, .045, .2, n, 0, 0, 0, .018); b.rotation.x = .16;
  const corn = new T.Group(); corn.add(scatola(.05, .035, .2, n, 0, 0, 0, .016)); corn.position.set(-.055, .06, 0); corn.rotation.x = .16;
  g.add(b, corn, scatola(.075, .006, .05, mat('#9fd3b6', .4), .04, .057, -.05, .002)); g.userData.cornetta = corn; return g;
}
function pianta(h = 1, tipo = 0) {
  const g = new T.Group(), m = mat(tipo ? '#4d9a63' : C.foglia, .8, {side: T.DoubleSide});
  g.add(tondo(.17 * h, .13 * h, .28 * h, mat(tipo ? '#e9e4d8' : C.coccio, .85), 0, 0, 0), ombra(.45 * h, .45 * h, 0, 0));
  const f = new T.SphereGeometry(1, 10, 8), n = tipo ? 13 : 10;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = .08 + .2 * ((i * 7) % 5) / 5, o = new T.Mesh(f, m); o.castShadow = o.receiveShadow = true;
    o.scale.set(.085 * h, .3 * h, .022 * h).multiplyScalar(.8 + ((i * 3) % 4) * .14);
    o.position.set(Math.cos(a) * r * h, (.5 + ((i * 5) % 7) * .055) * h, Math.sin(a) * r * h); o.rotation.set(Math.sin(a) * .55, -a, -Math.cos(a) * .55); g.add(o);
  }
  return g;
}
function scaffale(l, h, piani, riempi) {
  const g = new T.Group(), m = mat(C.chiaro, .6);
  for (const x of [-1, 1]) g.add(scatola(.035, h, .34, m, x * l / 2, 0, 0, .01));
  for (let i = 0; i <= piani; i++) { const y = .06 + i * (h - .1) / piani; g.add(scatola(l, .03, .34, m, 0, y, 0, .008)); if (i < piani) riempi?.(g, y + .03, i); }
  g.add(ombra(l, .4, 0, 0)); return g;
}
const COSTE = ['#14573d', '#d5a03a', '#e9e6dc', '#4d6f94', '#b9c8bd', '#8c5a44'];
const raccoglitori = (n, l) => (g, y, i) => { for (let k = 0; k < n; k++) if ((k * 5 + i * 3) % 7) g.add(scatola(.062, .27 + ((k + i) % 3) * .012, .23, mat(COSTE[(k * 2 + i) % 6], .8), -l / 2 + .1 + k * .074, y, 0, .006)); };
function bobine(g, y, i) {
  for (let k = 0; k < 3; k++) { const c = ['#c9683c', '#3e6d9a', '#e0b13f', '#444a55', '#5a9a6e'][(k + i * 2) % 5], b = new T.Group();
    for (const s of [-1, 1]) { const d = tondo(.15, .15, .02, mat('#c9ad80', .8), 0, 0, 0, 22); d.rotation.x = Math.PI / 2; d.position.set(0, 0, s * .1); b.add(d); }
    const r = tondo(.115, .115, .18, mat(c, .5), 0, 0, 0, 22); r.rotation.x = Math.PI / 2; r.position.set(0, 0, 0); b.add(r); b.position.set(-.42 + k * .42, y + .15, 0); g.add(b); }
}

// ---------------------------------------------------------------------- drawn screens
export const SCHERMI = {
  fermo: (c, w, h) => { c.fillStyle = '#1d6a4c'; c.fillRect(0, 0, w, h); c.fillStyle = '#2b7f5e'; c.beginPath(); c.arc(w * .72, h * .9, h * .62, 0, 7); c.fill(); c.fillStyle = '#e7f2ec'; c.font = `600 ${h * .12}px ${FONT}`; c.fillText('Company Z', w * .07, h * .2); },
  posta: (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#14573d'; c.fillRect(0, 0, w, h * .1); c.fillStyle = '#eef1ef'; c.fillRect(0, h * .1, w * .3, h);
    for (let i = 0; i < 6; i++) { c.fillStyle = i ? '#c5ccc8' : '#ef5a1f'; c.fillRect(w * .03, h * (.17 + i * .13), w * .17, h * .025); c.fillStyle = '#d9dedb'; c.fillRect(w * .03, h * (.21 + i * .13), w * .23, h * .018); }
    c.fillStyle = '#23262d'; c.fillRect(w * .35, h * .18, w * .38, h * .04); c.fillStyle = '#c9cfcc'; for (let i = 0; i < 7; i++) c.fillRect(w * .35, h * (.3 + i * .065), w * (i % 3 === 2 ? .35 : .56), h * .022); },
  allarme: (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#ef5a1f'; c.fillRect(0, 0, w, h * .24); c.fillStyle = '#fff'; c.font = `600 ${h * .1}px ${FONT}`; c.fillText('Page not found', w * .06, h * .155); c.fillStyle = '#c9cfcc'; for (let i = 0; i < 5; i++) c.fillRect(w * .06, h * (.36 + i * .09), w * (.8 - i * .1), h * .03); },
  spento: (c, w, h) => { c.fillStyle = '#15171b'; c.fillRect(0, 0, w, h); },
  fogli: (c, w, h) => { c.fillStyle = '#fbfcfb'; c.fillRect(0, 0, w, h); c.fillStyle = '#2f7d5a'; c.fillRect(0, 0, w, h * .1); c.strokeStyle = '#d9dedb'; c.lineWidth = 2; for (let i = 1; i < 9; i++) { c.beginPath(); c.moveTo(0, h * (.1 + i * .1)); c.lineTo(w, h * (.1 + i * .1)); c.stroke(); c.beginPath(); c.moveTo(w * i / 7, h * .1); c.lineTo(w * i / 7, h); c.stroke(); } c.fillStyle = '#9fb5a9'; for (let i = 0; i < 20; i++) c.fillRect(w * ((i * 3) % 7) / 7 + 8, h * (.13 + (i % 8) * .1), w * .08, h * .035); },
  codice: (c, w, h) => { c.fillStyle = '#20252b'; c.fillRect(0, 0, w, h); const k = ['#7fc9a0', '#d8dee0', '#e3b75c', '#8fb3d6']; for (let i = 0; i < 12; i++) { c.fillStyle = k[i % 4]; c.fillRect(w * (.05 + (i % 3) * .05), h * (.07 + i * .075), w * (.2 + ((i * 7) % 5) * .1), h * .028); } }
};
const imposta = (v, nome) => { v.material.map?.dispose(); v.material.map = tela(512, 318, SCHERMI[nome]); v.material.needsUpdate = true; };

// ---------------------------------------------------------------------- the room
function guscio(nome) {
  const g = new T.Group(), H = 3;
  const legno = tela(1024, 1024, (c, w) => {
    c.fillStyle = '#cbb18c'; c.fillRect(0, 0, w, w);
    let s = 7; const caso = () => (s = (s * 16807) % 2147483647) / 2147483647, righe = 12, p = w / righe;
    for (let r = 0; r < righe; r++) for (let x = -caso() * 340; x < w;) { const l = 250 + caso() * 160, v = caso(); c.fillStyle = `hsl(${34 + v * 5} ${34 + v * 8}% ${66 + v * 7}%)`; c.fillRect(x, r * p, l - 2, p - 2);
      c.strokeStyle = 'rgba(120,80,40,.09)'; for (let i = 0; i < 4; i++) { const y = r * p + caso() * p; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + l * .3, y + 5, x + l * .6, y - 5, x + l, y + 2); c.stroke(); } x += l; }
  });
  legno.wrapS = legno.wrapT = T.RepeatWrapping; legno.repeat.set(3, 2);
  const base = scatola(18.5, .5, 12.5, mat('#f3f3ee', .85), 0, -.52, 0, .12); g.add(base);
  const pav = new T.Mesh(new T.PlaneGeometry(18, 12), new T.MeshStandardMaterial({map: legno, roughness: .52})); pav.rotation.x = -Math.PI / 2; pav.receiveShadow = true; pav.name = 'pavimento'; pav.userData.libero = true; g.add(pav);

  const alto = mat(C.muro, .92), basso = mat(C.zocco, .85), orlo = mat('#fbfbf8', .7), S = .22;
  // back wall with three windows
  const finestre = [[-6.2, 1.9], [-1.9, 2.3], [1.7, 1.6]], zf = -6 - S / 2;
  const muro = (x1, x2, y1, y2) => g.add(scatola(x2 - x1, y2 - y1, S, y1 === 0 ? basso : alto, (x1 + x2) / 2, y1, zf, 0));
  muro(-9 - S, 9, 0, .95);
  let x0 = -9 - S; for (const [x, l] of finestre) { muro(x0, x - l / 2, .95, H); muro(x - l / 2, x + l / 2, 2.45, H); x0 = x + l / 2; } muro(x0, 9, .95, H);
  g.add(scatola(18 + S, .05, S + .06, orlo, -S / 2, .95, zf, .01), scatola(18 + S * 1.5, .08, S + .08, orlo, -S / 2, H, zf, .02));
  const cielo = new T.MeshBasicMaterial({map: tela(256, 256, (c, w) => { const s = c.createLinearGradient(0, 0, 0, w); s.addColorStop(0, '#bfe0ee'); s.addColorStop(.75, '#eef7f2'); s.addColorStop(1, '#cfe3cf'); c.fillStyle = s; c.fillRect(0, 0, w, w); c.fillStyle = '#a9ceb2'; c.beginPath(); c.arc(w * .2, w * 1.12, 90, 0, 7); c.arc(w * .75, w * 1.18, 110, 0, 7); c.fill(); }), toneMapped: false});
  for (const [x, l] of finestre) {
    const v = new T.Mesh(new T.PlaneGeometry(l, 1.5), cielo); v.position.set(x, 1.72, -6.1); v.userData.libero = true; g.add(v);
    g.add(scatola(l + .1, .06, .1, orlo, x, 2.41, -5.99, .01), scatola(l + .16, .05, .24, orlo, x, .97, -5.93, .015));
    for (const k of [-1, 0, 1]) g.add(scatola(.055, 1.45, .07, orlo, x + k * l / 2, .98, -6, .01));
  }
  // left wall with the entrance door
  const lato = (z1, z2, y1, y2) => g.add(scatola(S, y2 - y1, z2 - z1, y1 === 0 ? basso : alto, -9 - S / 2, y1, (z1 + z2) / 2, 0));
  lato(-6, 2.6, 0, .95); lato(-6, 2.6, .95, H); lato(4.3, 6, 0, .95); lato(4.3, 6, .95, H); lato(2.6, 4.3, 2.3, H);
  g.add(scatola(S + .06, .05, 8.6, orlo, -9 - S / 2, .95, -1.7, .01), scatola(S + .06, .05, 1.7, orlo, -9 - S / 2, .95, 5.15, .01), scatola(S + .08, .08, 12 + S, orlo, -9 - S / 2, H, -S / 2, .02));
  for (const z of [2.6, 4.3]) g.add(scatola(S + .06, 2.34, .07, orlo, -9 - S / 2, 0, z, .01)); g.add(scatola(S + .06, .08, 1.77, orlo, -9 - S / 2, 2.28, 3.45, .01));
  g.add(scatola(18.2, .07, .16, orlo, .02, 0, 6.05, .02), scatola(.16, .07, 12.1, orlo, 9.05, 0, 0, .02));
  salda(g);
  const insegna = new T.Mesh(new T.PlaneGeometry(2.6, .65), new T.MeshStandardMaterial({transparent: true, roughness: .6}));
  insegna.position.set(-8.985, 1.95, .5); insegna.rotation.y = Math.PI / 2; g.add(insegna);
  g.userData.scrivi = testo => { insegna.material.map?.dispose(); insegna.material.map = tela(1024, 256, (c, w, h) => { c.fillStyle = '#14573d'; let d = 150; do { c.font = `600 ${d}px ${FONT}`; d -= 6; } while (c.measureText(testo).width > w - 30 && d > 30); c.textBaseline = 'middle'; c.fillText(testo, 10, h / 2); }); insegna.material.needsUpdate = true; };
  g.userData.scrivi(nome);
  return g;
}

export function preparaLuci(scena, renderer, {risoluzione = 2048} = {}) {
  const p = new T.PMREMGenerator(renderer); scena.environment = p.fromScene(new RoomEnvironment(), .04).texture; scena.environmentIntensity = .42; p.dispose();
  scena.add(new T.HemisphereLight('#f4fbff', '#d8b48a', .95));
  const sole = new T.DirectionalLight('#fff0d8', 2.7); sole.position.set(-6.5, 14, 8.5); sole.target.position.set(.5, 0, -.5); sole.castShadow = true;
  Object.assign(sole.shadow.camera, {left: -13, right: 13, top: 11, bottom: -11, near: 2, far: 34}); sole.shadow.mapSize.set(risoluzione, risoluzione); sole.shadow.bias = -.0004; sole.shadow.normalBias = .03; sole.shadow.radius = 5;
  scena.add(sole, sole.target); return sole;
}

export function creaMondo({nome = 'Company Z', tutti = true} = {}) {
  const mondo = new T.Group(), gruppi = {}, ostacoli = [];
  const metti = (n, ...figli) => { gruppi[n] ||= (() => { const g = new T.Group(); mondo.add(g); return g; })(); gruppi[n].add(...figli); return gruppi[n]; };
  const blocca = (x, z, l, p) => ostacoli.push([x - l / 2, z - p / 2, x + l / 2, z + p / 2]);
  const su = (o, x, y, z, giro = 0) => { o.position.set(x, y, z); o.rotation.y = giro; return o; };

  const stanza = guscio(nome); metti('stanza', stanza);
  // rugs
  const tappeto = (l, p, c, x, z) => { const o = scatola(l, .014, p, mat(c, 1), x, .001, z, .006); o.castShadow = false; return o; };
  metti('arredi', tappeto(4.2, 3.4, '#b7c9bd', -1, 1.5), tappeto(3.1, 2.5, '#d8c9a8', -6.9, 4.1), tappeto(3.6, 2.6, '#9db5a8', 6.5, -4.1));

  // desks: yours, Carla's, Nadir's, the free one
  metti('scrivanie', su(scrivania(1.8), -1.2, 0, .9), su(sedia('#2f7455'), -1.2, 0, 1.68), su(scrivania(1.8), 3.3, 0, 1.2), su(sedia('#8c6d3a'), 3.3, 0, .46, Math.PI),
    su(scrivania(1.9), -5.7, 0, -2.9), su(sedia('#434c5c'), -5.7, 0, -3.64, Math.PI), su(scrivania(1.6, .75), 6.4, 0, 3.4), su(sedia('#35604f'), 6.4, 0, 4.15));
  blocca(-1.2, .9, 1.8, .8); blocca(3.3, .95, 1.8, 1.3); blocca(-5.7, -3.2, 1.9, 1.4); blocca(6.4, 3.4, 1.6, .75);

  // tools on the desks
  const mTuo = monitor(.66), mLibero = monitor(.6), mCarla = monitor(.56), mNadir = monitor(.56), mNadir2 = monitor(.5);
  const fisso = telefono();
  metti('strumenti', su(mTuo, -1.25, .745, .72), su(tastiera(), -1.25, .745, 1.05), su(mLibero, 6.4, .745, 3.22), su(tastiera(), 6.4, .745, 3.55),
    su(mCarla, 2.9, .745, 1.36, Math.PI + .3), su(mNadir, -6.05, .745, -2.72, Math.PI + .22), su(mNadir2, -5.35, .745, -2.72, Math.PI - .3),
    su(tastiera(), 3.2, .745, 1.0), su(tastiera(), -5.7, .745, -3.1), su(fisso, -.55, .745, .95, -.15), su(telefono(), 3.95, .745, 1.1, 2.8), su(telefono(), -6.45, .745, -3.05, 3.4));
  imposta(mTuo.userData.vetro, 'fermo'); imposta(mLibero.userData.vetro, 'fermo'); imposta(mCarla.userData.vetro, 'fogli'); imposta(mNadir.userData.vetro, 'codice'); imposta(mNadir2.userData.vetro, 'codice');
  // the computer itself, with its light
  const torre = scatola(.19, .42, .42, mat('#3a404a', .5), -.42, .02, .82, .02), spia = new T.Mesh(new T.CircleGeometry(.016, 16), new T.MeshBasicMaterial({color: '#7fe0a8', toneMapped: false})); spia.position.set(-.42, .37, 1.032);
  metti('strumenti', torre, spia);
  const cellulare = new T.Group(); cellulare.add(scatola(.085, .012, .17, mat('#22252c', .3), 0, 0, 0, .006)); const vCell = new T.Mesh(new T.PlaneGeometry(.075, .155), new T.MeshBasicMaterial({color: '#2b3a34', toneMapped: false})); vCell.rotation.x = -Math.PI / 2; vCell.position.y = .0126; cellulare.add(vCell);
  metti('strumenti', su(cellulare, -1.78, .745, 1.08, .25));
  // printer and network cabinet
  const rete = su(scatola(.75, 1.9, .7, mat('#30353f', .55), 0, 0, 0, .02), -8.4, .95, -5.4), led = [];
  for (let i = 0; i < 9; i++) { const l = new T.Mesh(new T.PlaneGeometry(.035, .02), new T.MeshBasicMaterial({color: '#7fe0a8', toneMapped: false})); l.position.set(-8.62 + (i % 3) * .16, .8 + Math.floor(i / 3) * .28, -5.045); led.push(l); }
  metti('strumenti', rete, ombra(.8, .7, -8.4, -5.4), ...led, su((() => { const g = new T.Group(); for (let i = 0; i < 5; i++) g.add(scatola(.62, .012, .01, mat('#4a515d', .5), 0, .6 + i * .28, .356, 0)); return g; })(), -8.4, 0, -5.4));
  blocca(-8.4, -5.4, .8, .8);
  const stampante = new T.Group(), sb = mat('#e6e8e6', .5); stampante.add(scatola(.72, .62, .6, mat('#c4cac8', .6), 0, 0, 0, .03), scatola(.7, .32, .56, sb, 0, .64, 0, .04), scatola(.5, .02, .34, mat(C.scuro, .5), 0, .97, 0, .01), scatola(.46, .012, .3, mat('#fff'), 0, .84, .3, 0), ombra(.75, .6, 0, 0));
  metti('strumenti', su(stampante, -3.55, 0, -5.4)); blocca(-3.55, -5.4, .8, .75);

  // reception
  const banco = new T.Group(); banco.add(scatola(.62, 1.02, 2.4, mat(C.verde, .7), 0, 0, 0, .03), scatola(.8, .05, 2.6, mat(C.chiaro, .5), -.03, 1.02, 0, .02), ombra(.9, 2.5, 0, 0));
  for (let i = 0; i < 7; i++) banco.add(scatola(.025, .86, .035, mat('#1f6b4c', .7), -.318, .07, -1.02 + i * .34, .008));
  const registro = scatola(.3, .03, .42, mat('#f4f1e8', .9), 0, 1.07, .3, .006);
  metti('reception', su(banco, -5.6, 0, 3.7), su(registro, -5.7, 1.085, 3.4), su(pianta(.55, 1), -5.6, 1.07, 4.65)); blocca(-5.6, 3.7, .85, 2.6);
  const divano = new T.Group(), td = mat('#d3a04a', .95); divano.add(scatola(1.7, .3, .75, td, 0, .1, 0, .08), scatola(1.7, .5, .2, td, 0, .3, .3, .08), scatola(.2, .42, .75, td, -.8, .1, 0, .07), scatola(.2, .42, .75, td, .8, .1, 0, .07), ombra(1.8, .85, 0, 0));
  metti('reception', su(divano, -7.4, 0, 5.4)); blocca(-7.4, 5.4, 1.8, .85);

  // owner's office: glass and desk
  const vetro = new T.MeshStandardMaterial({color: '#c4e6dc', transparent: true, opacity: .3, roughness: .08, metalness: 0, depthWrite: false, side: T.DoubleSide}), telaio = mat('#2f3a38', .5);
  const pannello = (l, x, z, giro) => { const g = new T.Group(), v = new T.Mesh(new T.PlaneGeometry(l, 2.2), vetro); v.position.y = 1.16; g.add(v, scatola(l, .06, .06, telaio, 0, 2.24, 0, .008), scatola(l, .07, .06, telaio, 0, 0, 0, .008), scatola(.045, 2.24, .06, telaio, -l / 2, 0, 0, .006), scatola(.045, 2.24, .06, telaio, l / 2, 0, 0, .006)); return su(g, x, 0, z, giro); };
  metti('vetrata', pannello(1.55, 7.88, -2.2, 0), pannello(1.55, 6.32, -2.2, 0), scatola(1.3, .06, .06, telaio, 4.86, 2.24, -2.2, .008));
  metti('direzione', pannello(1.45, 4.2, -5.25, Math.PI / 2), pannello(1.45, 4.2, -3.0 + .06, Math.PI / 2),
    su(scrivania(1.9, .85), 6.7, 0, -4.2), su(sedia('#2a2e36'), 6.7, 0, -5.0, Math.PI), su(monitor(.5), 7.25, .745, -4.1, Math.PI - .4), su(scaffale(1.6, 1.7, 4, raccoglitori(19, 1.6)), 6.9, 0, -5.78));
  blocca(7.1, -2.2, 3.2, .1); blocca(4.2, -5.25, .1, 1.5); blocca(4.2, -2.95, .1, 1.5); blocca(6.7, -4.45, 1.9, 1.35); blocca(6.9, -5.7, 1.7, .5);
  metti('direzione', su(pianta(1.25), 5.0, 0, -5.35)); blocca(5, -5.35, .55, .55);

  // coffee, whiteboard, shelves, plants
  const caffe = new T.Group(); caffe.add(scatola(1.7, .86, .55, mat(C.bianco, .6), 0, 0, 0, .02), scatola(1.76, .04, .6, mat(C.legno, .5), 0, .86, 0, .012), scatola(.3, .38, .34, mat('#b8432f', .35), -.45, .9, -.02, .04), scatola(.2, .05, .16, mat(C.scuro), -.45, .94, .18, .01), ombra(1.8, .6, 0, 0));
  for (let i = 0; i < 4; i++) caffe.add(tondo(.04, .032, .08, mat(['#f5f3ec', '#2b7f5e', '#f5f3ec', '#d5a03a'][i], .5), .1 + i * .13, .9, .04, 16));
  for (let i = 0; i < 3; i++) caffe.add(scatola(.5, .6, .012, mat('#e9ebe8', .6), -.55 + i * .55, .14, .276, .006));
  metti('arredi', su(caffe, 2.1, 0, -5.55)); blocca(2.1, -5.55, 1.8, .65);
  metti('documenti', su(scaffale(1.5, 1.9, 5, raccoglitori(18, 1.5)), -.2 + .55, 0, -5.72)); blocca(.35, -5.72, 1.6, .5);
  metti('arredi', su(scaffale(1.4, 1.75, 4, bobine), -8.72, 0, -2.4, Math.PI / 2)); blocca(-8.72, -2.4, .5, 1.5);
  for (const [x, z, h, t] of [[-8.45, 1.75, 1.2, 0], [8.4, 5.4, 1.3, 1], [.2, 5.45, .95, 0], [-4.6, -5.4, .9, 1], [8.45, -1.4, 1.05, 0], [-3.6, 5.45, 1.05, 1]]) { metti('arredi', su(pianta(h, t), x, 0, z)); blocca(x, z, .5 * h, .5 * h); }
  const tavolo = new T.Group(); tavolo.add(tondo(.62, .62, .045, mat(C.chiaro, .5), 0, .69, 0, 44), tondo(.05, .05, .69, mat(C.bianco), 0, 0, 0), tondo(.3, .33, .03, mat(C.bianco), 0, 0, 0, 32), ombra(1.2, 1.2, 0, 0)); for (const a of [.6, 2.7, 4.8]) tavolo.add(su(sedia(['#c98a63', '#35604f', '#d5a03a'][Math.round(a) % 3]), Math.cos(a) * .92, 0, Math.sin(a) * .92, Math.PI / 2 - a));
  metti('arredi', su(tavolo, 2.2, 0, 4.7)); blocca(2.2, 4.7, 2.2, 2.2);
  // papers on the desks
  for (const [x, z, a] of [[-1.85, .72, .2], [2.65, 1.0, -.3], [4.0, .9 + .35, .2], [-5.05, -3.05, .5], [6.95, 3.3, -.2]]) metti('documenti', su(scatola(.21, .02, .297, mat('#fff', .9), 0, 0, 0, 0), x, .745, z, a), su(scatola(.21, .008, .297, mat('#eef3ef', .9), 0, 0, 0, 0), x + .03, .765, z + .02, a + .25));
  metti('strumenti', su(tondo(.042, .034, .09, mat('#d5a03a', .5), 0, 0, 0, 18), -1.98, .79, 1.05), su(tondo(.042, .034, .09, mat('#f5f3ec', .5), 0, 0, 0, 18), 3.7, .79, .85));

  // still parts are merged; those that move or grow stay separate
  [torre, cellulare, fisso].forEach(o => o.traverse(x => { x.userData.libero = true; }));
  Object.entries(gruppi).forEach(([n, g]) => n !== 'stanza' && salda(g));

  // the network cable: from the computer to Nadir's cabinet, inside a duct
  const curva = new T.CatmullRomCurve3([V(-.42, .2, .58), V(-.42, .06, .4), V(-.42, .035, .1), V(-.44, .035, -1.6), V(-.7, .035, -1.95), V(-3.6, .035, -2.0 + .05), V(-4.2, .035, -2.05), V(-4.35, .035, -2.4), V(-4.35, .035, -4.55), V(-4.6, .035, -4.8), V(-7.9, .035, -4.8), V(-8.3, .1, -4.9), V(-8.35, .5, -5.05)], false, 'catmullrom', .12);
  const tubo = (c, n) => { const o = new T.Mesh(new T.TubeGeometry(c, n, .022, 8), mat('#3d7fc4', .5)); o.castShadow = true; return o; }, tratti = curva.points;
  const cavo = tubo(new T.CatmullRomCurve3(tratti.slice(2), false, 'catmullrom', .12), 200), infilato = tubo(new T.CatmullRomCurve3(tratti.slice(0, 3)), 20);
  const caduto = tubo(new T.CatmullRomCurve3([V(-.42, .035, .1), V(-.46, .03, .24), V(-.68, .03, .3), V(-.86, .03, .16)]), 24); caduto.visible = false;
  const spina = scatola(.06, .045, .09, mat('#dfe7ee', .4), 0, 0, 0, .01); spina.position.set(-.42, .2, .6);
  const perdite = new T.InstancedMesh(new T.BoxGeometry(.075, .075, .075), new T.MeshBasicMaterial({color: '#ef5a1f', toneMapped: false}), 46); perdite.visible = false; perdite.frustumCulled = false;
  metti('cavo', cavo, infilato, caduto, spina, perdite);
  const stCavo = {attaccato: true, perde: false, caduta: 0, t: 0}, M = new T.Matrix4(), Q = new T.Quaternion(), P = V(0, 0, 0), S1 = V(1, 1, 1), E = new T.Euler();

  const persone = {
    tu: persona({maglia: '#e8793f', sotto: '#34435c', capello: '#4a2f20', stile: 'caschetto', scarpe: '#f3f1ea'}),
    carla: persona({maglia: '#c9973a', sotto: '#4b4a55', capello: '#8d8a86', stile: 'chignon', pelle: '#edc3a3'}),
    nadir: persona({maglia: '#51617c', sotto: '#2f3440', capello: '#1c1a1c', stile: 'ciuffo', pelle: '#b98058'}),
    titolare: persona({maglia: '#dfe7ea', sotto: '#2c3a4d', capello: '#b9b4ab', stile: 'calvo', pelle: '#e6b896', extra: (c, m, p, X) => { c.add(p(new X.BoxGeometry(.055, .3, .02), m('#14573d'), 0, .87, .172)); } }),
    tecnico: persona({maglia: '#3e6d9a', sotto: '#5a5348', capello: '#2f5678', stile: 'cappellino', pelle: '#dba883'})
  };
  const innaffiatoio = new T.Group(); innaffiatoio.add(tondo(.075, .085, .14, mat('#5aa37c', .5), 0, -.07, 0, 20)); const becco = tondo(.012, .016, .2, mat('#5aa37c', .5), 0, 0, 0, 10); becco.position.set(0, .02, .13); becco.rotation.x = .95; innaffiatoio.add(becco); innaffiatoio.position.set(.27, .83, .33);
  persone.titolare.radice.add(innaffiatoio);
  const valigia = scatola(.34, .24, .14, mat('#c9683c', .6), .33, .3, .02, .03); persone.tecnico.radice.add(valigia);
  const colloca = (n, x, z, a, posa = 'piedi') => { const p = persone[n]; p.radice.position.set(x, 0, z); p.radice.rotation.y = a; p.posa(posa); };
  colloca('tu', -1.2, 1.62, Math.PI, 'scrive'); colloca('carla', 3.3, .52, 0, 'scrive'); colloca('nadir', -5.7, -3.58, 0, 'scrive'); colloca('titolare', 5.55, -4.95, -Math.PI * .72, 'annaffia'); colloca('tecnico', -10.6, 3.45, Math.PI / 2);
  const ombre = {};
  for (const [n, p] of Object.entries(persone)) { const g = new T.Group(); g.add(p.radice); ombre[n] = ombra(.55, .5, 0, 0, .4); p.radice.add(ombre[n]); if (tutti || n !== 'tecnico') metti('persone', g); }

  return {
    mondo, gruppi, persone, ostacoli, colloca, spia, cellulare: vCell, telefono: fisso, torre,
    scrivi: stanza.userData.scrivi, schermo: (chi, nome) => imposta((chi === 'libero' ? mLibero : mTuo).userData.vetro, nome),
    vetri: {tuo: mTuo.userData.vetro, libero: mLibero.userData.vetro},
    cavo: {
      perde(si) { stCavo.perde = si; perdite.visible = si; }, stacca() { stCavo.attaccato = false; infilato.visible = false; caduto.visible = true; }, attacca() { Object.assign(stCavo, {attaccato: true, caduta: 0}); infilato.visible = true; caduto.visible = false; spina.position.set(-.42, .2, .6); spina.rotation.set(0, 0, 0); }
    },
    aggiorna(dt, t) {
      for (const p of Object.values(persone)) p.aggiorna(dt, t);
      led.forEach((l, i) => { l.material.color.set(stCavo.perde && stCavo.attaccato ? (Math.sin(t * 9 + i) > 0 ? '#ef5a1f' : '#5a2a18') : Math.sin(t * (2 + i % 4) + i * 2) > -.3 ? '#7fe0a8' : '#2f5c47'); });
      if (!stCavo.attaccato && stCavo.caduta < 1) { stCavo.caduta = Math.min(1, stCavo.caduta + dt * 2.6); const k = stCavo.caduta; spina.position.set(-.42 - k * .47, .2 + Math.sin(k * Math.PI) * .25 - k * .175, .6 - k * .47); spina.rotation.set(0, k * 5.2, 0); }
      if (perdite.visible) {
        stCavo.t += dt * .085; let vive = 0;
        for (let i = 0; i < perdite.count; i++) {
          const giro = stCavo.t + i / perdite.count, u = stCavo.attaccato ? giro % 1 : Math.min(1, giro % 1 + stCavo.caduta * .0), sparito = !stCavo.attaccato;
          curva.getPointAt(u, P); P.y += .06 + Math.abs(Math.sin(t * 6 + i * 1.7)) * .05; Q.setFromEuler(E.set(t * 2 + i, t * 1.4 + i, 0));
          const s = sparito ? Math.max(0, 1 - stCavo.caduta) : .7 + ((i * 7) % 5) * .13; if (s > 0) vive++; M.compose(P, Q, S1.setScalar(s)); perdite.setMatrixAt(i, M);
        }
        perdite.instanceMatrix.needsUpdate = true; if (!vive) perdite.visible = false;
      }
    }
  };
}

export function creaRenderer(canvas, {alfa = false, nitido = 2} = {}) {
  const r = new T.WebGLRenderer({canvas, antialias: true, alpha: alfa, powerPreference: 'high-performance'});
  r.setPixelRatio(Math.min(devicePixelRatio || 1, nitido)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
  r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.02; r.outputColorSpace = T.SRGBColorSpace; return r;
}
export const morbido = (a, b, vel, dt) => a + (b - a) * (1 - Math.exp(-vel * dt));
