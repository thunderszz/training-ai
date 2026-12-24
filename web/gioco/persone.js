import * as T from 'three';

// The people: figures made of simple shapes, animated by hand. At rotation zero they face +z.

const mat = (c, r = .78) => new T.MeshStandardMaterial({color: c, roughness: r});
const OCCHI = mat('#1d1f24', .35);
const pezzo = (geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

const TORSO = new T.LatheGeometry([[0, 0], [.17, 0], [.195, .04], [.205, .16], [.215, .34], [.2, .45], [.13, .53], [.06, .555], [0, .555]].map(p => new T.Vector2(...p)), 28);
const TESTA = new T.SphereGeometry(.165, 32, 24), OCCHIO = new T.SphereGeometry(.0165, 12, 10), NASO = new T.SphereGeometry(.021, 12, 10), ORECCHIO = new T.SphereGeometry(.034, 12, 10);
const BRACCIO = new T.CapsuleGeometry(.052, .2, 6, 14), MANO = new T.SphereGeometry(.05, 14, 12), GAMBA = new T.CapsuleGeometry(.072, .23, 6, 14), SCARPA = new T.SphereGeometry(.085, 16, 12);

function capelli(stile, m) {
  const g = new T.Group(), calotta = (r, taglio) => new T.SphereGeometry(r, 32, 20, 0, Math.PI * 2, 0, taglio);
  if (stile === 'calvo') { const c = pezzo(new T.TorusGeometry(.145, .034, 10, 28, Math.PI * 1.15), m, 0, .015, -.01); c.rotation.set(Math.PI / 2, 0, -Math.PI * 1.075); g.add(c); return g; }
  if (stile === 'cappellino') {
    g.add(pezzo(calotta(.18, Math.PI * .47), m, 0, .035, 0));
    const v = pezzo(new T.CylinderGeometry(.13, .13, .018, 28, 1, false, -Math.PI / 2, Math.PI), m, 0, .062, .12); v.scale.z = 1.1; g.add(v); return g;
  }
  const c = pezzo(calotta(.179, Math.PI * .52), m, 0, .028, -.022); c.rotation.x = -.34; g.add(c);
  if (stile === 'chignon') g.add(pezzo(new T.SphereGeometry(.075, 18, 14), m, 0, .175, -.12));
  if (stile === 'caschetto') { const b = pezzo(new T.SphereGeometry(.186, 28, 18, Math.PI * .98, Math.PI * 1.04, Math.PI * .3, Math.PI * .44), m, 0, -.005, -.008); b.material = m.clone(); b.material.side = T.DoubleSide; g.add(b); }
  if (stile === 'ciuffo') { const f = pezzo(new T.SphereGeometry(.09, 18, 14), m, .03, .15, .075); f.scale.set(1.35, .62, .9); g.add(f); }
  return g;
}

export function persona({pelle = '#e2b08c', capello = '#3b2a20', stile = 'corto', maglia = '#2f8f68', sotto = '#39404d', scarpe = '#23262d', extra} = {}) {
  const radice = new T.Group(), corpo = new T.Group(), mp = mat(pelle, .62), mm = mat(maglia, .88), ms = mat(sotto, .85), mc = mat(capello, .7);
  radice.add(corpo);
  const torso = pezzo(TORSO, mm, 0, .56, 0); torso.scale.set(1, 1, .82); corpo.add(torso);
  corpo.add(pezzo(new T.CylinderGeometry(.055, .06, .08, 16), mp, 0, 1.13, 0));
  const testa = new T.Group(); testa.position.set(0, 1.29, 0); corpo.add(testa);
  const cranio = pezzo(TESTA, mp); cranio.scale.set(1, 1.07, .97); testa.add(cranio, capelli(stile, mc));
  for (const s of [-1, 1]) { testa.add(pezzo(OCCHIO, OCCHI, s * .058, .012, .15), pezzo(ORECCHIO, mp, s * .163, -.005, 0)); }
  testa.add(pezzo(NASO, mp, 0, -.026, .163));
  const arto = (x, y, geo, m, lungo, fine, mf) => {
    const p = new T.Group(); p.position.set(x, y, 0);
    p.add(pezzo(geo, m, 0, -lungo / 2, 0));
    const giunto = new T.Group(); giunto.position.y = -lungo; p.add(giunto);
    const basso = pezzo(geo, m, 0, -lungo / 2, 0); giunto.add(basso);
    const f = pezzo(fine, mf, 0, -lungo - .02, 0); giunto.add(f); corpo.add(p);
    return {p, giunto, f};
  };
  const braccia = [-1, 1].map(s => arto(s * .235, 1.0, BRACCIO, mm, .215, MANO, mp));
  const gambe = [-1, 1].map(s => arto(s * .095, .6, GAMBA, ms, .27, SCARPA, mat(scarpe, .5)));
  gambe.forEach(g => { g.f.scale.set(.9, .62, 1.45); g.f.position.set(0, -.275, .04); });
  if (extra) extra(corpo, mat, pezzo, T);

  const st = {posa: 'piedi', cammina: 0, parla: 0, fase: Math.random() * 6, siede: 0, telefono: 0, annaffia: 0};
  const verso = (a, b, k) => a + (b - a) * k;
  return {
    radice, testa, stato: st,
    posa(p) { st.posa = p; },
    aggiorna(dt, t) {
      const k = 1 - Math.exp(-dt * 11), siede = st.posa === 'siede' || st.posa === 'scrive';
      st.siede = verso(st.siede, siede ? 1 : 0, k); st.telefono = verso(st.telefono, st.posa === 'telefono' ? 1 : 0, k); st.annaffia = verso(st.annaffia, st.posa === 'annaffia' ? 1 : 0, k);
      const w = st.cammina, f = st.passo || 0, i = t + st.fase, resp = Math.sin(i * 1.7);
      corpo.position.y = -.17 * st.siede + Math.abs(Math.sin(f)) * .035 * w + resp * .004;
      corpo.rotation.x = .07 * w; torso.scale.y = 1 + resp * .008;
      corpo.rotation.z = Math.sin(f) * .025 * w;
      gambe.forEach((g, n) => {
        const s = n ? 1 : -1, o = Math.sin(f) * s;
        g.p.rotation.x = -o * .62 * w - 1.5 * st.siede; g.giunto.rotation.x = Math.max(0, Math.cos(f) * s) * .85 * w + 1.5 * st.siede;
      });
      braccia.forEach((b, n) => {
        const s = n ? 1 : -1, o = Math.sin(f) * s, scrive = st.posa === 'scrive' ? 1 : 0;
        let x = o * .55 * w - .06, z = s * .11, g = -.22 - .3 * w;
        x = verso(x, -.75, st.siede); g = verso(g, -.85 + scrive * Math.sin(i * 13 + n * 2) * .07, st.siede);
        if (n && st.parla) { x -= .55 * st.parla + Math.sin(i * 5) * .13 * st.parla; g -= .7 * st.parla; }
        if (n) { x = verso(x, -1.15, st.telefono); g = verso(g, -2.05, st.telefono); z = verso(z, .5, st.telefono); x = verso(x, -1.05, st.annaffia); g = verso(g, -.3 + Math.sin(i * 1.3) * .08, st.annaffia); }
        b.p.rotation.set(x, 0, z); b.giunto.rotation.x = g;
      });
      testa.rotation.x = resp * .015 + Math.sin(i * 6) * .045 * st.parla + (st.posa === 'scrive' ? .1 : 0) + st.annaffia * .2;
      testa.rotation.y = verso(testa.rotation.y, st.guarda ?? Math.sin(i * .43) * .16 * (1 - w), k * .6);
      testa.rotation.z = -.12 * st.telefono;
    }
  };
}
