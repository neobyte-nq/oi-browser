// v0.9 · Martorul O.I. Legal — fara AI, doar reguli.
// Primeste de la browser cererile si cookie-urile paginii curente, le numara IN MEMORIE
// si spune ce e de semnalat. Nu blocheaza nimic, nu trimite nimic, nu tine istoric.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const R = require('./martor-reguli.js');

// v0.10: lista de trackere se citeste O SINGURA DATA si e folosita de martorul fiecarei file.
const BAZE = new Map();
function baza(dir) {
  if (BAZE.has(dir)) return BAZE.get(dir);
  const citeste = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const reguli = citeste('reguli.json');
  const articole = citeste('articole.json');
  // Doar la teste: reguli in plus (firme / amprentare pe nume *.test).
  if (process.env.OI09_REGULI_TEST) {
    const x = JSON.parse(fs.readFileSync(process.env.OI09_REGULI_TEST, 'utf8'));
    Object.assign(reguli.firme_non_ue, x.firme_non_ue || {});
    reguli.amprentare_invaziva = [...(reguli.amprentare_invaziva || []), ...(x.amprentare_invaziva || [])];
  }
  // fisa-002: lista EasyPrivacy (licenta GPLv3 / CC BY-SA), doar regulile de domeniu ||domeniu^
  const ep = R.construiesteIndexEasyPrivacy(fs.readFileSync(path.join(dir, 'trackere', 'easyprivacy.txt'), 'utf8'), reguli.firme_non_ue || {});
  const index = ep.index;
  // Doar la teste: o lista inventata de "trackere" pe nume *.test, in acelasi format.
  if (process.env.OI09_TRACKERE_TEST) {
    for (const [k, v] of R.construiesteIndexEasyPrivacy(fs.readFileSync(process.env.OI09_TRACKERE_TEST, 'utf8'), reguli.firme_non_ue || {}).index) index.set(k, v);
  }
  // amprentare: lista scrisa de atelier in reguli.json (EasyPrivacy nu are categorie separata)
  for (const d of reguli.amprentare_invaziva || []) index.set(d, { cat: 'FingerprintingInvasive', firma: '' });
  for (const d of reguli.amprentare_generala || []) if (!index.has(d)) index.set(d, { cat: 'FingerprintingGeneral', firma: '' });
  // firmele mari din afara UE: orice domeniu al lor (si subdomeniile)
  const firmaDomenii = new Map();
  for (const [firma, lista] of Object.entries(reguli.firme_non_ue || {})) for (const d of lista) firmaDomenii.set(d, firma);
  const firmaDe = (host) => {
    const parti = host.split('.');
    for (let i = 0; i <= parti.length - 2; i++) { const f = firmaDomenii.get(parti.slice(i).join('.')); if (f) return f; }
    return '';
  };
  const catTracker = new Set(reguli.categorii_tracker || []);
  const b = { reguli, articole, index, catTracker, firmaDe };
  BAZE.set(dir, b);
  return b;
}

module.exports = function creeazaMartor({ dir, laSchimbare }) {
  const { reguli, articole, index, catTracker, firmaDe } = baza(dir);

  let p = null;        // pagina web curenta
  let ultima = null;   // ultima pagina web, pentru fila O.I. Legal (doar in memorie)

  function stareGoala() {
    return {
      terti: new Set(), cookieTerte: new Set(), trackereInainte: new Set(), trackereDupa: new Set(),
      cookieTrackerInainte: 0, platformeNonUe: 0, amprentareInvaziva: new Set(), amprentareGenerala: new Set(),
      continutMixt: 0, formularHttpParola: false, formularHttpDate: false
    };
  }

  function pornestePagina(url) {
    let u = null;
    try { u = new URL(url); } catch { /* */ }
    if (!u || !['http:', 'https:'].includes(u.protocol)) { if (p) ultima = p; p = null; laSchimbare(); return; }
    p = { url: u.href, baza: R.domeniuBaza(u.hostname), https: u.protocol === 'https:', click: false, cookieVazut: new Set(), cereri: new Set(), firme: new Map(), stare: stareGoala() };
    laSchimbare();
  }

  function cerere(d) {
    if (d.resourceType === 'mainFrame') { pornestePagina(d.url); return; }
    if (!p) return;
    // o cerere redirectionata (ex. http -> https la site-urile HSTS) se numara o singura data
    if (d.id !== undefined) { if (p.cereri.has(d.id)) return; p.cereri.add(d.id); }
    let u;
    try { u = new URL(d.url); } catch { return; }
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol)) return;
    const s = p.stare;
    const baza = R.domeniuBaza(u.hostname);
    if (p.https && (u.protocol === 'http:' || u.protocol === 'ws:')) s.continutMixt++;
    if (baza === p.baza) return;
    s.terti.add(baza);
    const firma = firmaDe(u.hostname);
    if (firma) { s.platformeNonUe++; p.firme.set(firma, (p.firme.get(firma) || 0) + 1); }
    const tr = R.cautaTracker(index, u.hostname);
    if (tr && catTracker.has(tr.cat)) {
      if (!p.click) s.trackereInainte.add(tr.domeniu);
      else if (!s.trackereInainte.has(tr.domeniu)) s.trackereDupa.add(tr.domeniu);
      if (tr.cat === 'FingerprintingInvasive') s.amprentareInvaziva.add(tr.domeniu);
      if (tr.cat === 'FingerprintingGeneral') s.amprentareGenerala.add(tr.domeniu);
    }
    laSchimbare();
  }

  function cookie(c) {
    if (!p) return;
    const dom = String(c.domain || '').replace(/^\./, '');
    if (!dom || R.domeniuBaza(dom) === p.baza) return;
    const cheie = dom + '|' + c.name;
    p.stare.cookieTerte.add(cheie);
    const tr = R.cautaTracker(index, dom);
    if (tr && catTracker.has(tr.cat) && !p.click && !p.cookieVazut.has(cheie)) {
      p.cookieVazut.add(cheie);
      p.stare.cookieTrackerInainte++;
    }
    laSchimbare();
  }

  function vede(baza) { return !!(p && p.stare.terti.has(baza)); }

  // fisa-003: descarcare prin http (necriptata) — se noteaza, fara bula
  function descarcareHttp() { if (p) { p.stare.descarcariHttp = (p.stare.descarcariHttp || 0) + 1; laSchimbare(); } }

  function click() { if (p && !p.click) p.click = true; }

  function formular(r) {
    if (!p || !r) return;
    const s = p.stare;
    const inainte = s.formularHttpParola + ':' + s.formularHttpDate;
    s.formularHttpParola = s.formularHttpParola || !!r.parola;
    s.formularHttpDate = s.formularHttpDate || !!r.date;
    if (inainte !== s.formularHttpParola + ':' + s.formularHttpDate) laSchimbare();
  }

  function raport(lang, oriUltima) {
    return raportPentru(lang, curent() || (oriUltima ? ultima : null));
  }
  function curent() { return p; }

  function raportPentru(lang, p) {
    if (!p) return { url: '', nivel: 'verde', puncte: [], firme: [] };
    const ev = R.evalueaza(p.stare, reguli);
    const puncte = ev.puncte.map((x) => {
      const a = articole[x.id] || {};
      const txt = a[lang] || a.fr || {};
      const pune = (v) => String(v || '').replace(/\{n\}/g, String(x.n));
      return { id: x.id, nivel: x.nivel, n: x.n, articol: a.articol || '', titlu: pune(txt.titlu), text: pune(txt.text), recomandare: pune(txt.recomandare) };
    });
    return {
      url: p.url, nivel: ev.nivel, puncte,
      firme: [...p.firme.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([firma, n]) => ({ firma, n })),
      terti: [...p.stare.terti].slice(0, 40)
    };
  }

  return { cerere, cookie, click, formular, raport, pornestePagina, vede, descarcareHttp };
};
