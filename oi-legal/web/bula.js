// v0.9 · Bula martorului: ceva grav (rosu) sau lista de la click pe ⚖. Inaltimea si inchiderea
// le spune browserului prin #h=NNN / #inchide / #detalii (fara acces la sistem).
'use strict';
const api = (c) => fetch(c, { headers: { 'X-Neobyte-App': '1' } }).then((r) => r.json());
const mod = new URLSearchParams(location.search).get('mod') === 'lista' ? 'lista' : 'grav';
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
(async () => {
  const [pr, r] = await Promise.all([api('/api/prefs'), api('/api/legal?tab=' + encodeURIComponent(new URLSearchParams(location.search).get('tab') || ''))]);
  const T = pr.t;
  document.documentElement.lang = pr.lang;
  const b = document.getElementById('b');
  if (mod === 'lista') b.classList.add('lista');
  const puncte = mod === 'grav' ? r.puncte.filter((p) => p.nivel === 'grav') : r.puncte;
  document.getElementById('h').textContent = '⚖ ' + (mod === 'grav' ? (puncte[0] ? puncte[0].titlu : '') : T.list_title);
  const lst = document.getElementById('lst');
  if (!puncte.length) lst.append(el('div', 'verde', '✓ ' + T.legal_nothing));
  for (const p of puncte.slice(0, 5)) {
    const d = el('div', 'p');
    if (mod === 'lista' || p !== puncte[0]) d.append(el('b', '', (p.nivel === 'grav' ? '● ' : '○ ') + p.titlu));
    d.append(el('div', '', p.text), el('div', 'r', T.bubble_reco + ' : ' + p.recomandare), el('small', '', '— ' + p.articol));
    lst.append(d);
  }
  document.getElementById('more').textContent = T.bubble_more;
  document.getElementById('close').textContent = T.bubble_close;
  document.getElementById('more').onclick = () => { location.hash = 'detalii'; };
  document.getElementById('close').onclick = () => { location.hash = 'inchide'; };
  location.hash = 'h=' + Math.ceil(document.body.scrollHeight + 4);
})();
