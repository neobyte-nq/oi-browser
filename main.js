// NEOBYTE O.I. Browser v0.10 — steampunk, FARA AI, se poarta ca un browser obisnuit:
// file (taburi), scurtaturi de tastatura, meniu la click dreapta, descarcari, istoric local,
// fereastra privata, zoom tinut minte, permisiuni pe site. Martorul O.I. Legal pe fiecare fila.
// Fara cont, fara sincronizare, fara servicii externe la rulare.
'use strict';
const { app, BrowserWindow, BrowserView, ipcMain, session, protocol, net, dialog, clipboard, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const VERSIUNE = '0.10';
const START_PAGE = 'neobyte://app/start/start.html';
const SEARCH_PAGE = 'neobyte://app/oi-search/search.html';
const PROSPECT_PAGE = 'neobyte://app/oi-prospect/prospect.html';
const PAGINI = {
  start: START_PAGE,
  search: SEARCH_PAGE,
  legal: 'neobyte://app/oi-legal/web/legal.html',
  settings: 'neobyte://app/settings/settings.html',
  prospect: PROSPECT_PAGE,
  istoric: 'neobyte://app/pagini/istoric.html',
  descarcari: 'neobyte://app/pagini/descarcari.html'
};

// Test: profil separat (nu atinge profilul obisnuit).
if (process.env.OI09_PROFIL_DIR) app.setPath('userData', process.env.OI09_PROFIL_DIR);

protocol.registerSchemesAsPrivileged([{
  scheme: 'neobyte',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true }
}]);

// ================================================================ limbi
const LIMBI = ['fr', 'en', 'ro'];
const TEXTE = {};
for (const l of LIMBI) TEXTE[l] = JSON.parse(fs.readFileSync(path.join(__dirname, 'i18n', l + '.json'), 'utf8'));

// ================================================================ profil
// Un fisier JSON in profilul browserului: limba, scurtaturi, setari, zoom, permisiuni, file deschise.
let profil = null;
function fisierProfil() { return path.join(app.getPath('userData'), 'oi09-profil.json'); }
function incarcaProfil() {
  try { profil = JSON.parse(fs.readFileSync(fisierProfil(), 'utf8')); } catch { profil = {}; }
  if (!LIMBI.includes(profil.lang)) profil.lang = 'fr';   // cat timp utilizatorul n-a ales: FR
  if (!Array.isArray(profil.tiles)) profil.tiles = [];
  profil.setari = Object.assign({ restaurare: true, confirmInchidere: true, devtools: false, dlIntreaba: false, dlDosar: '' }, profil.setari || {});
  if (!profil.zoom || typeof profil.zoom !== 'object') profil.zoom = {};
  if (!profil.permisiuni || typeof profil.permisiuni !== 'object') profil.permisiuni = {};
  if (!Array.isArray(profil.descarcari)) profil.descarcari = [];
  return profil;
}
let profilTimer = null;
function salveazaProfil() {
  clearTimeout(profilTimer);
  const f = fisierProfil();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.nou', JSON.stringify(profil, null, 2), { mode: 0o600 });
  fs.renameSync(f + '.nou', f);
}
function salveazaProfilMaiTarziu() { clearTimeout(profilTimer); profilTimer = setTimeout(salveazaProfil, 800); }
function t() { return TEXTE[profil.lang]; }
function dosarDescarcari() { return profil.setari.dlDosar || app.getPath('downloads'); }

function adresaBuna(u) {
  try {
    const x = new URL(String(u));
    if (!['http:', 'https:'].includes(x.protocol)) return null;
    if (!x.hostname || (!x.hostname.includes('.') && x.hostname !== 'localhost')) return null;
    return x.href.slice(0, 2000);
  } catch { return null; }
}
function curataDale(lista) {
  if (!Array.isArray(lista)) return null;
  const out = [];
  for (const d of lista.slice(0, 200)) {
    const url = adresaBuna(d && d.url);
    if (!url) continue;
    const icon = typeof d.icon === 'string' && /^data:image\/(png|x-icon|vnd\.microsoft\.icon|gif|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(d.icon) && d.icon.length < 300000 ? d.icon : '';
    out.push({ url, name: String((d && d.name) || '').trim().slice(0, 80), icon });
  }
  return out;
}
function reclama() {
  try {
    const r = JSON.parse(fs.readFileSync(path.join(__dirname, 'start', 'reclama.json'), 'utf8'));
    const txt = r.texte[profil.lang] || r.texte.fr;
    return { link: adresaBuna(r.link) || 'https://www.neobyte.fr/', imagine: r.imagine || '', ...txt };
  } catch { return null; }
}

let istoric = null;

// ================================================================ ferestre si file
// F = { win, privat, ses, tabs: [tab], activ: tab, strat, inchise: [url], fs: tab|null }
// tab = { id, view, wc, martor, F, favicon, bulaArata, intrare }
const ferestre = new Set();
const tabPeWc = new Map();     // webContents.id -> tab
let urmTabId = 1;
let urmPrivat = 1;
let splash = null;
let splashStartedAt = 0;
let tabAnterior = null;        // pentru fila O.I. Legal: ultima fila web vazuta
// Rama steampunk (ui.html): sus brandul, sectiunile, adresa si banda de file; stanga lampa; jos banda.
const RAMA = { sus: 202, stanga: 92, dreapta: 22, jos: 46 };

function normalizeAddress(input) {
  const value = String(input || '').trim();
  if (!value) return START_PAGE;
  if (value.startsWith('neobyte://app/')) return value;   // paginile interne (start, istoric, sursa...)
  const looksLikeAddress = value.includes('://') || (!/\s/.test(value) && (value.includes('.') || /^localhost(:\d+)?(\/|$)/.test(value)));
  if (!looksLikeAddress) return `${SEARCH_PAGE}?q=${encodeURIComponent(value)}`;
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Protocol not allowed');
    return url.href;
  } catch { return `${SEARCH_PAGE}?q=${encodeURIComponent(value)}`; }
}

function zona(F) {
  const [width, height] = F.win.getContentSize();
  if (F.fs || F.win.isFullScreen() && F.ecranIntreg) return { x: 0, y: 0, width, height };
  return { x: RAMA.stanga, y: RAMA.sus, width: Math.max(100, width - RAMA.stanga - RAMA.dreapta), height: Math.max(100, height - RAMA.sus - RAMA.jos) };
}
function layout(F) {
  if (!F.activ) return;
  F.activ.view.setBounds(zona(F));
  aseazaStrat(F);
}
function Fde(wc) {
  for (const F of ferestre) if (F.win.webContents === wc) return F;
  const tab = tabPeWc.get(wc.id);
  return tab ? tab.F : null;
}
function fereastraNormala() { for (const F of ferestre) if (!F.privat) return F; return null; }

function tabCurent(url) {
  for (const [nume, p] of Object.entries(PAGINI)) if (url.startsWith(p)) return nume;
  return '';
}
function titluTab(tab) {
  const url = tab.wc.getURL();
  const titlu = tab.wc.getTitle();
  if (titlu && titlu !== url) return titlu;
  try { return new URL(url).hostname || titlu || '…'; } catch { return titlu || '…'; }
}
function trimiteFile(F) {
  if (!F || F.win.isDestroyed()) return;
  F.win.webContents.send('tabs', F.tabs.map((x) => ({
    id: x.id, titlu: titluTab(x), favicon: x.favicon || '', activ: x === F.activ, incarca: x.wc.isLoading(),
    intern: x.wc.getURL().startsWith('neobyte:')
  })));
}
function publishState(F) {
  if (!F || !F.activ || F.win.isDestroyed()) return;
  const wc = F.activ.wc;
  const url = wc.getURL();
  F.win.webContents.send('browser-state', {
    url: url.startsWith(START_PAGE) ? '' : url,
    title: wc.getTitle(),
    tab: tabCurent(url),
    canGoBack: wc.navigationHistory.canGoBack(),
    canGoForward: wc.navigationHistory.canGoForward(),
    loading: wc.isLoading(),
    sigur: url.startsWith('https:') ? 'da' : url.startsWith('http:') ? 'nu' : 'intern'
  });
  trimiteFile(F);
  trimiteLegal(F.activ);
}
let fileTimer = new Map();
function trimiteFileCurand(F) {
  clearTimeout(fileTimer.get(F));
  fileTimer.set(F, setTimeout(() => publishState(F), 120));
}

function creeazaFereastra({ privat = false, urls = null, activ = 0 } = {}) {
  const ses = privat ? session.fromPartition('oi-privat-' + (urmPrivat++)) : session.defaultSession;   // fara "persist:" = doar in memorie
  pregatesteSesiunea(ses, privat);
  const win = new BrowserWindow({
    show: false,
    width: 1280, height: 860, minWidth: 900, minHeight: 600,
    title: 'NEOBYTE O.I. Browser',
    backgroundColor: privat ? '#120d14' : '#140e0a',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.setMenuBarVisibility(false);
  const F = { win, privat, ses, tabs: [], activ: null, strat: null, stratTip: '', stratH: 200, inchise: [], fs: null, ecranIntreg: false, inchidereOk: false };
  ferestre.add(F);
  win.loadFile('ui.html', { query: privat ? { privat: '1' } : {} });
  win.webContents.on('before-input-event', (e, input) => { if (scurtatura(F, input, 'ui')) e.preventDefault(); });
  win.on('resize', () => layout(F));
  win.on('enter-full-screen', () => layout(F));
  win.on('leave-full-screen', () => { F.ecranIntreg = false; layout(F); });
  win.on('focus', () => { if (F.activ) tabAnterior = F.activ; });
  win.on('close', (e) => {
    if (F.inchidereOk || F.tabs.length < 2 || !profil.setari.confirmInchidere) { if (!F.privat) salveazaSesiunea(F); return; }
    e.preventDefault();
    const T = t();
    dialog.showMessageBox(win, {
      type: 'question', buttons: [T.close_yes, T.close_no], defaultId: 0, cancelId: 1,
      message: String(T.close_q).replace('{n}', F.tabs.length), checkboxLabel: T.close_never
    }).then(({ response, checkboxChecked }) => {
      if (response !== 0) return;
      if (checkboxChecked) { profil.setari.confirmInchidere = false; salveazaProfil(); }
      F.inchidereOk = true;
      win.close();
    });
  });
  win.on('closed', () => {
    for (const x of F.tabs) { tabPeWc.delete(x.wc.id); if (!x.wc.isDestroyed()) x.wc.close(); }
    ferestre.delete(F);
  });
  win.webContents.on('did-finish-load', () => {
    layout(F); publishState(F);
    if (!win.isVisible()) {
      const dupa = privat ? 0 : Math.max(0, (process.env.OI09_FARA_SPLASH ? 0 : 4000) - (Date.now() - splashStartedAt));
      setTimeout(() => {
        if (!win.isDestroyed()) win.show();
        if (splash && !splash.isDestroyed()) splash.close();
      }, dupa);
    }
  });
  const lista = urls && urls.length ? urls : [START_PAGE];
  lista.forEach((u, i) => filaNoua(F, u, { fundal: i !== Math.min(activ, lista.length - 1) }));
  return F;
}

function filaNoua(F, url, { fundal = false, langa = null } = {}) {
  const view = new BrowserView({
    webPreferences: {
      session: F.ses, nodeIntegration: false, contextIsolation: true, sandbox: true,
      preload: path.join(__dirname, 'v010', 'fila-preload.js'), spellcheck: false
    }
  });
  view.setBackgroundColor('#1a120c');
  const tab = { id: urmTabId++, view, wc: view.webContents, F, favicon: '', bulaArata: '', intrare: 0 };
  tab.martor = require('./oi-legal/martor.js')({ dir: path.join(__dirname, 'oi-legal'), laSchimbare: () => trimiteLegal(tab) });
  tabPeWc.set(tab.wc.id, tab);
  const i = langa ? F.tabs.indexOf(langa) + 1 : F.tabs.length;
  F.tabs.splice(i > 0 ? i : F.tabs.length, 0, tab);
  pregatesteFila(tab);
  tab.wc.loadURL(normalizeAddress(url)).catch(() => {});
  if (!fundal || !F.activ) activeaza(F, tab); else trimiteFile(F);
  return tab;
}

function activeaza(F, tab) {
  if (!tab || F.activ === tab) { layout(F); publishState(F); return; }
  const vechi = F.activ;
  if (vechi) { F.win.removeBrowserView(vechi.view); tabAnterior = vechi; }
  F.activ = tab;
  F.win.addBrowserView(tab.view);
  inchideStrat(F);   // bula, meniul, cautarea tin de fila de dinainte
  layout(F);
  tab.wc.focus();
  publishState(F);
  if (!F.privat) salveazaSesiuneaCurand(F);
}

function inchideFila(F, tab) {
  if (!tab) return;
  const i = F.tabs.indexOf(tab);
  if (i < 0) return;
  const url = tab.wc.getURL();
  if (url && !F.privat) F.inchise.push(url);
  if (F.inchise.length > 25) F.inchise.shift();
  F.tabs.splice(i, 1);
  if (F.activ === tab) {
    F.win.removeBrowserView(tab.view);
    F.activ = null;
    if (F.tabs.length) activeaza(F, F.tabs[Math.min(i, F.tabs.length - 1)]);
  }
  tabPeWc.delete(tab.wc.id);
  if (tabAnterior === tab) tabAnterior = null;
  tab.wc.close();
  if (!F.tabs.length) { F.inchidereOk = true; F.win.close(); return; }
  trimiteFile(F);
  if (!F.privat) salveazaSesiuneaCurand(F);
}

function mutaFila(F, id, index) {
  const i = F.tabs.findIndex((x) => x.id === id);
  if (i < 0) return;
  const [tab] = F.tabs.splice(i, 1);
  F.tabs.splice(Math.max(0, Math.min(F.tabs.length, index)), 0, tab);
  trimiteFile(F);
  if (!F.privat) salveazaSesiuneaCurand(F);
}

// ---- restaurarea filelor la repornire
let sesiuneTimer = null;
function salveazaSesiunea(F) {
  if (!F || F.privat) return;
  profil.sesiune = { urls: F.tabs.map((x) => x.wc.getURL()).filter((u) => /^(https?|neobyte):/.test(u)), activ: Math.max(0, F.tabs.indexOf(F.activ)) };
  salveazaProfil();
}
function salveazaSesiuneaCurand(F) { clearTimeout(sesiuneTimer); sesiuneTimer = setTimeout(() => { if (ferestre.has(F)) salveazaSesiunea(F); }, 1500); }

// ================================================================ ce face fiecare fila
const VERIFICA_FORMULARE = `(() => {
  const out = { parola: false, date: false };
  const http = (u) => { try { return new URL(u, location.href).protocol === 'http:'; } catch { return false; } };
  for (const f of document.forms) {
    if (!http(f.getAttribute('action') || location.href)) continue;
    if (f.querySelector('input[type=password]')) out.parola = true;
    if (f.querySelector('input[type=email],input[type=tel],input[autocomplete~=email],input[autocomplete~=tel],input[autocomplete^=cc-],input[name*=mail i],input[name*=phone i],input[name*=tel i]')) out.date = true;
  }
  if (location.protocol === 'http:' && document.querySelector('input[type=password]')) out.parola = true;
  return out;
})()`;

function hostDe(url) { try { return new URL(url).hostname; } catch { return ''; } }

function pregatesteFila(tab) {
  const wc = tab.wc;
  const F = () => tab.F;
  // target=_blank, window.open, click cu rotita / Ctrl+click: fila noua, nu fereastra noua
  wc.setWindowOpenHandler(({ url, disposition }) => {
    if (/^https?:\/\//.test(url)) filaNoua(tab.F, url, { fundal: disposition === 'background-tab', langa: tab });
    return { action: 'deny' };
  });
  // un site web nu are voie sa deschida paginile interne neobyte://
  wc.on('will-navigate', (e, url) => {
    if (url.startsWith('neobyte:') && /^https?:/.test(wc.getURL())) e.preventDefault();
  });
  wc.on('before-input-event', (e, input) => { if (scurtatura(tab.F, input, 'fila')) e.preventDefault(); });
  wc.on('input-event', (_e, input) => {
    if (['mouseDown', 'keyDown', 'rawKeyDown', 'touchStart', 'gestureTap'].includes(input.type)) tab.martor.click();
    if (input.type === 'mouseDown' && ['meniu', 'sugestii'].includes(tab.F.stratTip)) inchideStrat(tab.F);
  });
  for (const ev of ['did-navigate', 'did-navigate-in-page', 'page-title-updated', 'did-start-loading', 'did-stop-loading']) {
    wc.on(ev, () => { if (tab.F.activ === tab) trimiteFileCurand(tab.F); else trimiteFile(tab.F); });
  }
  wc.on('did-start-navigation', (d) => {
    if (!d.isMainFrame || d.isSameDocument) return;
    if (tab.F.activ === tab && ['grav', 'lista'].includes(tab.F.stratTip)) inchideStrat(tab.F);
    tab.bulaArata = '';
    if (!/^https?:/.test(d.url)) tab.martor.pornestePagina(d.url);   // pagina interna: martorul tace (verde)
  });
  wc.on('did-navigate', (_e, url) => {
    tab.favicon = '';
    // zoom tinut minte pe site
    const host = hostDe(url);
    wc.setZoomLevel(host && profil.zoom[host] ? profil.zoom[host] : 0);
    // istoric (nu in fereastra privata)
    if (!tab.F.privat && /^https?:/.test(url)) tab.intrare = istoric.adauga(url, '');
    if (!tab.F.privat) salveazaSesiuneaCurand(tab.F);
  });
  wc.on('page-title-updated', (_e, titlu) => { if (tab.intrare && /^https?:/.test(wc.getURL())) istoric.titlu(tab.intrare, titlu); });
  const formulare = () => {
    if (!/^https?:/.test(wc.getURL())) return;
    wc.executeJavaScriptInIsolatedWorld(1009, [{ code: VERIFICA_FORMULARE }]).then((r) => tab.martor.formular(r)).catch(() => {});
  };
  wc.on('did-finish-load', () => { formulare(); setTimeout(() => { if (!wc.isDestroyed()) formulare(); }, 2500); });
  wc.on('page-favicon-updated', (_e, favicons) => { iaFavicon(tab, favicons); });
  wc.on('zoom-changed', (_e, directie) => zoom(tab, directie === 'in' ? 0.5 : -0.5));
  wc.on('context-menu', (_e, params) => aratMeniu(tab, params));
  wc.on('found-in-page', (_e, r) => {
    if (tab.F.stratTip === 'cauta' && tab.F.strat) tab.F.strat.webContents.executeJavaScript(`window.rezultat && window.rezultat(${r.activeMatchOrdinal | 0}, ${r.matches | 0})`).catch(() => {});
  });
  // video pe tot ecranul: pagina ocupa toata fereastra
  wc.on('enter-html-full-screen', () => { tab.F.fs = tab; tab.F.win.setFullScreen(true); layout(tab.F); });
  wc.on('leave-html-full-screen', () => { tab.F.fs = null; tab.F.win.setFullScreen(false); layout(tab.F); });
  wc.on('render-process-gone', () => trimiteFile(tab.F));
}

// butoanele inapoi / inainte ale mouse-ului (vin din v010/fila-preload.js)
ipcMain.on('mouse-nav', (event, dir) => {
  const tab = tabPeWc.get(event.sender.id);
  if (!tab) return;
  if (dir < 0 && tab.wc.navigationHistory.canGoBack()) tab.wc.navigationHistory.goBack();
  if (dir > 0 && tab.wc.navigationHistory.canGoForward()) tab.wc.navigationHistory.goForward();
});

function zoom(tab, pas) {
  const host = hostDe(tab.wc.getURL());
  const nivel = pas === 0 ? 0 : Math.max(-5, Math.min(5, tab.wc.getZoomLevel() + pas));
  tab.wc.setZoomLevel(nivel);
  if (host) { if (nivel === 0) delete profil.zoom[host]; else profil.zoom[host] = nivel; salveazaProfilMaiTarziu(); }
}

// ---- favicon: pentru banda de file (ca data:, ca rama sa nu ceara nimic de la site) si pentru dalele Start
async function iaFavicon(tab, favicons) {
  const pagina = adresaBuna(tab.wc.getURL());
  const src = (favicons || []).find((f) => /^https?:\/\//.test(f));
  if (!pagina || !src) return;
  try {
    const r = await tab.F.ses.fetch(src, { signal: AbortSignal.timeout(5000) });
    const tip = (r.headers.get('content-type') || '').split(';')[0].trim();
    if (!r.ok || !tip.startsWith('image/')) return;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 200000) return;
    const icon = `data:${tip};base64,${buf.toString('base64')}`;
    if (tab.wc.isDestroyed() || tab.wc.getURL() !== pagina) return;
    tab.favicon = icon;
    trimiteFile(tab.F);
    const host = new URL(pagina).hostname.replace(/^www\./, '');
    const lipsa = profil.tiles.filter((d) => !d.icon && new URL(d.url).hostname.replace(/^www\./, '') === host);
    if (!lipsa.length) return;
    for (const d of lipsa) d.icon = icon;
    profil.tiles = curataDale(profil.tiles);
    salveazaProfil();
  } catch { /* fara iconita */ }
}

// ================================================================ scurtaturi de tastatura
function scurtatura(F, input, sursa) {
  if (!F || input.type !== 'keyDown') return false;
  const tab = F.activ;
  const wc = tab && tab.wc;
  const c = input.control || input.meta;
  const k = String(input.key || '');
  const kl = k.toLowerCase();
  const code = String(input.code || '');
  const fa = (fn) => { fn(); return true; };

  if (c && !input.alt) {
    if (kl === 't' && !input.shift) return fa(() => { filaNoua(F, START_PAGE); focusAdresa(F); });
    if (kl === 't' && input.shift) return fa(() => { const u = F.inchise.pop(); if (u) filaNoua(F, u); });
    if (kl === 'w' && !input.shift) return fa(() => inchideFila(F, tab));
    if (kl === 'n' && input.shift) return fa(() => creeazaFereastra({ privat: true }));
    if (k === 'Tab') return fa(() => { const i = F.tabs.indexOf(tab); const n = F.tabs.length; activeaza(F, F.tabs[(i + (input.shift ? n - 1 : 1)) % n]); });
    if (kl === 'l') return fa(() => focusAdresa(F));
    if (kl === 'r') return fa(() => (input.shift ? wc.reloadIgnoringCache() : wc.reload()));
    if (kl === 'f' && !input.shift) return fa(() => arataCautare(F));
    if (kl === 'g') return fa(() => cautaInPagina(F, F.cautaText || '', !input.shift, true));
    if (kl === 'p' && !input.shift) return fa(() => wc.print({}, () => {}));
    if (kl === 's' && !input.shift) return fa(() => salveazaPagina(tab));
    if (kl === 'u' && !input.shift) return fa(() => sursaPaginii(tab));
    if (kl === 'j' && !input.shift) return fa(() => deschideIntern(F, 'descarcari'));
    if (kl === 'h' && !input.shift) return fa(() => deschideIntern(F, 'istoric'));
    if (kl === 'i' && input.shift) return fa(() => uneltele(tab));
    // zoom (tastele + / - / 0, si pe tastatura franceza)
    if (k === '+' || k === '=' || code === 'NumpadAdd') return fa(() => zoom(tab, 0.5));
    if (k === '-' || code === 'NumpadSubtract') return fa(() => zoom(tab, -0.5));
    if (k === '0' || code === 'Digit0' || code === 'Numpad0') return fa(() => zoom(tab, 0));
    // Ctrl+1 ... Ctrl+8 = fila nr. N; Ctrl+9 = ultima
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (m && !input.shift) return fa(() => { const n = Number(m[1]); activeaza(F, n === 9 ? F.tabs[F.tabs.length - 1] : F.tabs[n - 1] || F.activ); });
  }
  if (input.alt && !c) {
    if (kl === 'd') return fa(() => focusAdresa(F));
    if (k === 'ArrowLeft') return fa(() => { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); });
    if (k === 'ArrowRight') return fa(() => { if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); });
    if (k === 'Home') return fa(() => wc.loadURL(START_PAGE));
  }
  if (!c && !input.alt) {
    if (k === 'F6') return fa(() => focusAdresa(F));
    if (k === 'F5') return fa(() => (input.shift ? wc.reloadIgnoringCache() : wc.reload()));
    if (k === 'F3') return fa(() => cautaInPagina(F, F.cautaText || '', !input.shift, true));
    if (k === 'F11') return fa(() => { F.ecranIntreg = !F.win.isFullScreen(); F.win.setFullScreen(F.ecranIntreg); });
    if (k === 'F12') return fa(() => uneltele(tab));
    if (k === 'Escape') {
      if (F.strat && ['meniu', 'sugestii', 'cauta', 'permisiune'].includes(F.stratTip)) return fa(() => inchideStrat(F));
      if (wc && wc.isLoading()) return fa(() => wc.stop());
      return false;   // Esc ramane al paginii
    }
  }
  // Backspace nu navigheaza (nici Chromium nu o mai face); nimic de oprit
  return false;
}

function focusAdresa(F) { F.win.webContents.focus(); F.win.webContents.send('focus-address'); }
function uneltele(tab) { if (profil.setari.devtools && tab) tab.wc.toggleDevTools(); }
function deschideIntern(F, nume) {
  const deja = F.tabs.find((x) => x.wc.getURL().startsWith(PAGINI[nume]));
  if (deja) activeaza(F, deja); else filaNoua(F, PAGINI[nume]);
}
async function salveazaPagina(tab) {
  const nume = (titluTab(tab) || 'page').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) + '.html';
  const r = await dialog.showSaveDialog(tab.F.win, { defaultPath: path.join(dosarDescarcari(), nume) });
  if (!r.canceled && r.filePath) tab.wc.savePage(r.filePath, 'HTMLComplete').catch(() => {});
}

// ---- Ctrl+U: sursa paginii (citita din nou, cu sesiunea filei)
const surse = new Map();
let urmSursa = 1;
async function sursaPaginii(tab) {
  const url = tab.wc.getURL();
  if (!/^https?:/.test(url)) return;
  let text = '';
  try {
    const r = await tab.F.ses.fetch(url, { signal: AbortSignal.timeout(10000) });
    text = (await r.text()).slice(0, 5 * 1024 * 1024);
  } catch (e) { text = '— ' + e.message; }
  const id = urmSursa++;
  surse.set(id, { url, text });
  if (surse.size > 10) surse.delete(surse.keys().next().value);
  filaNoua(tab.F, 'neobyte://app/pagini/sursa.html?id=' + id, { langa: tab });
}

// ================================================================ stratul de deasupra paginii
// O singura mica pagina interna pusa peste pagina, sus: bula martorului, lista, meniul de click dreapta,
// propunerile barei de adresa, cautarea in pagina, cererea de permisiune.
// Comunica prin #h=NNN (inaltime), #inchide, #a=..., etc. (fara acces la sistem).
function arataStrat(F, tip, url, pozitie) {
  if (!F.strat) {
    const v = new BrowserView({ webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } });
    v.setBackgroundColor('#00000000');
    v.webContents.on('did-navigate-in-page', (_e, u) => raspunsStrat(F, v, new URL(u).hash));
    v.webContents.on('will-navigate', (e) => e.preventDefault());
    v.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    v.webContents.on('before-input-event', (e, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape') { e.preventDefault(); inchideStrat(F); }
    });
    F.strat = v;
    F.win.addBrowserView(v);
  } else F.win.setTopBrowserView(F.strat);
  F.stratTip = tip;
  F.stratPoz = pozitie || null;
  F.stratH = (pozitie && pozitie.h) || 200;
  F.strat.webContents.loadURL(url);
  aseazaStrat(F);
  return F.strat;
}
function aseazaStrat(F) {
  if (!F.strat) return;
  const z = zona(F);
  const [W, H] = F.win.getContentSize();
  const p = F.stratPoz;
  let b;
  if (F.stratTip === 'meniu' && p) {
    const w = 270, h = F.stratH;
    b = { x: Math.min(z.x + p.x, W - w - 4), y: Math.min(z.y + p.y, H - h - 4), width: w, height: h };
  } else if (F.stratTip === 'sugestii' && p) {
    b = { x: Math.round(p.x), y: Math.round(p.y), width: Math.round(p.w), height: F.stratH };
  } else if (F.stratTip === 'cauta') {
    b = { x: z.x + z.width - 440, y: z.y + 6, width: 430, height: 64 };
  } else {
    b = { x: z.x + z.width - 460, y: z.y + 6, width: 450, height: F.stratH };
  }
  F.strat.setBounds({ x: Math.max(0, b.x), y: Math.max(0, b.y), width: b.width, height: Math.max(40, b.height) });
}
function inchideStrat(F) {
  if (!F || !F.strat) return;
  const tip = F.stratTip;
  F.win.removeBrowserView(F.strat);
  F.strat.webContents.close();
  F.strat = null;
  F.stratTip = '';
  if (tip === 'cauta' && F.activ) F.activ.wc.stopFindInPage('clearSelection');
  if (tip === 'permisiune' && permisiuneInAsteptare && permisiuneInAsteptare.F === F) { permisiuneInAsteptare.cb(false); permisiuneInAsteptare = null; }
  if (tip === 'sugestii') F.win.webContents.send('sugestii-inchise');
}
function raspunsStrat(F, v, hash) {
  if (F.strat !== v) return;
  const brut = hash.slice(1).replace(/&k=\d+$/, '');
  if (brut.startsWith('f=')) {   // cautarea in pagina: textul ramane codat pana aici
    const q = new URLSearchParams(brut);
    cautaInPagina(F, q.get('f') || '', q.get('d') !== '0', q.get('n') === '1');
    return;
  }
  const h = decodeURIComponent(brut);
  if (h.startsWith('h=')) { F.stratH = Math.max(40, Math.min(560, parseInt(h.slice(2), 10) || 200)); aseazaStrat(F); return; }
  if (h === 'inchide') { inchideStrat(F); return; }
  if (h === 'detalii') { inchideStrat(F); if (F.activ) F.activ.wc.loadURL(PAGINI.legal); return; }
  if (h.startsWith('a=')) { const act = h.slice(2).split('&')[0]; inchideStrat(F); faMeniu(F, act); return; }
  if (h.startsWith('s=')) { const i = parseInt(h.slice(2), 10); const s = (F.sugestii || [])[i]; inchideStrat(F); if (s && F.activ) { F.activ.wc.loadURL(normalizeAddress(s.url)); F.activ.wc.focus(); } return; }
  if (h.startsWith('f=')) {
    const q = new URLSearchParams(h);
    cautaInPagina(F, q.get('f') || '', q.get('d') !== '0', q.get('n') === '1');
    return;
  }
  if (h.startsWith('p=')) { raspundePermisiune(F, h.slice(2).split('&')[0] === 'allow'); }
}

// ---- bula martorului (pe fila activa)
const legalTimere = new Map();
const semne = new Map();
function trimiteLegal(tab) {
  if (!tab) return;
  clearTimeout(legalTimere.get(tab));
  legalTimere.set(tab, setTimeout(() => {
    const F = tab.F;
    if (!ferestre.has(F) || tab.wc.isDestroyed()) return;
    const r = tab.martor.raport(profil.lang);
    if (F.activ !== tab) return;
    F.win.webContents.send('legal-state', { nivel: r.nivel, n: r.puncte.length });
    const grave = r.puncte.filter((p) => p.nivel === 'grav').map((p) => p.id).join(',');
    if (grave && grave !== tab.bulaArata && !['meniu', 'sugestii', 'cauta', 'permisiune'].includes(F.stratTip)) {
      tab.bulaArata = grave;
      arataStrat(F, 'grav', 'neobyte://app/oi-legal/web/bula.html?mod=grav&tab=' + tab.id);
      return;
    }
    const semn = r.puncte.map((p) => p.id + ':' + p.n).join(',');
    if (F.strat && ['grav', 'lista'].includes(F.stratTip) && semn !== semne.get(tab)) F.strat.webContents.reload();
    semne.set(tab, semn);
  }, 400));
}

// ---- meniul de la click dreapta (stil cupru, in strat)
const construiesteMeniu = require('./v010/meniu.js');
function aratMeniu(tab, params) {
  const F = tab.F;
  const wc = tab.wc;
  const items = construiesteMeniu(params, t(), wc.navigationHistory.canGoBack(), wc.navigationHistory.canGoForward());
  if (!items.length) return;
  F.meniu = { tab, params };
  const h = items.reduce((s, x) => s + (x.sep ? 9 : 32), 0) + 14;
  const date = encodeURIComponent(JSON.stringify(items));
  arataStrat(F, 'meniu', 'neobyte://app/pagini/strat.html?tip=meniu#' + date, { x: params.x, y: params.y, h });
}
function faMeniu(F, act) {
  const m = F.meniu;
  if (!m || m.tab.wc.isDestroyed()) return;
  const { tab, params } = m;
  const wc = tab.wc;
  switch (act) {
    case 'link-tab': if (/^https?:/.test(params.linkURL)) filaNoua(F, params.linkURL, { fundal: true, langa: tab }); break;
    case 'link-copy': clipboard.writeText(params.linkURL || ''); break;
    case 'img-save': wc.downloadURL(params.srcURL); break;
    case 'img-copy': wc.copyImageAt(params.x, params.y); break;
    case 'img-tab': if (/^https?:/.test(params.srcURL)) filaNoua(F, params.srcURL, { fundal: true, langa: tab }); break;
    case 'cut': wc.cut(); break;
    case 'copy': wc.copy(); break;
    case 'paste': wc.paste(); break;
    case 'select-all': wc.selectAll(); break;
    case 'search': filaNoua(F, SEARCH_PAGE + '?q=' + encodeURIComponent(String(params.selectionText || '').trim().slice(0, 300)), { langa: tab }); break;
    case 'back': if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); break;
    case 'forward': if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); break;
    case 'reload': wc.reload(); break;
    case 'save-page': salveazaPagina(tab); break;
    case 'print': wc.print({}, () => {}); break;
  }
  if (!['link-tab', 'img-tab', 'search'].includes(act)) wc.focus();
}

// ---- cautarea in pagina (Ctrl+F)
function arataCautare(F) {
  if (!F.activ) return;
  if (F.stratTip === 'cauta' && F.strat) { F.strat.webContents.focus(); F.strat.webContents.executeJavaScript('window.focusCauta && window.focusCauta()').catch(() => {}); return; }
  const s = arataStrat(F, 'cauta', 'neobyte://app/pagini/strat.html?tip=cauta#' + encodeURIComponent(F.cautaText || ''));
  s.webContents.once('did-finish-load', () => s.webContents.focus());
}
function cautaInPagina(F, text, inainte, urmatorul) {
  if (!F.activ) return;
  F.cautaText = text;
  if (!text) { F.activ.wc.stopFindInPage('clearSelection'); if (F.strat && F.stratTip === 'cauta') F.strat.webContents.executeJavaScript('window.rezultat && window.rezultat(0, -1)').catch(() => {}); return; }
  F.activ.wc.findInPage(text, { forward: inainte, findNext: !urmatorul });
}

// ---- propunerile barei de adresa (din dalele Start si din istoric)
ipcMain.handle('sugestii', (event, text, rect) => {
  const F = Fde(event.sender);
  if (!F || event.sender !== F.win.webContents) return [];
  const s = String(text || '').trim().toLowerCase();
  if (!s) { if (F.stratTip === 'sugestii') inchideStrat(F); return []; }
  const din = [];
  for (const d of profil.tiles) {
    if (d.url.toLowerCase().includes(s) || (d.name || '').toLowerCase().includes(s)) din.push({ url: d.url, titlu: d.name || '', tip: 'dala' });
  }
  if (!F.privat) for (const x of istoric.propuneri(s, 8)) if (!din.some((y) => y.url === x.url)) din.push({ ...x, tip: 'istoric' });
  const lista = din.slice(0, 7);
  F.sugestii = lista;
  if (!lista.length) { if (F.stratTip === 'sugestii') inchideStrat(F); return []; }
  const h = lista.length * 40 + 10;
  const date = encodeURIComponent(JSON.stringify(lista));
  if (F.stratTip === 'sugestii' && F.strat) {
    F.stratH = h; aseazaStrat(F);
    F.strat.webContents.executeJavaScript(`window.date && window.date(${JSON.stringify(lista)}, -1)`).catch(() => {});
  } else {
    arataStrat(F, 'sugestii', 'neobyte://app/pagini/strat.html?tip=sugestii#' + date, { x: rect.x, y: rect.y, w: rect.w, h });
  }
  return lista;
});
ipcMain.handle('sugestii-sel', (event, i) => {
  const F = Fde(event.sender);
  if (F && F.stratTip === 'sugestii' && F.strat) F.strat.webContents.executeJavaScript(`window.alege && window.alege(${i | 0})`).catch(() => {});
});
ipcMain.handle('sugestii-ascunde', (event) => { const F = Fde(event.sender); if (F && F.stratTip === 'sugestii') inchideStrat(F); });

// ================================================================ permisiuni pe site
// camera / microfon / notificari: se cer intr-o bula si se tin minte (nu in fereastra privata).
// Locatia e refuzata mereu: in Electron ar trece prin serviciul de localizare Google.
const PERM_INTREBATE = { media: 'perm_media', notifications: 'perm_notifications' };
let permisiuneInAsteptare = null;
function pregatesteSesiunea(ses, privat) {
  if (ses.__oi10) return;
  ses.__oi10 = true;
  ses.setSpellCheckerEnabled(false);   // corectorul Electron isi descarca dictionarele de la Google: oprit
  if (ses !== session.defaultSession) ses.protocol.handle('neobyte', protocolNeobyte);
  ses.setPermissionRequestHandler((wc, perm, cb, details) => {
    if (perm === 'fullscreen' || perm === 'clipboard-sanitized-write') return cb(true);
    if (!PERM_INTREBATE[perm]) return cb(false);
    const tab = tabPeWc.get(wc.id);
    let origin = '';
    try { origin = new URL(details.requestingUrl || wc.getURL()).origin; } catch { return cb(false); }
    if (!/^https?:/.test(origin)) return cb(false);
    const tinut = (profil.permisiuni[origin] || {})[perm];
    if (typeof tinut === 'boolean') return cb(tinut);
    if (!tab || permisiuneInAsteptare || tab.F.activ !== tab) return cb(false);
    permisiuneInAsteptare = { F: tab.F, origin, perm, cb, privat };
    const T = t();
    const text = String(T.perm_ask || '{site}: {perm}').replace('{site}', origin.replace(/^https?:\/\//, '')).replace('{perm}', T[PERM_INTREBATE[perm]] || perm);
    arataStrat(tab.F, 'permisiune', 'neobyte://app/pagini/strat.html?tip=permisiune#' + encodeURIComponent(JSON.stringify({ text })));
  });
  ses.setPermissionCheckHandler((wc, perm, origin) => {
    if (perm === 'fullscreen' || perm === 'clipboard-sanitized-write') return true;
    if (!PERM_INTREBATE[perm]) return false;
    return (profil.permisiuni[origin] || {})[perm] === true;
  });
  // martorul: cererile si cookie-urile fiecarei file
  ses.webRequest.onBeforeRequest((details, callback) => {
    try { const tab = tabPeWc.get(details.webContentsId); if (tab) tab.martor.cerere(details); } catch { /* martorul nu opreste pagina */ }
    callback({});
  });
  ses.cookies.on('changed', (_e, cookie, _cause, removed) => {
    if (removed) return;
    const dom = String(cookie.domain || '').replace(/^\./, '');
    const R = require('./oi-legal/martor-reguli.js');
    const baza = R.domeniuBaza(dom);
    for (const tab of tabPeWc.values()) if (tab.F.ses === ses && tab.martor.vede(baza)) tab.martor.cookie(cookie);
  });
  ses.on('will-download', (_e, item, wc) => descarcare(item, wc, privat));
}
function raspundePermisiune(F, da) {
  const p = permisiuneInAsteptare;
  permisiuneInAsteptare = null;
  if (F.strat && F.stratTip === 'permisiune') { F.stratTip = ''; inchideStrat(F); }
  if (!p) return;
  if (!p.privat) {
    profil.permisiuni[p.origin] = Object.assign(profil.permisiuni[p.origin] || {}, { [p.perm]: da });
    salveazaProfil();
  }
  p.cb(da);
}

// ================================================================ descarcari
// In dosarul ales in Settings (implicit ~/Descărcări) sau intreaba de fiecare data.
const descarcari = [];
let urmDl = 1;
function numeLiber(dosar, nume) {
  const ext = path.extname(nume), baza = path.basename(nume, ext);
  let p = path.join(dosar, nume), i = 1;
  while (fs.existsSync(p)) p = path.join(dosar, `${baza} (${i++})${ext}`);
  return p;
}
function descarcare(item, wc, privat) {
  const nume = (item.getFilename() || 'fichier').replace(/[\\/]+/g, '_');
  if (!profil.setari.dlIntreaba) {
    try { fs.mkdirSync(dosarDescarcari(), { recursive: true }); } catch { /* */ }
    item.setSavePath(numeLiber(dosarDescarcari(), nume));
  }
  const d = { id: urmDl++, nume, url: item.getURL(), stare: 'progressing', primit: 0, total: item.getTotalBytes(), cale: item.getSavePath(), t: Date.now(), item, privat };
  descarcari.unshift(d);
  const tab = wc && tabPeWc.get(wc.id);
  if (tab && /^http:/.test(item.getURL())) tab.martor.descarcareHttp();   // se noteaza, fara bula
  item.on('updated', (_e, stare) => {
    d.stare = stare === 'interrupted' ? 'interrupted' : 'progressing';
    d.primit = item.getReceivedBytes(); d.total = item.getTotalBytes(); d.cale = item.getSavePath() || d.cale;
    stareDescarcari();
  });
  item.once('done', (_e, stare) => {
    d.stare = stare; d.primit = item.getReceivedBytes(); d.cale = item.getSavePath() || d.cale;
    d.item = null;
    if (!privat && stare === 'completed') {
      profil.descarcari.unshift({ nume: d.nume, url: d.url, cale: d.cale, total: d.total, t: d.t });
      profil.descarcari = profil.descarcari.slice(0, 100);
      salveazaProfil();
    }
    stareDescarcari();
  });
  stareDescarcari();
  for (const F of ferestre) if (F.activ && F.activ.wc === wc) F.win.webContents.send('dl-nou', nume);
}
function stareDescarcari() {
  const active = descarcari.filter((d) => d.stare === 'progressing');
  const primit = active.reduce((s, d) => s + d.primit, 0), total = active.reduce((s, d) => s + (d.total || 0), 0);
  for (const F of ferestre) F.win.webContents.send('dl-state', { n: active.length, p: total ? primit / total : -1, total: descarcari.length });
}
function listaDescarcari() {
  const vazute = new Set(descarcari.map((d) => d.cale));
  const vechi = profil.descarcari.filter((x) => !vazute.has(x.cale)).map((x, i) => ({ id: -(i + 1), nume: x.nume, url: x.url, stare: 'completed', primit: x.total, total: x.total, cale: x.cale }));
  return [...descarcari.map(({ id, nume, url, stare, primit, total, cale }) => ({ id, nume, url, stare, primit, total, cale })), ...vechi];
}

// ================================================================ IPC de la rama (ui.html)
function Fui(event) { const F = Fde(event.sender); return F && event.sender === F.win.webContents ? F : null; }
ipcMain.handle('navigate', (e, input) => { const F = Fui(e); if (F && F.activ) { F.activ.wc.loadURL(normalizeAddress(input)).catch(() => {}); F.activ.wc.focus(); } });
ipcMain.handle('back', (e) => { const F = Fui(e); const wc = F && F.activ && F.activ.wc; if (wc && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); });
ipcMain.handle('forward', (e) => { const F = Fui(e); const wc = F && F.activ && F.activ.wc; if (wc && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); });
ipcMain.handle('reload', (e) => { const F = Fui(e); if (F && F.activ) (F.activ.wc.isLoading() ? F.activ.wc.stop() : F.activ.wc.reload()); });
ipcMain.handle('home', (e) => { const F = Fui(e); if (F && F.activ) F.activ.wc.loadURL(START_PAGE); });
ipcMain.handle('tab', (e, nume) => { const F = Fui(e); if (F && F.activ && PAGINI[nume]) F.activ.wc.loadURL(PAGINI[nume]); });
ipcMain.handle('tab-new', (e) => { const F = Fui(e); if (F) { filaNoua(F, START_PAGE); focusAdresa(F); } });
ipcMain.handle('tab-close', (e, id) => { const F = Fui(e); if (F) inchideFila(F, F.tabs.find((x) => x.id === id)); });
ipcMain.handle('tab-activate', (e, id) => { const F = Fui(e); if (F) activeaza(F, F.tabs.find((x) => x.id === id)); });
ipcMain.handle('tab-move', (e, id, index) => { const F = Fui(e); if (F) mutaFila(F, id, index); });
ipcMain.handle('downloads-open', (e) => { const F = Fui(e); if (F) deschideIntern(F, 'descarcari'); });
ipcMain.handle('ui-prefs', (e) => { const F = Fui(e); return { lang: profil.lang, langs: LIMBI, t: t(), versiune: VERSIUNE, privat: !!(F && F.privat) }; });
ipcMain.handle('set-lang', (e, lang) => {
  if (!Fui(e) || !LIMBI.includes(lang)) return false;
  schimbaLimba(lang);
  return true;
});
ipcMain.handle('add-current', (e) => {
  const F = Fui(e);
  if (!F || !F.activ) return false;
  const url = adresaBuna(F.activ.wc.getURL());
  if (!url) return false;
  if (!profil.tiles.some((d) => d.url === url)) {
    profil.tiles.push({ url, name: String(F.activ.wc.getTitle() || '').trim().slice(0, 40), icon: F.activ.favicon && F.activ.favicon.length < 300000 ? F.activ.favicon : '' });
    profil.tiles = curataDale(profil.tiles);
    salveazaProfil();
  }
  return true;
});
ipcMain.handle('legal-toggle', (e) => {
  const F = Fui(e);
  if (!F || !F.activ) return false;
  if (F.strat && ['grav', 'lista'].includes(F.stratTip)) { inchideStrat(F); return true; }
  arataStrat(F, 'lista', 'neobyte://app/oi-legal/web/bula.html?mod=lista&tab=' + F.activ.id);
  return true;
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

function schimbaLimba(lang) {
  profil.lang = lang;
  salveazaProfil();
  for (const F of ferestre) {
    F.win.webContents.send('lang', { lang, t: t() });
    if (F.strat) F.strat.webContents.reload();
    for (const x of F.tabs) if (x.wc.getURL().startsWith('neobyte:')) x.wc.reload();
  }
}

// ================================================================ O.I. Legal (baza de texte)
function legalStatus() {
  return new Promise((resolve, reject) => {
    execFile('python3', [path.join(__dirname, 'oi-legal', 'status.py')], { timeout: 5000, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      if (error) return reject(new Error('O.I. Legal indisponibil'));
      try { resolve(JSON.parse(stdout)); } catch { reject(new Error('Răspuns invalid de la O.I. Legal')); }
    });
  });
}
ipcMain.handle('legal-status', () => legalStatus());
ipcMain.handle('legal-query', async (_event, celex) => {
  if (typeof celex !== 'string' || !/^[0-9A-Z-]{5,40}$/.test(celex)) throw new Error('Identificator CELEX invalid');
  return new Promise((resolve, reject) => {
    execFile('python3', [path.join(__dirname, 'oi-legal', 'query_legal.py'), '--json', celex], { timeout: 5000, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      if (error) return reject(new Error('Interogare O.I. Legal esuata'));
      try { resolve(JSON.parse(stdout)); } catch { reject(new Error('Raspuns JSON invalid de la O.I. Legal')); }
    });
  });
});

function showSplash() {
  splashStartedAt = Date.now();
  splash = new BrowserWindow({
    width: 560, height: 340, frame: false, resizable: false, center: true, backgroundColor: '#140e0a',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  splash.loadFile('splash.html');
}

// ================================================================ protocolul neobyte://app/
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};
function servitPermis(rel) {
  if (rel === 'oi-search/search.html' || rel === 'oi-search/search.js') return true;
  if (rel === 'oi-prospect/prospect.html' || rel === 'oi-prospect/prospect.js') return true;   // date/ NU se serveste
  return /^(start|settings|oi-legal\/web|stil|pagini)\/[A-Za-z0-9._-]+$/.test(rel);
}

function tabPentruLegal(id) {
  for (const x of tabPeWc.values()) if (x.id === id) return x;
  return null;
}

async function apiRequest(url, request) {
  // Doar paginile browserului trimit acest antet; un site strain nu il poate pune (CORS).
  if (request.headers.get('x-neobyte-app') !== '1') return new Response('acces refuzat', { status: 403 });
  const ruta = url.pathname.slice('/api/'.length);
  const corp = async () => { try { return await request.json(); } catch { return {}; } };
  const G = request.method === 'GET', P = request.method === 'POST';
  if (G && ruta === 'prefs') {
    return Response.json({ lang: profil.lang, langs: LIMBI, t: t(), tiles: profil.tiles, reclama: profil.reclamaAscunsa ? null : reclama(), reclamaArata: !profil.reclamaAscunsa, versiune: VERSIUNE, setari: { ...profil.setari, dlDosar: dosarDescarcari() } });
  }
  if (P && ruta === 'reclama') { profil.reclamaAscunsa = !(await corp()).arata; salveazaProfil(); return Response.json({ ok: true, reclamaArata: !profil.reclamaAscunsa }); }
  if (P && ruta === 'tiles') {
    const d = curataDale((await corp()).tiles);
    if (!d) return Response.json({ ok: false }, { status: 400 });
    profil.tiles = d; salveazaProfil();
    return Response.json({ ok: true, tiles: d });
  }
  if (P && ruta === 'lang') {
    const { lang } = await corp();
    if (!LIMBI.includes(lang)) return Response.json({ ok: false }, { status: 400 });
    schimbaLimba(lang);
    return Response.json({ ok: true });
  }
  if (G && ruta === 'motoare') return Response.json({ motoare: motoare.lista() });
  if (P && ruta === 'motoare') {
    const { name, on } = await corp();
    if (typeof name !== 'string' || !motoare.schimba(name, !!on)) return Response.json({ ok: false }, { status: 400 });
    restartSearch();
    return Response.json({ ok: true, motoare: motoare.lista() });
  }
  if (G && ruta === 'legal') {
    const id = parseInt(url.searchParams.get('tab'), 10);
    let tab = tabPentruLegal(id);
    if (!tab && url.searchParams.get('ultima') === '1') {
      // fila O.I. Legal: ultima pagina web a filei curente, altfel a filei de dinainte
      const cand = [];
      for (const F of ferestre) if (F.activ) cand.push(F.activ);
      if (tabAnterior) cand.push(tabAnterior);
      for (const x of cand) { const r = x.martor.raport(profil.lang, true); if (r.url) return Response.json(r); }
      return Response.json({ url: '', nivel: 'verde', puncte: [] });
    }
    return Response.json(tab ? tab.martor.raport(profil.lang) : { url: '', nivel: 'verde', puncte: [] });
  }
  if (G && ruta === 'legal-db') {
    try { return Response.json({ ok: true, ...(await legalStatus()) }); } catch { return Response.json({ ok: false }); }
  }
  // --- v0.10: setari de browser
  if (P && ruta === 'setari') {
    const x = await corp();
    for (const k of ['restaurare', 'confirmInchidere', 'devtools', 'dlIntreaba']) if (typeof x[k] === 'boolean') profil.setari[k] = x[k];
    salveazaProfil();
    return Response.json({ ok: true, setari: { ...profil.setari, dlDosar: dosarDescarcari() } });
  }
  if (P && ruta === 'dosar-descarcari') {
    const F = [...ferestre].find((f) => f.win.isFocused()) || fereastraNormala();
    const r = await dialog.showOpenDialog(F ? F.win : undefined, { defaultPath: dosarDescarcari(), properties: ['openDirectory', 'createDirectory'] });
    if (!r.canceled && r.filePaths[0]) { profil.setari.dlDosar = r.filePaths[0]; salveazaProfil(); }
    return Response.json({ ok: true, dlDosar: dosarDescarcari() });
  }
  if (G && ruta === 'permisiuni') {
    const lista = [];
    for (const [origin, p] of Object.entries(profil.permisiuni)) for (const [perm, da] of Object.entries(p)) lista.push({ origin, perm, da, nume: t()[PERM_INTREBATE[perm]] || perm });
    return Response.json({ lista });
  }
  if (P && ruta === 'permisiune') {
    const { origin, perm, da, uita } = await corp();
    if (!profil.permisiuni[origin] || !PERM_INTREBATE[perm]) return Response.json({ ok: false }, { status: 400 });
    if (uita) delete profil.permisiuni[origin][perm]; else profil.permisiuni[origin][perm] = !!da;
    if (!Object.keys(profil.permisiuni[origin]).length) delete profil.permisiuni[origin];
    salveazaProfil();
    return Response.json({ ok: true });
  }
  // --- istoric
  if (G && ruta === 'istoric') return Response.json({ intrari: istoric.cauta(url.searchParams.get('q') || '', 500) });
  if (P && ruta === 'istoric-sterge') {
    const x = await corp();
    return Response.json({ ok: istoric.sterge({ id: typeof x.id === 'number' ? x.id : undefined, deLa: typeof x.deLa === 'number' ? x.deLa : undefined, tot: x.tot === true }) });
  }
  // --- descarcari
  if (G && ruta === 'descarcari') return Response.json({ lista: listaDescarcari() });
  if (P && ruta === 'descarcare') {
    const { id, act } = await corp();
    const d = listaDescarcari().find((x) => x.id === id);
    if (!d) return Response.json({ ok: false }, { status: 404 });
    const viu = descarcari.find((x) => x.id === id);
    if (act === 'cancel' && viu && viu.item) viu.item.cancel();
    if (act === 'open' && d.stare === 'completed' && d.cale) shell.openPath(d.cale);
    if (act === 'folder' && d.cale) shell.showItemInFolder(d.cale);
    return Response.json({ ok: true });
  }
  if (P && ruta === 'descarcari-goleste') {
    for (let i = descarcari.length - 1; i >= 0; i--) if (descarcari[i].stare !== 'progressing') descarcari.splice(i, 1);
    profil.descarcari = []; salveazaProfil(); stareDescarcari();
    return Response.json({ ok: true });
  }
  // --- sursa paginii (Ctrl+U)
  if (G && ruta === 'sursa') {
    const s = surse.get(parseInt(url.searchParams.get('id'), 10));
    return Response.json(s ? { ok: true, ...s } : { ok: false });
  }
  return new Response('Not found', { status: 404 });
}

async function protocolNeobyte(request) {
  const url = new URL(request.url);
  if (url.host !== 'app') return new Response('Not found', { status: 404 });
  if (url.pathname.startsWith('/api/')) return apiRequest(url, request);
  if (url.pathname === '/oi-search/api') return searchRequest(url, request);
  if (url.pathname.startsWith('/oi-prospect/api/')) return prospectRequest(url, request);
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file = path.normalize(path.join(__dirname, rel));
  const type = MIME[path.extname(file).toLowerCase()];
  if (!servitPermis(rel) || !type || !file.startsWith(__dirname + path.sep)) return new Response('Forbidden', { status: 403 });
  try {
    const stat = await fs.promises.stat(file);
    if (!stat.isFile()) return new Response('Not found', { status: 404 });
    const local = await net.fetch(pathToFileURL(file).toString());
    return new Response(local.body, {
      headers: { 'Content-Type': type, 'Content-Length': String(stat.size), 'Content-Security-Policy': "frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff' }
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

// ================================================================ pornire
app.whenReady().then(() => {
  incarcaProfil();
  istoric = require('./v010/istoric.js')(path.join(app.getPath('userData'), 'oi10-istoric.json'));
  protocol.handle('neobyte', protocolNeobyte);
  showSplash();
  const deschide = process.argv.find((a) => /^https?:\/\//.test(a));
  const s = profil.sesiune;
  if (deschide) creeazaFereastra({ urls: [deschide] });
  else if (profil.setari.restaurare && s && Array.isArray(s.urls) && s.urls.length) creeazaFereastra({ urls: s.urls.slice(0, 40), activ: s.activ | 0 });
  else creeazaFereastra();
  startSearch();
  if (process.env.OI09_TEST) {
    require(process.env.OI09_TEST)({
      get F() { return fereastraNormala(); }, ferestre, filaNoua, activeaza, inchideFila, creeazaFereastra, arataStrat, scurtatura,
      profil: () => profil, istoric: () => istoric, descarcari: () => listaDescarcari()
    });
  }
});
app.on('before-quit', () => { const F = fereastraNormala(); if (F) salveazaSesiunea(F); if (istoric) istoric.scrieAcum(); });

// ================================================================ NEOBYTE Search (SearXNG inclus)
// Porneste odata cu browserul, asculta doar pe 127.0.0.1 si se opreste la inchidere.
const OI_SEARCH_DIR = path.join(__dirname, 'oi-search');
const OI_SEARCH_PY = path.join(OI_SEARCH_DIR, 'venv', 'bin', 'python');
const OI_SEARCH_PORT = String(parseInt(process.env.OI09_SEARCH_PORT, 10) || 8888);
const OI_SEARCH_URL = 'http://127.0.0.1:' + OI_SEARCH_PORT;
// cheia secreta SearXNG: generata local la prima pornire, nu sta in cod
function pregatesteSettings(dir) {
    const settings = path.join(dir, 'settings.yml');
    const exemplu = path.join(dir, 'settings.example.yml');

    if (!fs.existsSync(settings) && fs.existsSync(exemplu)) {
        const data = fs.readFileSync(exemplu, 'utf8');
        fs.writeFileSync(settings, data);
    } else if (!fs.existsSync(settings)) {
        return false;
    }

    let content = fs.readFileSync(settings, 'utf8');
    const secretKeyMatch = content.match(/secret_key: "CHANGE_ME"/);
    if (secretKeyMatch) {
        const newKey = crypto.randomBytes(32).toString('hex');
        content = content.replace(/secret_key: "CHANGE_ME"/, `secret_key: "${newKey}"`);
        fs.writeFileSync(settings, content, { mode: 0o600 });
        fs.chmodSync(settings, 0o600);
    }
    return true;
}
pregatesteSettings(OI_SEARCH_DIR);
const motoare = require('./oi-search/motoare.js')(OI_SEARCH_DIR);
let searchProc = null;
let searchStarting = null;

async function searchAlive() {
  try {
    const reply = await fetch(OI_SEARCH_URL + '/healthz', { signal: AbortSignal.timeout(1500) });
    return reply.ok;
  } catch { return false; }
}

function startSearch() {
  if (searchStarting) return searchStarting;
  searchStarting = (async () => {
    if (await searchAlive()) return true;
    if (!fs.existsSync(OI_SEARCH_PY)) return false;
    if (!searchProc) {
      const log = fs.openSync(path.join(OI_SEARCH_DIR, 'searxng.log'), 'a');
      searchProc = spawn(OI_SEARCH_PY, ['-m', 'searx.webapp'], {
        cwd: OI_SEARCH_DIR,
        env: { ...process.env, SEARXNG_SETTINGS_PATH: path.join(OI_SEARCH_DIR, 'settings.yml'), SEARXNG_PORT: OI_SEARCH_PORT, SEARXNG_BIND_ADDRESS: '127.0.0.1' },
        stdio: ['ignore', log, log]
      });
      searchProc.on('exit', () => { searchProc = null; });
    }
    for (let i = 0; i < 40; i++) {
      if (await searchAlive()) return true;
      await new Promise((r) => setTimeout(r, 500));
    }
    return false;
  })().finally(() => { searchStarting = null; });
  return searchStarting;
}

function restartSearch() {
  const p = searchProc;
  if (!p) { startSearch(); return; }
  p.once('exit', () => { startSearch(); });
  p.kill();
}

async function searchRequest(url, request) {
  if (request.method !== 'GET' || (request.headers.get('x-neobyte-search') !== '1' && request.headers.get('x-neobyte-app') !== '1')) {
    return new Response('NEOBYTE Search: acces refuzat', { status: 403 });
  }
  const q = (url.searchParams.get('q') || '').trim().slice(0, 400);
  if (!q) return Response.json({ ok: false, error: t().search_hint }, { status: 400 });
  const page = Math.max(1, Math.min(10, parseInt(url.searchParams.get('p'), 10) || 1));
  try {
    if (!(await startSearch())) {
      return Response.json({ ok: false, error: t().search_down + ' (oi-search/searxng.log)' }, { status: 503 });
    }
    const reply = await fetch(OI_SEARCH_URL + '/search?' + new URLSearchParams({ q, format: 'json', pageno: String(page), categories: 'general,news,map' }),
      { headers: { 'X-Real-IP': '127.0.0.1' }, signal: AbortSignal.timeout(20000) });
    if (!reply.ok) return Response.json({ ok: false, error: 'SearXNG: ' + reply.status }, { status: 502 });
    const data = await reply.json();
    const results = (data.results || [])
      .filter((r) => /^https?:\/\//.test(r.url || ''))
      .slice(0, 30)
      .map((r) => ({
        title: String(r.title || r.url).slice(0, 300),
        url: r.url,
        content: String(r.content || '').slice(0, 600),
        engines: (r.engines || []).slice(0, 6).map(String)
      }));
    return Response.json({
      ok: true, q, page, results,
      suggestions: (data.suggestions || []).slice(0, 6).map(String),
      unresponsive: (data.unresponsive_engines || []).map((e) => String(e[0]))
    });
  } catch (error) {
    return Response.json({ ok: false, error: t().search_down + ' ' + error.message }, { status: 502 });
  }
}
app.on('will-quit', () => { if (searchProc) searchProc.kill(); });

// ================================================================ PROSPECT (neschimbat din v0.8)
const prospect = require('./oi-prospect/prospect-main.js')({
  startSearch,
  searchUrl: OI_SEARCH_URL,
  dataDir: path.join(__dirname, 'oi-prospect', 'date')
});
function prospectRequest(url, request) { return prospect.handle(url, request); }
