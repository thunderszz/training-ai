import {regola, SBAGLI} from './storia.js';

// Everything there is to read: dialogues, computer, mobile, mistakes. Every choice is a real button, so
// it can also be played from the keyboard (numbers pick the answer) and the test robot uses the same buttons.

export const NOMI = {tu: 'You', carla: 'Carla, accounts', nadir: 'Nadir, IT', titolare: 'The owner', tecnico: 'A stranger', '?': 'A voice'};
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const ricco = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
const $ = (s, d = document) => d.querySelector(s);

export function creaInterfaccia(radice, suona) {
  let chiudiOra = null, tasti = [];
  const strato = $('.strato', radice);
  /* Shows a panel and waits for a tap on a button with data-v. */
  function chiedi(classe, html, {fuoco = true} = {}) {
    return new Promise(ok => {
      strato.innerHTML = `<div class="${classe}" role="dialog" aria-modal="false" tabindex="-1">${html}</div>`; strato.dataset.aperto = classe.split(' ')[0];
      const p = strato.firstElementChild; tasti = [...p.querySelectorAll('[data-v]')];
      const fine = v => { chiudiOra = null; tasti = []; p.removeEventListener('click', tocca); ok(v); };
      const tocca = e => { const b = e.target.closest('[data-v]'); if (b && !b.disabled) { suona('tocco'); fine(b.dataset.v); } };
      p.addEventListener('click', tocca); chiudiOra = p.querySelector('[data-v=""]') ? () => fine('') : null;
      if (fuoco) p.focus({preventScroll: true});
    });
  }
  const via = () => { strato.innerHTML = ''; delete strato.dataset.aperto; };
  addEventListener('keydown', e => {
    if (!tasti.length || e.target.matches('input')) return;
    if (e.key === 'Escape' && chiudiOra) { e.preventDefault(); chiudiOra(); }
    else if (/^[1-9]$/.test(e.key) && tasti[e.key - 1]) { e.preventDefault(); tasti[e.key - 1].click(); }
    else if ((e.key === 'Enter' || e.key === ' ') && tasti.length === 1 && !e.target.closest('button')) { e.preventDefault(); tasti[0].click(); }
  });
  const pulsante = ([v, t, forte], i) => `<button class="opz${forte ? ' forte' : ''}" data-v="${v}" data-testid="scelta-${v || 'niente'}"><kbd>${i + 1}</kbd><span>${esc(t)}</span></button>`;
  const finestra = (schede, corpo) => `<header><nav>${schede.map(([v, t, ora]) => `<button data-v="${v}" data-testid="scheda-${v}" ${ora ? 'aria-current="true" disabled' : ''}>${t}</button>`).join('')}</nav><button class="chiudi" data-v="" data-testid="alzati">Stand up</button></header>${corpo}`;

  return {
    via, aperto: () => !!strato.dataset.aperto,
    parla: (chi, testo) => chiedi('dialogo', `<b>${esc(NOMI[chi] || chi)}</b><p>${ricco(testo)}</p><button class="avanti" data-v="ok" data-testid="avanti">Next</button>`),
    scegli: (chi, testo, opzioni) => chiedi('dialogo', `<b>${esc(testo)}</b><div class="opzioni">${opzioni.map(pulsante).join('')}</div>`),
    posta: (m, azioni, visto) => chiedi('computer', finestra([['mail', 'Email', 1], ['gestionale', 'System']], `<article><h2>${esc(m.oggetto)}</h2>
      <p class="da"><b>${esc(m.da)}</b><span>${esc(m.indirizzo)}</span><time>${m.ora}</time></p>${m.testo.map(t => `<p>${ricco(t)}</p>`).join('')}${m.sotto ? `<blockquote>${esc(m.sotto)}</blockquote>` : ''}</article><footer>${azioni.map(pulsante).join('')}</footer>`)),
    gestionale: k => chiedi('computer', finestra([['mail', 'Email'], ['gestionale', 'System', 1]], `<article><p class="da"><span>Supplier record</span></p><h2>${esc(k.nome)}</h2><dl>${k.righe.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></article><footer>${k.azioni.map(pulsante).join('')}</footer>`)),
    accesso: () => chiedi('computer', `<header><nav><button disabled aria-current="true">My account</button></nav><button class="chiudi" data-v="" data-testid="alzati">Stand up</button></header><article><h2>Change the password</h2><p>You are at a free desk, signed in as yourself.</p><div class="finta"><span>New password</span><i>••••••••••••••</i></div></article><footer>${pulsante(['cambia', 'Change the password', 1], 0)}</footer>`),
    chat: c => chiedi('cellulare', `<header><i>O</i><div><b>${esc(c.chi)}</b><small>${esc(c.numero)}</small></div></header><div class="bolle">${c.messaggi.map(m => `<p>${esc(m)}</p>`).join('')}</div><footer>${c.azioni.map(pulsante).join('')}</footer>`),
    sbaglio(v) { const [id, titolo, testo] = SBAGLI[v], r = regola(id);
      return chiedi('errore', `<h2>${esc(titolo)}</h2><p>${esc(testo)}</p><div class="regola"><small>The procedure says</small><blockquote>“${esc(r.citazione.replace(/:$/, ''))}”</blockquote></div><button class="avanti" data-v="ok" data-testid="riprova">Go back and try again</button>`); },
    episodio: (e, ultimo) => chiedi('esito', `<h2>${esc(e.titolo)}</h2><p>${esc(e.fine)}</p><button class="avanti" data-v="ok" data-testid="prossimo">${ultimo ? 'See how it went' : 'Carry on'}</button>`),
    procedura: testi => chiedi('foglio', `<header><h2>The procedure</h2><button class="chiudi" data-v="" data-testid="chiudi-procedura">Close</button></header><article>${testi}</article>`),
    fine(righe, minuti) {
      const puliti = righe.filter(r => !r.errori.length).length;
      return chiedi('fine', `<h1>${puliti === righe.length ? 'One of those days, and it ended well' : 'The day is over'}</h1>
        <p>${puliti} ${puliti === 1 ? 'time' : 'times'} out of ${righe.length} you got it right first time.${minuti ? ` Nadir heard about the click after ${minuti}.` : ''}</p>
        <ol>${righe.map(r => `<li class="${r.errori.length ? 'no' : 'ok'}"><b>${esc(r.titolo)}</b>${r.errori.length ? r.errori.map(e => `<span>${esc(SBAGLI[e][1])}. <q>${esc(regola(SBAGLI[e][0]).nome)}</q></span>`).join('') : '<span>First time</span>'}</li>`).join('')}</ol>
        <button class="avanti" data-v="ok" data-testid="rigioca">Play again from the start</button>`);
    }
  };
}

/* The Markdown of the procedure, just as much as needed. */
export const markdown = t => t.split(/\n\s*\n|\n(?=#|- |\d+\. )/).map(b => b.replace(/\n\s*/g, ' ').trim()).filter(Boolean)
  .map(b => { const h = /^(#+)\s/.exec(b), x = ricco(b.replace(/^#+\s/, '')); return h ? `<h3>${x}</h3>` : `<p>${x}</p>`; }).join('');
