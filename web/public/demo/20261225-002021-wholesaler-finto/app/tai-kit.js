/* tai-kit.js — the fixed kit that every generated app includes.
   The model does not write it: we wrote it once, and it does not change.
   It does three things:
   1. A state readable from outside (TAI.stato): the automated tests look here, not at the HTML.
   2. A clock that can be fixed from the address (?ora=10:40): this is how rules about times are tested.
   3. A few shared interface pieces: the "why" panel and the missions.            */
(function () {
  const params = new URLSearchParams(location.search);
  const stato = {};
  const eventi = [];

  function get(percorso) {
    return String(percorso).split('.').reduce((o, k) => (o == null ? undefined : o[k]), stato);
  }
  function set(percorso, valore) {
    const parti = String(percorso).split('.');
    let o = stato;
    parti.slice(0, -1).forEach(k => { if (o[k] == null || typeof o[k] !== 'object') o[k] = {}; o = o[k]; });
    o[parti[parti.length - 1]] = valore;
    document.dispatchEvent(new CustomEvent('tai:stato', {detail: {percorso, valore}}));
    return valore;
  }
  function evento(nome, dati) {
    eventi.push({nome, dati: dati || null, t: Date.now()});
    document.dispatchEvent(new CustomEvent('tai:evento', {detail: {nome, dati}}));
  }
  function ora() {
    const o = params.get('ora');
    const d = new Date();
    if (o && /^\d{1,2}:\d{2}$/.test(o)) { const [h, m] = o.split(':').map(Number); d.setHours(h, m, 0, 0); }
    return d;
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  }

  /* The "why" panel: when the learner makes a mistake, it explains the real consequence, not just "wrong". */
  function spiega(titolo, testo, tono) {
    let el = document.querySelector('[data-testid="tai-spiega"]');
    if (!el) {
      el = document.createElement('aside');
      el.setAttribute('data-testid', 'tai-spiega');
      el.className = 'tai-spiega';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.dataset.tono = tono || 'errore';
    el.innerHTML = `<b>${esc(titolo)}</b><p>${esc(testo)}</p><button type="button" class="tai-btn tai-ghost" data-testid="tai-spiega-chiudi">Got it</button>`;
    el.hidden = false;
    el.querySelector('button').onclick = () => { el.hidden = true; };
    evento('spiegazione', {titolo, tono: tono || 'errore'});
  }

  /* Missions: a list, a current one, each done or not. State in TAI.stato.missioni. */
  function missioni(elenco) {
    set('missioni', Object.fromEntries(elenco.map(m => [m.id, {fatta: false}])));
    set('missione_corrente', elenco.length ? elenco[0].id : null);
    return elenco;
  }
  function completa(id) {
    if (get('missioni.' + id) && !get('missioni.' + id + '.fatta')) {
      set('missioni.' + id + '.fatta', true);
      evento('missione_completata', {id});
    }
  }

  window.TAI = {stato, eventi, get, set, evento, ora, esc, spiega, missioni, completa, param: k => params.get(k)};
})();
