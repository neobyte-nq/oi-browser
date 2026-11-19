// v0.10 · Stratul: raspunde browserului doar prin #... (fara acces la sistem).
'use strict';
const tip = new URLSearchParams(location.search).get('tip');
const root = document.getElementById('root');
let k = 0;
const spune = (h) => { location.hash = h + '&k=' + (++k); };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
let dateInit = null;
try { dateInit = JSON.parse(decodeURIComponent(location.hash.slice(1)) || 'null'); } catch { dateInit = decodeURIComponent(location.hash.slice(1)); }

async function texte() {
  try { return (await fetch('/api/prefs', { headers: { 'X-Neobyte-App': '1' } }).then((r) => r.json())).t || {}; } catch { return {}; }
}

if (tip === 'meniu') {
  const box = el('div', 'box m');
  for (const it of dateInit || []) {
    if (it.sep) { box.append(el('hr')); continue; }
    const b = el('button', '', it.text);
    b.disabled = !!it.off;
    b.addEventListener('click', () => spune('a=' + encodeURIComponent(it.act)));
    box.append(b);
  }
  root.append(box);
}

if (tip === 'sugestii') {
  const box = el('div', 'box s');
  root.append(box);
  let lista = [];
  window.date = (l, sel) => {
    lista = l || [];
    box.replaceChildren();
    lista.forEach((s, i) => {
      const b = el('button', i === sel ? 'sel' : '');
      let host = s.url;
      try { host = new URL(s.url).host.replace(/^www\./, '') + new URL(s.url).pathname.replace(/\/$/, ''); } catch { /* */ }
      b.append(el('i', '', s.tip === 'dala' ? '★' : '↻'), el('b', '', s.titlu || host), el('span', '', host));
      b.addEventListener('mousedown', (e) => { e.preventDefault(); spune('s=' + i); });
      box.append(b);
    });
  };
  window.alege = (i) => { [...box.children].forEach((b, j) => b.classList.toggle('sel', j === i)); };
  window.date(dateInit, -1);
}

if (tip === 'cauta') {
  (async () => {
    const T = await texte();
    const box = el('div', 'box c');
    const inp = el('input');
    inp.placeholder = T.find_placeholder || '';
    inp.value = typeof dateInit === 'string' ? dateInit : '';
    const nr = el('em', '', '');
    const sus = el('button', '', '↑'), jos = el('button', '', '↓'), x = el('button', '', '✕');
    box.append(inp, nr, sus, jos, x);
    root.append(box);
    const cauta = (inainte, urm) => spune('f=' + encodeURIComponent(inp.value) + '&d=' + (inainte ? 1 : 0) + '&n=' + (urm ? 1 : 0));
    inp.addEventListener('input', () => cauta(true, false));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); cauta(!e.shiftKey, true); }
      if (e.key === 'Escape') spune('inchide');
    });
    sus.onclick = () => cauta(false, true);
    jos.onclick = () => cauta(true, true);
    x.onclick = () => spune('inchide');
    window.rezultat = (i, n) => { nr.textContent = n < 0 ? '' : n === 0 ? (T.find_none || '0') : String(T.find_count || '{i}/{n}').replace('{i}', i).replace('{n}', n); };
    window.focusCauta = () => { inp.focus(); inp.select(); };
    inp.focus(); inp.select();
    if (inp.value) cauta(true, false);
  })();
}

if (tip === 'permisiune') {
  (async () => {
    const T = await texte();
    const box = el('div', 'box p');
    box.append(el('div', '', '⚖ ' + ((dateInit && dateInit.text) || '')));
    const btns = el('div', 'btns');
    const nu = el('button', '', T.perm_deny || '✕'), da = el('button', '', T.perm_allow || '✓');
    nu.onclick = () => spune('p=deny');
    da.onclick = () => spune('p=allow');
    btns.append(nu, da);
    box.append(btns);
    root.append(box);
    spune('h=' + Math.ceil(document.body.scrollHeight + 6));
  })();
}
