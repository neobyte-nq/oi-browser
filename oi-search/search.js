// NEOBYTE Search (v0.9) — pagina de rezultate a O.I. Browser. FARA AI.
// Intrebarea merge la SearXNG-ul inclus in browser (doar pe acest calculator),
// care intreaba motoarele alese in Settings › Recherche. Sub fiecare rezultat: motorul care l-a gasit.
'use strict';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const state = { q: (params.get('q') || '').trim(), page: 1, results: [] };
let T = {};
const f = (s, v) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (k in v ? v[k] : ''));

function safeUrl(u) {
  try { const x = new URL(u); return ['http:', 'https:'].includes(x.protocol) ? x.href : null; } catch { return null; }
}

function render(list, start) {
  const box = $('list');
  list.forEach((r, i) => {
    const url = safeUrl(r.url);
    if (!url) return;
    const div = document.createElement('div');
    div.className = 'r';
    const n = document.createElement('span'); n.className = 'n'; n.textContent = `[${start + i + 1}]`;
    const a = document.createElement('a'); a.href = url; a.textContent = r.title || url;
    const u = document.createElement('div'); u.className = 'u'; u.textContent = url;
    const c = document.createElement('div'); c.className = 'c'; c.textContent = r.content || '';
    const e = document.createElement('div'); e.className = 'e'; e.textContent = (T.search_found_by || '') + ' : ' + (r.engines || []).join(' · ');
    div.append(n, a, u, c, e);
    box.appendChild(div);
  });
}

async function search(page) {
  if (!state.q) return;
  $('status').textContent = T.search_wait;
  $('more').style.display = 'none';
  let data;
  try {
    const reply = await fetch('/oi-search/api?' + new URLSearchParams({ q: state.q, p: String(page) }),
      { headers: { 'X-Neobyte-App': '1' } });
    data = await reply.json();
  } catch {
    data = { ok: false, error: T.search_down };
  }
  if (!data.ok) { $('status').textContent = data.error || T.search_down; return; }

  state.page = page;
  const start = state.results.length;
  state.results.push(...data.results);
  render(data.results, start);

  if (page === 1) {
    const sug = $('sug');
    sug.replaceChildren();
    for (const s of data.suggestions || []) {
      const b = document.createElement('button');
      b.textContent = s;
      b.onclick = () => go(s);
      sug.appendChild(b);
    }
  }
  const off = (data.unresponsive || []).length ? ' · ' + f(T.search_unresp, { list: data.unresponsive.join(', ') }) : '';
  const v = { n: state.results.length, q: state.q };
  $('status').textContent = (state.results.length ? f(T.search_count, v) : f(T.search_none, v)) + off;
  if (data.results.length) $('more').style.display = 'inline-block';
}

function go(q) {
  const next = new URLSearchParams({ q: q.trim() });
  if (q.trim()) location.search = next.toString();
}

$('f').addEventListener('submit', (e) => { e.preventDefault(); go($('q').value); });
$('more').onclick = () => search(state.page + 1);

fetch('/api/prefs', { headers: { 'X-Neobyte-App': '1' } }).then((r) => r.json()).catch(() => ({ t: {} })).then((p) => {
  T = p.t || {};
  if (p.lang) document.documentElement.lang = p.lang;
  for (const el of document.querySelectorAll('[data-t]')) if (T[el.dataset.t]) el.textContent = T[el.dataset.t];
  for (const el of document.querySelectorAll('[data-tp]')) el.placeholder = T[el.dataset.tp] || '';
  $('q').value = state.q;
  if (state.q) { document.title = state.q + ' — NEOBYTE Search'; search(1); } else $('q').focus();
});
