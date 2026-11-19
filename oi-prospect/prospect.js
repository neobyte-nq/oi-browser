// NEOBYTE O.I. Browser v0.8 · PROSPECT — pagina.
// Vorbeste doar cu /oi-prospect/api/ (procesul principal). Nu are acces la parola emailului.
'use strict';

const $ = (id) => document.getElementById(id);
const H = { 'X-Neobyte-Prospect': '1' };
const HJ = { ...H, 'Content-Type': 'application/json' };
const params = new URLSearchParams(location.search);
const state = { q: (params.get('q') || '').trim(), page: 1, sentToday: 0, limit: 20, smtpReady: false, from: '' };

const api = (route, body) => fetch('/oi-prospect/api/' + route,
  body ? { method: 'POST', headers: HJ, body: JSON.stringify(body) } : { headers: H })
  .then((r) => r.json()).catch(() => ({ ok: false, error: 'O.I. nu răspunde.' }));

const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString('ro-RO'); } catch { return iso; } };
const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
const free = () => Math.max(0, state.limit - state.sentToday);
const checked = () => [...document.querySelectorAll('.em input:checked')].map((c) => c.value);

function updateBar() {
  const n = checked().length;
  $('count').textContent = `Selectate: ${n} / ${free()}  ·  trimise azi: ${state.sentToday} / ${state.limit}` +
    (state.smtpReady ? '' : '  ·  ⚠ parola emailului nu e setată');
  $('send').disabled = n === 0 || !state.smtpReady;
  const full = n >= free();
  document.querySelectorAll('.em input').forEach((c) => { if (!c.checked) c.disabled = full; });
}

function emailLine(e) {
  const line = document.createElement('div'); line.className = 'em';
  if (e.state === 'new') {
    const box = document.createElement('input'); box.type = 'checkbox'; box.value = e.email; box.onchange = updateBar;
    const lab = document.createElement('span'); lab.textContent = e.email;
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '⛔ nu dorește';
    x.title = 'Marchează: nu mai trimite niciodată la această adresă';
    x.onclick = async () => { const r = await api('unsub', { email: e.email }); if (r.ok) { line.replaceWith(emailLine({ ...e, state: 'unsub' })); updateBar(); } };
    line.append(box, lab, x);
  } else {
    const lab = document.createElement('span'); lab.textContent = e.email;
    const tag = document.createElement('span');
    tag.className = 'tag ' + e.state;
    tag.textContent = e.state === 'sent' ? '✓ trimis ' + fmtDate(e.sent) : '⛔ nu dorește';
    line.append(tag, lab);
  }
  return line;
}

function render(rows) {
  const box = $('list');
  for (const r of rows) {
    const url = safeUrl(r.url); if (!url) continue;
    const div = document.createElement('div'); div.className = 'r';
    const a = document.createElement('a'); a.href = url; a.textContent = r.firma || r.title;
    const u = document.createElement('div'); u.className = 'u'; u.textContent = url;
    const c = document.createElement('div'); c.className = 'c'; c.textContent = r.content || '';
    div.append(a, u, c);
    if (r.phones.length) { const p = document.createElement('div'); p.className = 'ph'; p.textContent = '☎ ' + r.phones.join('  ·  '); div.append(p); }
    if (r.emails.length) r.emails.forEach((e) => div.append(emailLine(e)));
    else { const n = document.createElement('div'); n.className = 'none'; n.textContent = r.reachable ? 'Niciun email public găsit pe site.' : 'Site-ul nu a putut fi citit.'; div.append(n); }
    box.appendChild(div);
  }
  updateBar();
}

async function status() {
  const s = await api('status');
  if (s.ok) Object.assign(state, { sentToday: s.sentToday, limit: s.limit, smtpReady: s.smtpReady, from: s.from });
  return s;
}

async function search(page) {
  if (!state.q) return;
  $('status').textContent = 'Caut și citesc site-urile găsite… (poate dura până la un minut)';
  $('more').style.display = 'none';
  const data = await api('search?' + new URLSearchParams({ q: state.q, p: String(page) }));
  if (!data.ok) { $('status').textContent = data.error || 'Căutare nereușită.'; return; }
  state.page = page; state.sentToday = data.sentToday; state.limit = data.limit;
  render(data.rows);
  const total = document.querySelectorAll('.em').length;
  $('status').textContent = `${document.querySelectorAll('.r').length} site-uri · ${total} emailuri pentru „${state.q}”. ` +
    'Trimite doar la adrese de firmă (RGPD).';
  if (data.rows.length) $('more').style.display = 'inline-block';
}

// ---------- mesajul ----------
async function openEdit() {
  const m = await api('message');
  if (!m.ok) return alert(m.error);
  $('subj').value = m.subject; $('body').value = m.body;
  $('m-edit').style.display = 'flex';
}
$('edit').onclick = openEdit;
$('edit-cancel').onclick = () => { $('m-edit').style.display = 'none'; };
$('edit-save').onclick = async () => {
  const r = await api('message', { subject: $('subj').value, body: $('body').value });
  if (!r.ok) return alert(r.error);
  $('m-edit').style.display = 'none';
};

// ---------- trimiterea ----------
$('send').onclick = async () => {
  const list = checked(); if (!list.length) return;
  const p = await api('preview', { email: list[0] });
  if (!p.ok) return alert(p.error);
  $('send-title').textContent = `Previzualizare · ${list.length} emailuri`;
  $('send-from').textContent = `De la: ${state.from}  ·  exemplu pentru ${list[0]}`;
  $('send-preview').textContent = 'Subiect: ' + p.subject + '\n\n' + p.body;
  $('send-to').textContent = 'Către: ' + list.join(', ');
  $('send-ok').disabled = false;
  $('m-send').style.display = 'flex';
};
$('send-cancel').onclick = () => { $('m-send').style.display = 'none'; };
$('send-ok').onclick = async () => {
  const list = checked();
  $('send-ok').disabled = true;
  const r = await api('send', { emails: list });
  if (!r.ok) { $('send-to').textContent = '⚠ ' + r.error; return; }
  $('send-cancel').disabled = true;
  const timer = setInterval(async () => {
    const s = await status();
    const j = s.job || {};
    $('send-to').textContent = `Trimit… ${j.done || 0} / ${j.total || r.queued}  ·  reușite: ${j.ok || 0}` + (j.current ? `  ·  acum: ${j.current}` : '') +
      ((j.errors || []).length ? '\n⚠ ' + j.errors.join('\n⚠ ') : '');
    if (!j.running) {
      clearInterval(timer);
      $('send-cancel').disabled = false;
      $('send-to').textContent += '\nGata. Închide fereastra; lista se reîmprospătează.';
      $('send-cancel').onclick = () => location.reload();
    }
  }, 1500);
};

$('f').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (q) location.search = new URLSearchParams({ q }).toString();
});
$('more').onclick = () => search(state.page + 1);

$('q').value = state.q;
status().then(() => {
  updateBar();
  if (state.q) { document.title = state.q + ' — NEOBYTE Prospect'; search(1); } else $('q').focus();
});
