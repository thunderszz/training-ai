// The sounds are generated on the fly: no files, and they only start after the first tap.
let ctx, volume, acceso = true;
export const attiva = () => { try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (!volume) { volume = ctx.createGain(); volume.gain.value = acceso ? .5 : 0; volume.connect(ctx.destination); } ctx.resume(); } catch { /* it plays just as well without audio */ } };
export const muto = si => { acceso = !si; if (volume) volume.gain.setTargetAtTime(si ? 0 : .5, ctx.currentTime, .02); };

function nota(f, da, dura, {tipo = 'sine', forza = .2, a = f} = {}) {
  const t = ctx.currentTime + da, o = ctx.createOscillator(), g = ctx.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(a, t + dura);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(forza, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + dura); o.connect(g).connect(volume); o.start(t); o.stop(t + dura + .02);
}
const SUONI = {
  tocco: () => nota(520, 0, .06, {forza: .08, tipo: 'triangle'}),
  passo: () => nota(130 + Math.random() * 30, 0, .055, {forza: .07, tipo: 'triangle', a: 70}),
  mail: () => { nota(740, 0, .25, {forza: .13}); nota(988, .1, .4, {forza: .12}); },
  vibra: () => { for (const d of [0, .3]) nota(92, d, .22, {tipo: 'sawtooth', forza: .09}); },
  campanello: () => { nota(784, 0, .7, {forza: .16}); nota(622, .34, .9, {forza: .15}); },
  squillo: () => { for (const d of [0, .55]) nota(440, d, .38, {forza: .09}); },
  sbagliato: () => { nota(247, 0, .3, {forza: .15, tipo: 'triangle'}); nota(185, .16, .55, {forza: .16, tipo: 'triangle'}); },
  giusto: () => { [523, 659, 784].forEach((f, i) => nota(f, i * .085, .4, {forza: .12})); },
  stacca: () => { nota(900, 0, .035, {tipo: 'square', forza: .12, a: 200}); nota(150, .03, .16, {forza: .22, a: 60}); },
  battito: () => { nota(66, 0, .16, {forza: .26, a: 45}); nota(60, .2, .18, {forza: .18, a: 42}); }
};
export const suona = n => { if (ctx && acceso) SUONI[n]?.(); };
