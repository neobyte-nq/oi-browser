// v0.10 · Ctrl+U: sursa paginii, ca text (nimic nu se executa).
'use strict';
const H = { headers: { 'X-Neobyte-App': '1' } };
(async () => {
  const p = await fetch('/api/prefs', H).then((r) => r.json());
  document.documentElement.lang = p.lang;
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = p.t[e.dataset.t] || ''; });
  const id = new URLSearchParams(location.search).get('id');
  const s = await fetch('/api/sursa?id=' + encodeURIComponent(id), H).then((r) => r.json());
  document.getElementById('u').textContent = s.ok ? s.url : '—';
  document.getElementById('s').textContent = s.ok ? s.text : '';
  if (s.ok) document.title = 'view-source: ' + s.url;
})();
