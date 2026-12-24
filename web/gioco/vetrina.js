import * as T from 'three';
import {creaMondo, creaRenderer, morbido, preparaLuci} from './mondo.js';

/* The office as a living picture inside the app: on the home page you watch it, during onboarding it is built as you answer.
   `parti` says which groups are visible; without it, all of them. */
export function montaVetrina(canvas, {parti = null, nome = 'Company Z Systems', guaio = false, giro = .56, stretto = 1} = {}) {
  const renderer = creaRenderer(canvas, {alfa: true}), scena = new T.Scene(), camera = new T.PerspectiveCamera(24, 1, 1, 140);
  preparaLuci(scena, renderer, {risoluzione: 1536});
  const mondo = creaMondo({nome, tutti: false}); scena.add(mondo.mondo);
  const suolo = new T.Mesh(new T.CircleGeometry(40, 40), new T.ShadowMaterial({color: '#0b2d1f', opacity: .2})); suolo.rotation.x = -Math.PI / 2; suolo.position.y = -.56; suolo.receiveShadow = true; scena.add(suolo);
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches, scala = {}, st = {parti, nome, guaio};
  const vede = g => !st.parti || g === 'stanza' || st.parti.includes(g);
  for (const [n, g] of Object.entries(mondo.gruppi)) scala[n] = vede(n) ? 1 : 0;
  mondo.persone.tecnico.radice.visible = false; mondo.cavo.perde(guaio);
  let vivo = true, visto = true, prima = performance.now(), largo = 0, alto = 0, sporco = true, id = 0;
  const misura = () => { const r = canvas.parentElement.getBoundingClientRect(); if (!r.width || !r.height) return; largo = r.width; alto = r.height; renderer.setSize(largo, alto, false); camera.aspect = largo / alto; camera.updateProjectionMatrix(); sporco = true; };
  const o1 = new ResizeObserver(misura), o2 = new IntersectionObserver(([e]) => { visto = e.isIntersecting; prima = performance.now(); }); o1.observe(canvas.parentElement); o2.observe(canvas); misura();
  document.fonts?.ready.then(() => vivo && mondo.scrivi(st.nome || ' '));
  const tic = ora => {
    if (!vivo) return; id = requestAnimationFrame(tic); if (!visto || document.hidden) return; const dt = Math.max(0, Math.min(.05, (ora - prima) / 1000)); prima = ora; // the first frame may have a time earlier than the mounting
    let muove = sporco; sporco = false;
    for (const [n, g] of Object.entries(mondo.gruppi)) {
      const m = vede(n) ? 1 : 0; if (Math.abs(scala[n] - m) > .001) { scala[n] = calmo ? m : morbido(scala[n], m, 5.5, dt); muove = true; } else scala[n] = m;
      g.visible = scala[n] > .01; if (n !== 'stanza') { const s = scala[n]; g.scale.set(1, Math.max(.001, s + Math.sin(s * Math.PI) * .16), 1); g.position.y = (1 - s) * 1.1; }
    }
    if (calmo && !muove) return;
    mondo.aggiorna(calmo ? 0 : dt, calmo ? 0 : ora / 1000);
    const a = giro + (calmo ? 0 : Math.sin(ora / 7000) * .14), d = Math.max(36, 57 / camera.aspect) * 1.12 * stretto; camera.position.set(Math.sin(a) * d * .8, d * .57, Math.cos(a) * d * .8); camera.lookAt(0, .2, .4); renderer.render(scena, camera);
  };
  id = requestAnimationFrame(tic);
  return {
    cambia(x) { if (x.nome !== undefined && x.nome !== st.nome) mondo.scrivi(x.nome || ' '); if (x.guaio !== undefined && x.guaio !== st.guaio) mondo.cavo.perde(x.guaio); Object.assign(st, x); sporco = true; },
    via() { vivo = false; cancelAnimationFrame(id); o1.disconnect(); o2.disconnect(); scena.traverse(o => { o.geometry?.dispose(); }); renderer.dispose(); renderer.forceContextLoss(); }
  };
}
