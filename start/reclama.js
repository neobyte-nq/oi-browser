// v0.9 · Placa de alama Neobyte de pe Start: o RECOMANDARE, nu o impunere (fisa-002).
// Text + imagine locale (start/reclama.json). Fara urmarire, fara numaratoare de afisari sau click-uri.
// × "Masquer" o ascunde si se tine minte; se readuce din Settings.
'use strict';
const H = { 'X-Neobyte-App': '1' };
fetch('/api/prefs', { headers: H }).then((r) => r.json()).then((p) => {
  const r = p.reclama;
  if (!r) return;                       // ascunsa de utilizator
  const T = p.t || {};
  const a = document.getElementById('ad');
  a.href = r.link;
  document.getElementById('ad-titlu').textContent = r.titlu || 'NEOBYTE';
  document.getElementById('ad-pref').textContent = T.ad_prefix || '';
  document.getElementById('ad-text').textContent = r.text || '';
  document.getElementById('ad-btn').textContent = r.buton || 'neobyte.fr →';
  const x = document.getElementById('ad-x');
  x.title = T.ad_hide || '×';
  x.setAttribute('aria-label', T.ad_hide || '×');
  x.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    a.hidden = true;
    fetch('/api/reclama', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ arata: false }) }).catch(() => {});
  });
  const img = document.getElementById('ad-img');
  if (r.imagine && /^[A-Za-z0-9._-]+$/.test(r.imagine)) img.src = r.imagine; else img.remove();
  a.hidden = false;
}).catch(() => {});
