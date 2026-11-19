// v0.10 · Pagina Descarcari (Ctrl+J).
// Prima varianta: modelul local al atelierului (ministral-3:8b). Rescrisa in mare parte de Claude:
// punea numele fisierelor direct in innerHTML (un nume de fisier putea strica pagina), butoanele nu stiau
// ce descarcare comanda, iar lista se redesena la fiecare secunda chiar fara schimbari.
'use strict';

const $ = (id) => document.getElementById(id);
let T = {};
let ultima = '';

async function api(cale, date) {
  const headers = { 'X-Neobyte-App': '1' };
  if (date !== undefined) {
    headers['Content-Type'] = 'application/json';
    return fetch(`/api/${cale}`, { method: 'POST', headers, body: JSON.stringify(date) }).then((r) => r.json());
  }
  return fetch(`/api/${cale}`, { headers }).then((r) => r.json());
}

// marimi citibile (scrisa de Ollama, pastrata; virgula zecimala ca in franceza)
function marime(octeti) {
  if (!octeti || octeti < 1024) return `${octeti || 0} o`;
  const k = octeti / 1024;
  if (k < 1024) return `${k.toFixed(1).replace('.', ',')} Ko`;
  const m = k / 1024;
  if (m < 1024) return `${m.toFixed(1).replace('.', ',')} Mo`;
  return `${(m / 1024).toFixed(1).replace('.', ',')} Go`;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function buton(text, id, act) {
  const b = el('button', 'act', text);
  b.addEventListener('click', async () => { await api('descarcare', { id, act }); deseneaza(true); });
  return b;
}

async function deseneaza(fortat) {
  let lista;
  try { ({ lista } = await api('descarcari')); } catch { return; }
  const semn = JSON.stringify(lista);
  if (!fortat && semn === ultima) return;   // nimic nou: nu redesenam
  ultima = semn;
  const box = $('list');
  box.replaceChildren();
  $('empty').hidden = lista.length > 0;
  $('empty').textContent = T.dl_empty || '';
  for (const d of lista) {
    const div = el('div', 'd');
    div.append(el('b', 'n', d.nume), el('div', 'u', d.url));
    if (d.stare === 'progressing') {
      const p = el('progress');
      if (d.total > 0) { p.max = d.total; p.value = d.primit; }
      div.append(p);
    }
    const stare = d.stare === 'progressing'
      ? String(T.dl_progress || '{p} / {t}').replace('{p}', marime(d.primit)).replace('{t}', d.total > 0 ? marime(d.total) : '?')
      : d.stare === 'completed' ? (T.dl_done || '✓') + ' · ' + marime(d.total || d.primit)
        : d.stare === 'cancelled' ? T.dl_cancelled : T.dl_failed;
    div.append(el('span', 's', stare));
    const acts = el('div', 'btns');
    if (d.stare === 'progressing') acts.append(buton(T.dl_cancel, d.id, 'cancel'));
    if (d.stare === 'completed') acts.append(buton(T.dl_open, d.id, 'open'), buton(T.dl_folder, d.id, 'folder'));
    div.append(acts);
    box.append(div);
  }
}

(async () => {
  const p = await api('prefs');
  T = p.t || {};
  document.documentElement.lang = p.lang;
  document.querySelectorAll('[data-t]').forEach((e) => { if (T[e.dataset.t]) e.textContent = T[e.dataset.t]; });
  $('clear').addEventListener('click', async () => { await api('descarcari-goleste', {}); deseneaza(true); });
  await deseneaza(true);
  setInterval(() => deseneaza(false), 1000);
})();
