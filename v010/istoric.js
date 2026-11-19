// v0.10 · Istoricul de navigare: local, in profil (oi10-istoric.json). Nu pleaca nicaieri.
// Fereastra privata NU scrie aici.
'use strict';
const fs = require('node:fs');

const MAX = 20000;

module.exports = function istoric(fisier) {
  let lista = [];
  let urmId = 1;
  try {
    lista = JSON.parse(fs.readFileSync(fisier, 'utf8'));
    if (!Array.isArray(lista)) lista = [];
  } catch { lista = []; }
  for (const x of lista) if (x.id >= urmId) urmId = x.id + 1;

  let timer = null;
  function salveaza() {
    clearTimeout(timer);
    timer = setTimeout(scrieAcum, 1500);
  }
  function scrieAcum() {
    clearTimeout(timer);
    try {
      fs.writeFileSync(fisier + '.nou', JSON.stringify(lista), { mode: 0o600 });
      fs.renameSync(fisier + '.nou', fisier);
    } catch { /* fara istoric scris: browserul merge mai departe */ }
  }

  // o vizita noua; o reincarcare a aceleiasi adrese in mai putin de un minut doar actualizeaza ora
  function adauga(url, titlu) {
    const acum = Date.now();
    const ult = lista[lista.length - 1];
    if (ult && ult.url === url && acum - ult.t < 60000) { ult.t = acum; if (titlu) ult.titlu = titlu; salveaza(); return ult.id; }
    const x = { id: urmId++, url: String(url).slice(0, 2000), titlu: String(titlu || '').slice(0, 300), t: acum };
    lista.push(x);
    if (lista.length > MAX) lista.splice(0, lista.length - MAX);
    salveaza();
    return x.id;
  }

  function titlu(id, text) {
    for (let i = lista.length - 1; i >= 0 && i > lista.length - 200; i--) {
      if (lista[i].id === id) { lista[i].titlu = String(text || '').slice(0, 300); salveaza(); return; }
    }
  }

  function cauta(q, max = 500) {
    const s = String(q || '').trim().toLowerCase();
    const out = [];
    for (let i = lista.length - 1; i >= 0 && out.length < max; i--) {
      const x = lista[i];
      if (!s || x.url.toLowerCase().includes(s) || x.titlu.toLowerCase().includes(s)) out.push(x);
    }
    return out;
  }

  // propuneri pentru bara de adresa: adrese distincte, cele mai vizitate si mai noi primele
  function propuneri(q, max = 6) {
    const s = String(q || '').trim().toLowerCase();
    if (!s) return [];
    const scor = new Map();
    const acum = Date.now();
    for (let i = lista.length - 1; i >= 0 && i > lista.length - 5000; i--) {
      const x = lista[i];
      const fara = x.url.replace(/^https?:\/\/(www\.)?/, '').toLowerCase();
      if (!fara.includes(s) && !x.titlu.toLowerCase().includes(s)) continue;
      const v = scor.get(x.url) || { url: x.url, titlu: x.titlu, scor: 0 };
      v.scor += 1 + Math.max(0, 7 - (acum - x.t) / 86400000);   // vizitele recente cantaresc mai mult
      if (fara.startsWith(s)) v.scor += 5;
      if (!v.titlu && x.titlu) v.titlu = x.titlu;
      scor.set(x.url, v);
    }
    return [...scor.values()].sort((a, b) => b.scor - a.scor).slice(0, max).map(({ url, titlu }) => ({ url, titlu }));
  }

  function sterge({ id, deLa, tot }) {
    if (tot) lista = [];
    else if (typeof deLa === 'number') lista = lista.filter((x) => x.t < deLa);
    else if (typeof id === 'number') lista = lista.filter((x) => x.id !== id);
    else return false;
    scrieAcum();
    return true;
  }

  return { adauga, titlu, cauta, propuneri, sterge, scrieAcum };
};
