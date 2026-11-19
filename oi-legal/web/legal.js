// v0.9 · Fila O.I. Legal: ce a vazut martorul pe ultima pagina web + starea bazei de texte.
'use strict';
const api = (c) => fetch(c, { headers: { 'X-Neobyte-App': '1' } }).then((r) => r.json());
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };

function punct(p, T) {
  const d = el('div', 'p ' + p.nivel);
  d.append(el('b', '', p.titlu), el('div', '', p.text), el('div', '', (T.bubble_reco || '') + ' : ' + p.recomandare), el('small', '', p.articol));
  return d;
}

(async () => {
  const pr = await api('/api/prefs');
  const T = pr.t;
  document.documentElement.lang = pr.lang;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = T[e.dataset.t] || '';
  const r = await api('/api/legal?ultima=1');
  const box = document.getElementById('pagina');
  if (!r.url) box.append(el('p', 'mic', T.legal_nopage));
  else {
    box.append(el('div', 'url', r.url));
    if (!r.puncte.length) box.append(el('p', 'verde', '✓ ' + T.legal_nothing));
    for (const p of r.puncte) box.append(punct(p, T));
    if (r.firme && r.firme.length) box.append(el('p', 'firme', r.firme.map((f) => f.firma + ' ×' + f.n).join(' · ')));
  }
  const db = await api('/api/legal-db');
  const z = document.getElementById('db');
  z.textContent = db.ok ? (db.jurisdictions || []).map((j) => j.code).join(' / ') + ' · ' + String(T.legal_db_docs || '{n}').replace('{n}', db.documents) : '—';
})();
