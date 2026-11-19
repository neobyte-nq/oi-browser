// v0.9 · Pagina Settings: limba, scurtaturile de pe Start, motoarele de cautare.
// Prima varianta scrisa de modelul local al atelierului (ministral-3:8b); corectata de Claude: lipsea functia api(),
// textele (t) erau nedefinite, mutarea/stergerea foloseau variabile inexistente si pierdeau iconitele.
'use strict';

const $ = (id) => document.getElementById(id);
let t = {};
let tiles = [];

async function api(cale, date) {
  const r = await fetch(cale, {
    method: date ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Neobyte-App': '1' },
    body: date ? JSON.stringify(date) : undefined
  });
  return r.json();
}

async function loadPrefs() {
  const prefs = await api('/api/prefs');
  t = prefs.t || {};
  tiles = prefs.tiles || [];
  document.documentElement.lang = prefs.lang;
  document.querySelectorAll('[data-t]').forEach((el) => { if (t[el.dataset.t]) el.textContent = t[el.dataset.t]; });
  renderLangButtons(prefs.langs || ['fr', 'en', 'ro'], prefs.lang);
  renderTiles();
  // recomandarea Neobyte de pe Start: pornita implicit, se poate opri/readuce de aici
  const ad = $('ad-on');
  ad.checked = prefs.reclamaArata !== false;
  ad.onchange = () => api('/api/reclama', { arata: ad.checked });
  // v0.10: setarile de browser si descarcari
  const set = prefs.setari || {};
  document.querySelectorAll('[data-set]').forEach((inp) => {
    inp.checked = !!set[inp.dataset.set];
    inp.onchange = () => api('/api/setari', { [inp.dataset.set]: inp.checked });
  });
  $('dl-dosar').textContent = set.dlDosar || '';
  $('dl-schimba').onclick = async () => { const r = await api('/api/dosar-descarcari', {}); $('dl-dosar').textContent = r.dlDosar || ''; };
  await renderPerms();
  await renderEngines();
}

async function renderPerms() {
  const { lista } = await api('/api/permisiuni');
  const ul = $('perms');
  ul.replaceChildren();
  $('perms-empty').hidden = lista.length > 0;
  $('perms-empty').textContent = t.set_perms_empty || '';
  for (const p of lista) {
    const li = document.createElement('li');
    const o = document.createElement('span'); o.className = 'o'; o.textContent = p.origin.replace(/^https?:\/\//, '') + ' · ' + p.nume;
    const st = button(p.da ? t.set_perm_allow : t.set_perm_deny, '', async () => { await api('/api/permisiune', { origin: p.origin, perm: p.perm, da: !p.da }); renderPerms(); });
    const uita = button(t.set_perm_forget, '', async () => { await api('/api/permisiune', { origin: p.origin, perm: p.perm, uita: true }); renderPerms(); });
    li.append(o, st, uita);
    ul.appendChild(li);
  }
}

function renderLangButtons(langs, curent) {
  const box = $('lang');
  box.replaceChildren();
  for (const lang of langs) {
    const btn = document.createElement('button');
    btn.textContent = lang.toUpperCase();
    if (lang === curent) btn.classList.add('on');
    btn.addEventListener('click', async () => { await api('/api/lang', { lang }); location.reload(); });
    box.appendChild(btn);
  }
}

function button(text, title, fn) {
  const b = document.createElement('button');
  b.textContent = text;
  b.title = title || '';
  b.addEventListener('click', fn);
  return b;
}

function renderTiles() {
  const list = $('tiles');
  list.replaceChildren();
  $('tiles-empty').hidden = tiles.length > 0;
  $('tiles-empty').textContent = t.set_tiles_empty || '';
  tiles.forEach((tile, i) => {
    const li = document.createElement('li');
    const name = document.createElement('input');
    name.className = 'name';
    name.value = tile.name || '';
    name.addEventListener('change', () => { tiles[i].name = name.value.trim(); saveTiles(); });
    const url = document.createElement('span');
    url.className = 'url';
    url.textContent = tile.url;
    url.title = tile.url;
    li.append(name, url,
      button('←', t.tile_left, () => moveTile(i, -1)),
      button('→', t.tile_right, () => moveTile(i, 1)),
      button('✕', t.tile_delete, () => { tiles.splice(i, 1); saveTiles(); }));
    list.appendChild(li);
  });
}

async function saveTiles() {
  const r = await api('/api/tiles', { tiles });
  if (r && r.ok) tiles = r.tiles;
  renderTiles();
}

function moveTile(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= tiles.length) return;
  [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  saveTiles();
}

async function renderEngines() {
  const { motoare } = await api('/api/motoare');
  const box = $('engines');
  box.replaceChildren();
  const groups = [['open', t.set_group_open], ['altele', t.set_group_other], ['gm', t.set_group_gm]];
  for (const [grup, titlu] of groups) {
    const fs = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = titlu || grup;
    fs.appendChild(legend);
    for (const m of motoare.filter((x) => x.grup === grup)) {
      const label = document.createElement('label');
      label.className = 'sw';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = m.on;
      input.dataset.name = m.name;
      input.addEventListener('change', () => toggleEngine(m.name, input.checked));
      const span = document.createElement('span');
      span.textContent = m.label;
      label.append(input, span);
      fs.appendChild(label);
    }
    box.appendChild(fs);
  }
}

let msgTimer = null;
async function toggleEngine(name, on) {
  await api('/api/motoare', { name, on });
  flash();
}

function flash() {
  const msg = $('msg');
  msg.textContent = t.set_saved || '✓';
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { msg.textContent = ''; }, 4000);
}

loadPrefs();
