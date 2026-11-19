// v0.10 · Pagina Istoric. Scrisa de modelul local al atelierului (ministral-3:8b), corectata de Claude.
'use strict';

async function api(cale, date) {
  const headers = { 'X-Neobyte-App': '1' };
  if (date) {
    headers['Content-Type'] = 'application/json';
    return fetch(`/api${cale}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(date)
    }).then((r) => r.json());   // corectat: intoarce JSON, nu raspunsul brut
  }
  return fetch(`/api${cale}`, { headers }).then((r) => r.json());
}

let t, lang;

async function loadPrefs() {
  const { lang: currentLang, t: translations } = await api('/prefs');
  lang = currentLang;
  document.documentElement.lang = lang;
  t = translations;
  // corectat: textele paginii (data-t / data-tp)
  document.querySelectorAll('[data-t]').forEach((el) => { if (t[el.dataset.t]) el.textContent = t[el.dataset.t]; });
  document.querySelectorAll('[data-tp]').forEach((el) => { el.placeholder = t[el.dataset.tp] || ''; });
  loadHistory();
}

async function loadHistory(q = '') {
  const query = q ? `?q=${encodeURIComponent(q)}` : '';
  const { intrari } = await api(`/istoric${query}`);
  renderHistory(intrari);
}

function renderHistory(intrari) {
  const list = document.getElementById('list');
  const empty = document.getElementById('empty');

  if (!intrari.length) {
    list.replaceChildren();
    empty.textContent = t.hist_empty;
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  const grouped = {};
  intrari.forEach(entry => {
    const date = new Date(entry.t);
    const dateKey = date.toLocaleDateString(lang);
    if (!grouped[dateKey]) grouped[dateKey] = [];
    grouped[dateKey].push(entry);
  });

  list.replaceChildren();
  for (const [date, entries] of Object.entries(grouped)) {
    const header = document.createElement('h3');
    if (date === new Date().toLocaleDateString(lang)) {
      header.textContent = t.hist_today;
    } else if (date === new Date(Date.now() - 86400000).toLocaleDateString(lang)) {
      header.textContent = t.hist_yesterday;
    } else {
      header.textContent = date;
    }
    list.appendChild(header);

    entries.forEach(entry => {
      const entryDiv = document.createElement('div');
      entryDiv.className = 'h';

      const timeSpan = document.createElement('span');
      timeSpan.className = 'ora';
      timeSpan.textContent = new Date(entry.t).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
      entryDiv.appendChild(timeSpan);

      // corectat: doar adresele http(s) primesc link
      const link = document.createElement(/^https?:\/\//.test(entry.url) ? 'a' : 'span');
      if (link.tagName === 'A') link.href = entry.url;
      link.textContent = entry.titlu || entry.url;
      entryDiv.appendChild(link);

      const hostSpan = document.createElement('span');
      hostSpan.className = 'u';
      try { hostSpan.textContent = new URL(entry.url).hostname.replace(/^www\./, ''); } catch { hostSpan.textContent = ''; }   // corectat: doar host-ul
      entryDiv.appendChild(hostSpan);

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'x';
      deleteBtn.title = t.hist_del_one;
      deleteBtn.addEventListener('click', () => deleteEntry(entry.id));
      deleteBtn.textContent = '✕';
      entryDiv.appendChild(deleteBtn);

      list.appendChild(entryDiv);
    });
  }
}

async function deleteEntry(id) {
  await api('/istoric-sterge', { id });
  loadHistory(document.getElementById('q').value);   // corectat: pastreaza cautarea
}

async function deleteByTime(ms) {
  await api('/istoric-sterge', { deLa: ms });
  loadHistory(document.getElementById('q').value);
}

loadPrefs();

document.getElementById('q').addEventListener('input', () => {
  clearTimeout(document.getElementById('q')._timer);
  document.getElementById('q')._timer = setTimeout(() => {
    loadHistory(document.getElementById('q').value);
  }, 250);
});

document.getElementById('del-hour').addEventListener('click', () => {
  deleteByTime(Date.now() - 3600000);
});

document.getElementById('del-day').addEventListener('click', () => {
  deleteByTime(Date.now() - 86400000);
});

document.getElementById('del-all').addEventListener('click', () => {
  api('/istoric-sterge', { tot: true }).then(() => loadHistory());   // corectat: reincarca lista
});
