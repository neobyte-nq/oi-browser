// v0.9 · Pagina Start: dalele "+ Ajouter un raccourci".
// Prima varianta scrisa de modelul local al atelierului (ministral-3:8b); rescrisa in mare parte de Claude
// (bucla fara sfarsit la dalele "+", salvarea stergea celelalte dale, eroare de sintaxa la Redenumeste).
// Dalele se tin local, in profilul browserului (/api/tiles), fara cont si fara sincronizare.
'use strict';

const $ = (id) => document.getElementById(id);
let T = {};
let tiles = [];
let menuIndex = -1;
let longPressed = false;
let renameIndex = -1;   // -1 = dialogul adauga o dala noua; altfel redenumeste dala asta

async function api(cale, date) {
  const options = {
    method: date ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Neobyte-App': '1' },
    body: date ? JSON.stringify(date) : undefined
  };
  const response = await fetch(cale, options);
  return response.json();
}

async function save() {
  const r = await api('/api/tiles', { tiles });
  if (r && r.ok) tiles = r.tiles;
  renderTiles();
}

async function refresh() {
  const prefs = await api('/api/prefs');
  T = prefs.t || {};
  tiles = Array.isArray(prefs.tiles) ? prefs.tiles : [];
  document.documentElement.lang = prefs.lang;
  document.querySelectorAll('[data-t]').forEach((el) => { if (T[el.dataset.t]) el.textContent = T[el.dataset.t]; });
  document.querySelectorAll('[data-t-ph]').forEach((el) => { el.placeholder = T[el.dataset.tPh] || ''; });
  renderTiles();
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

function tileElement(tile, index) {
  const a = document.createElement('a');
  a.className = 'tile';
  a.href = tile.url;
  a.dataset.index = String(index);
  a.title = tile.url;
  const name = tile.name || hostOf(tile.url);
  if (tile.icon) {
    const img = document.createElement('img');
    img.className = 'fav';
    img.src = tile.icon;
    img.alt = '';
    a.appendChild(img);
  } else {
    const letter = document.createElement('span');
    letter.className = 'fav letter';
    letter.textContent = name.charAt(0).toUpperCase();
    a.appendChild(letter);
  }
  const span = document.createElement('span');
  span.className = 'name';
  span.textContent = name;
  a.appendChild(span);
  return a;
}

function addElement() {
  const b = document.createElement('button');
  b.className = 'tile add';
  b.type = 'button';
  const plus = document.createElement('span');
  plus.className = 'plus';
  plus.textContent = '+';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = T.tile_add || '+';
  b.append(plus, name);
  b.addEventListener('click', () => openDialog());
  return b;
}

function renderTiles() {
  const box = $('tiles');
  box.replaceChildren();
  tiles.forEach((tile, i) => box.appendChild(tileElement(tile, i)));
  // sub 4 scurtaturi: completam pana la 4 cu "+"; de la 4 in sus: mereu o singura dala "+" la final
  const plusuri = tiles.length < 4 ? 4 - tiles.length : 1;
  for (let i = 0; i < plusuri; i++) box.appendChild(addElement());
}

function openDialog(index) {
  // Electron nu are prompt(): acelasi dialog serveste si la "Renommer" (doar numele)
  renameIndex = Number.isInteger(index) ? index : -1;
  const ren = renameIndex >= 0;
  $('dlg-title').textContent = (ren ? T.tile_rename : T.dlg_title) || '';
  $('dlg-url').value = ren ? tiles[renameIndex].url : '';
  $('dlg-url').disabled = ren;
  $('dlg-name').value = ren ? (tiles[renameIndex].name || hostOf(tiles[renameIndex].url)) : '';
  $('dlg-ok').textContent = (ren ? 'OK' : T.dlg_ok) || 'OK';
  $('dlg-err').textContent = '';
  $('dlg').showModal();
  (ren ? $('dlg-name') : $('dlg-url')).focus();
}

function checkUrl(text) {
  let value = text.trim();
  if (!/^https?:\/\//i.test(value)) value = 'https://' + value;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!url.hostname.includes('.') && url.hostname !== 'localhost') return null;
    return url.href;
  } catch { return null; }
}

async function handleDialogSubmit(e) {
  e.preventDefault();
  if (renameIndex >= 0) {
    tiles[renameIndex].name = $('dlg-name').value.trim();
    await save();
    $('dlg').close();
    return;
  }
  const url = checkUrl($('dlg-url').value);
  if (!url) { $('dlg-err').textContent = T.dlg_bad_url || '?'; return; }
  tiles.push({ url, name: $('dlg-name').value.trim(), icon: '' });
  await save();
  $('dlg').close();
}

// ---- meniul de pe dala: click dreapta sau apasare lunga
function showMenu(x, y, index) {
  menuIndex = index;
  const menu = $('menu');
  menu.hidden = false;
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.min(x, innerWidth - w - 6) + 'px';
  menu.style.top = Math.min(y, innerHeight - h - 6) + 'px';
}
function hideMenu() { $('menu').hidden = true; }

function setupMenu() {
  const box = $('tiles');
  box.addEventListener('contextmenu', (e) => {
    const t = e.target.closest('a.tile');
    if (!t) return;
    e.preventDefault();
    showMenu(e.clientX, e.clientY, Number(t.dataset.index));
  });

  let timer = null, sx = 0, sy = 0;
  box.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('a.tile');
    if (!t || e.button !== 0) return;
    longPressed = false; sx = e.clientX; sy = e.clientY;
    timer = setTimeout(() => { longPressed = true; showMenu(sx, sy, Number(t.dataset.index)); }, 600);
  });
  const cancel = () => { clearTimeout(timer); timer = null; };
  box.addEventListener('pointerup', cancel);
  box.addEventListener('pointerleave', cancel);
  box.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 8) cancel(); });
  // dupa o apasare lunga, click-ul care urmeaza nu deschide legatura
  box.addEventListener('click', (e) => {
    if (longPressed && e.target.closest('a.tile')) { e.preventDefault(); longPressed = false; }
  }, true);

  document.addEventListener('click', (e) => { if (!e.target.closest('#menu')) hideMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideMenu(); });

  $('menu').addEventListener('click', async (e) => {
    const act = e.target.closest('button') && e.target.closest('button').dataset.act;
    const i = menuIndex;
    hideMenu();
    if (!act || i < 0 || i >= tiles.length) return;
    if (act === 'rename') {
      openDialog(i);
      return;
    } else if (act === 'left') {
      if (i === 0) return;
      [tiles[i - 1], tiles[i]] = [tiles[i], tiles[i - 1]];
    } else if (act === 'right') {
      if (i === tiles.length - 1) return;
      [tiles[i + 1], tiles[i]] = [tiles[i], tiles[i + 1]];
    } else if (act === 'delete') {
      tiles.splice(i, 1);
    }
    await save();
  });
}

$('dlg-form').addEventListener('submit', handleDialogSubmit);
$('dlg-cancel').addEventListener('click', () => $('dlg').close());
setupMenu();
window.oiStart = { refresh };
refresh();
