// v0.9 · Motoarele NEOBYTE Search: lista e in motoare.json (pornit/oprit),
// iar settings.yml (citit de SearXNG) se rescrie din ea la fiecare schimbare.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const MARCAJ = '# --- motoare v0.9 (generat din motoare.json, nu schimba de mana) ---';

module.exports = function motoare(dir) {
  const fisier = path.join(dir, 'motoare.json');
  const settings = path.join(dir, 'settings.yml');

  function citeste() {
    return JSON.parse(fs.readFileSync(fisier, 'utf8'));
  }

  function lista() {
    return citeste().motoare.map(({ name, label, grup, on }) => ({ name, label, grup, on: !!on }));
  }

  // YAML scris de mana: doar siruri simple intre ghilimele, numere si true/false.
  const val = (v) => typeof v === 'string' ? JSON.stringify(v) : String(v);

  function scrieSettings() {
    const m = citeste().motoare;
    let baza = fs.readFileSync(settings, 'utf8');
    const i = baza.indexOf(MARCAJ);
    if (i >= 0) baza = baza.slice(0, i);
    // vechiul "use_default_settings: true" devine bloc cu keep_only
    baza = baza.replace(/^use_default_settings:.*$/m, 'use_default_settings: true   # vezi blocul generat de jos');
    // Wikipedia, Wikidata si OpenStreetMap cer o adresa de contact (regula lor pentru roboti)
    if (!/^\s+contact_url:/m.test(baza)) baza = baza.replace(/^general:\n/m, 'general:\n  contact_url: "https://www.neobyte.fr"\n');
    const rand = [MARCAJ, ''];
    // ramane DOAR ce e in lista; restul motoarelor SearXNG (Bing Images, Google News...) dispar
    rand.push('use_default_settings:', '  engines:', '    keep_only:');
    for (const e of m) rand.push('      - ' + val(e.name));
    rand.push('', 'engines:');
    for (const e of m) {
      rand.push('  - name: ' + val(e.name), '    disabled: ' + (!e.on));
      for (const [k, v] of Object.entries(e.extra || {})) rand.push('    ' + k + ': ' + val(v));
    }
    // a doua cheie use_default_settings o inlocuieste pe prima la citire, deci o scoatem pe prima
    baza = baza.replace(/^use_default_settings: true {3}# vezi blocul generat de jos\n/m, '');
    fs.writeFileSync(settings + '.nou', baza.trimEnd() + '\n\n' + rand.join('\n') + '\n', { mode: 0o600 });
    fs.renameSync(settings + '.nou', settings);
  }

  function schimba(name, on) {
    const date = citeste();
    const e = date.motoare.find((x) => x.name === name);
    if (!e) return false;
    e.on = !!on;
    fs.writeFileSync(fisier + '.nou', JSON.stringify(date, null, 2) + '\n');
    fs.renameSync(fisier + '.nou', fisier);
    scrieSettings();
    return true;
  }

  return { lista, schimba, scrieSettings };
};
