// NEOBYTE O.I. Browser v0.8 · PROSPECT (ruleaza in procesul principal, nu in pagina).
// 1. Cauta domeniul de interes prin SearXNG-ul inclus in browser.
// 2. Citeste fiecare site gasit (+ pagina de contact / mentions legales) si scoate emailuri si telefoane.
// 3. Tine evidenta in date/contacte.json: cine a primit deja mesaj, cine nu mai doreste.
// 4. Trimite mesajul unic prin SMTP LWS (mail.neobyte.fr:465, SSL), maxim LIMITA_ZI pe zi, unul la cateva secunde.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const tls = require('node:tls');
const crypto = require('node:crypto');

const LIMITA_ZI = 20;            // emailuri pe zi, in total
const PAUZA_MS = 6000;           // pauza intre doua emailuri
const SITE_CACHE_ZILE = 30;      // un site citit nu se mai citeste 30 de zile
const MAX_HTML = 1500000;        // cat citim maxim dintr-o pagina

const SKIP_HOSTS = /(^|\.)(facebook|instagram|linkedin|twitter|x|youtube|tiktok|pinterest|wikipedia|wikimedia|google|bing|yahoo|amazon|tripadvisor|booking|airbnb|apple|microsoft|reddit|leboncoin|indeed|pagesjaunes|societe|pappers|infogreffe|mappy|waze|yelp|duckduckgo|qwant|brave)\.[a-z.]+$/i;
const CONTACT_LINK = /contact|nous-joindre|nous-contacter|mentions|legal|a-propos|apropos|qui-sommes|about|impressum|infos-pratiques/i;
const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi;
const EMAIL_ONE = /^[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}$/i;
const PHONE_RE = /(?:\+33\s?\(?0?\)?\s?|\b0)[1-9](?:[\s.\-]?\d{2}){4}\b/g;
const BAD_EMAIL = /\.(png|jpe?g|gif|webp|svg|css|js)$|@(example\.|domain\.|domaine\.|email\.com$|exemple\.|sentry|wixpress\.com|.*\.wix\.com|yourdomain|votredomaine|mysite)|^(no-?reply|noreply|donotreply|ne-pas-repondre)@/i;

// Mesajul unic de pornire (se poate schimba din pagina PROSPECT, butonul „✎ Mesaj”).
const DEFAULT_MSG = {
  subject: 'Un Wi-Fi local pour vos clients — WiHub by Neobyte',
  body: [
    'Bonjour {firma},',
    '',
    "Je vous écris de la part de Neobyte Construction FR, à Toulouse.",
    '',
    "Je vous présente WiHub : un petit kiosque Wi-Fi que l'on installe dans votre établissement. " +
    "Vos clients s'y connectent comme au Wi-Fi d'un hôtel et arrivent directement sur votre page : " +
    'informations, services, menu ou actualités — sans créer de compte ni donner leur adresse email.',
    '',
    "L'utilisation sur place est gratuite et illimitée. Un abonnement optionnel ajoute l'accès depuis internet et une adresse web dédiée.",
    '',
    "Seriez-vous d'accord pour une démonstration de 15 minutes, sans engagement ?",
    '',
    'Bien cordialement,',
    "L'équipe Neobyte",
    'Neobyte Construction FR — Toulouse',
    'office@neobyte.fr · www.neobyte.fr'
  ].join('\n')
};

module.exports = function createProspect({ startSearch, searchUrl, dataDir }) {
  const DB_FILE = path.join(dataDir, 'contacte.json');
  const MSG_FILE = path.join(dataDir, 'mesaj.json');
  const SMTP_FILE = path.join(dataDir, 'smtp.json');
  const LOG_FILE = path.join(dataDir, 'jurnal-trimiteri.log');
  let job = { running: false, total: 0, done: 0, ok: 0, errors: [], current: '' };

  // ---------- date locale ----------
  function readJson(file, fallback) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
  }
  function writeJson(file, data) {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
    fs.renameSync(tmp, file);
  }
  function loadDb() {
    const db = readJson(DB_FILE, {});
    db.contacts = db.contacts || {};
    db.sites = db.sites || {};
    return db;
  }
  const today = () => new Date().toISOString().slice(0, 10);
  function sentToday(db) {
    return Object.values(db.contacts).filter((c) => c.sent && c.sent.slice(0, 10) === today()).length;
  }
  function logLine(text) {
    try { fs.mkdirSync(dataDir, { recursive: true }); fs.appendFileSync(LOG_FILE, new Date().toISOString() + ' ' + text + '\n'); } catch {}
  }
  function loadMessage() {
    return readJson(MSG_FILE, null) || DEFAULT_MSG;
  }

  // ---------- citirea site-urilor ----------
  async function fetchHtml(url) {
    try {
      const reply = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) NeobyteOI/0.8', 'Accept': 'text/html,*/*;q=0.5', 'Accept-Language': 'fr,en;q=0.7' }
      });
      const type = reply.headers.get('content-type') || '';
      if (!reply.ok || !/html|text/.test(type)) return { html: '', url: reply.url || url };
      const reader = reply.body.getReader();
      const chunks = []; let size = 0;
      while (size < MAX_HTML) {
        const { value, done } = await reader.read();
        if (done) break;
        chunks.push(value); size += value.length;
      }
      reader.cancel().catch(() => {});
      return { html: Buffer.concat(chunks).toString('utf8'), url: reply.url || url };
    } catch { return { html: '', url }; }
  }

  function cleanText(html) {
    return html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ');
  }

  function extract(html) {
    const deob = html
      .replace(/&#64;|&#x40;|%40/gi, '@')
      .replace(/\s*[\[(]\s*(?:at|arobase)\s*[\])]\s*/gi, '@')
      .replace(/\s*[\[(]\s*(?:dot|point)\s*[\])]\s*/gi, '.');
    const emails = new Set();
    for (const m of deob.matchAll(/mailto:([^"'?>\s]+)/gi)) {
      try { emails.add(decodeURIComponent(m[1]).toLowerCase()); } catch {}
    }
    for (const m of cleanText(deob).matchAll(EMAIL_RE)) emails.add(m[0].toLowerCase());
    const phones = new Set();
    for (const m of cleanText(html).matchAll(PHONE_RE)) {
      const digits = m[0].replace(/[^\d+]/g, '');
      if (digits.replace('+33', '0').length === 10) phones.add(m[0].replace(/\s+/g, ' ').trim());
    }
    return {
      emails: [...emails].filter((e) => e.length < 80 && !BAD_EMAIL.test(e) && EMAIL_ONE.test(e)),
      phones: [...phones]
    };
  }

  function contactLinks(html, baseUrl) {
    const base = new URL(baseUrl);
    const out = new Set();
    for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
      const href = m[1]; const label = m[2].replace(/<[^>]+>/g, '');
      if (!CONTACT_LINK.test(href) && !CONTACT_LINK.test(label)) continue;
      try {
        const u = new URL(href, base);
        if (/^https?:$/.test(u.protocol) && u.hostname === base.hostname && u.href !== base.href) out.add(u.href);
      } catch {}
      if (out.size >= 2) break;
    }
    return [...out];
  }

  async function readSite(url) {
    const first = await fetchHtml(url);
    const found = extract(first.html);
    const emails = new Set(found.emails); const phones = new Set(found.phones);
    if (first.html) {
      for (const link of contactLinks(first.html, first.url)) {
        const page = await fetchHtml(link);
        const more = extract(page.html);
        more.emails.forEach((e) => emails.add(e));
        more.phones.forEach((p) => phones.add(p));
      }
    }
    return { emails: [...emails].slice(0, 6), phones: [...phones].slice(0, 3), reachable: Boolean(first.html) };
  }

  async function pool(items, size, worker) {
    let i = 0;
    const runners = Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) { const k = i++; await worker(items[k], k); }
    });
    await Promise.all(runners);
  }

  function firmaFromTitle(title, host) {
    const t = String(title || '').split(/\s[|–—\-·:]\s|\s\|\s/)[0].trim();
    return (t && t.length <= 60 ? t : host.replace(/^www\./, '')).slice(0, 60);
  }

  function emailState(db, email) {
    const c = db.contacts[email];
    if (!c) return { state: 'new' };
    if (c.unsub) return { state: 'unsub' };
    if (c.sent) return { state: 'sent', sent: c.sent };
    return { state: 'new' };
  }

  async function doSearch(q, page) {
    if (!(await startSearch())) throw new Error('NEOBYTE Search nu pornește (vezi oi-search/searxng.log).');
    const reply = await fetch(searchUrl + '/search?' + new URLSearchParams({ q, format: 'json', pageno: String(page) }),
      { signal: AbortSignal.timeout(20000) });
    if (!reply.ok) throw new Error('SearXNG: ' + reply.status);
    const data = await reply.json();
    const seen = new Set(); const sites = [];
    for (const r of data.results || []) {
      let u; try { u = new URL(r.url); } catch { continue; }
      if (!/^https?:$/.test(u.protocol) || SKIP_HOSTS.test(u.hostname) || seen.has(u.hostname)) continue;
      seen.add(u.hostname);
      sites.push({ title: String(r.title || u.hostname).slice(0, 200), url: u.href, host: u.hostname, content: String(r.content || '').slice(0, 300) });
      if (sites.length >= 20) break;
    }
    const db = loadDb();
    const fresh = Date.now() - SITE_CACHE_ZILE * 86400000;
    await pool(sites, 5, async (s) => {
      const cached = db.sites[s.host];
      if (cached && Date.parse(cached.checked) > fresh) { Object.assign(s, { emails: cached.emails, phones: cached.phones, reachable: true }); return; }
      Object.assign(s, await readSite(s.url));
      if (s.reachable) db.sites[s.host] = { checked: new Date().toISOString(), emails: s.emails, phones: s.phones };
    });
    const now = new Date().toISOString();
    for (const s of sites) {
      s.firma = firmaFromTitle(s.title, s.host);
      for (const e of s.emails || []) {
        if (!db.contacts[e]) db.contacts[e] = { firma: s.firma, site: s.url, host: s.host, phone: (s.phones || [])[0] || '', query: q, found: now, sent: null, unsub: false };
      }
    }
    writeJson(DB_FILE, db);
    return {
      rows: sites.map((s) => ({
        title: s.title, url: s.url, host: s.host, firma: s.firma, content: s.content,
        phones: s.phones || [], reachable: s.reachable !== false,
        emails: (s.emails || []).map((e) => ({ email: e, ...emailState(db, e) }))
      })),
      sentToday: sentToday(db), limit: LIMITA_ZI
    };
  }

  // ---------- SMTP (LWS: mail.neobyte.fr, port 465, SSL/TLS) ----------
  function smtpConnect(cfg) {
    return new Promise((resolve, reject) => {
      const sock = tls.connect({ host: cfg.host, port: cfg.port || 465, servername: cfg.host });
      let buf = ''; let waiter = null; let failure = null;
      const tryResolve = () => {
        if (!waiter) return;
        if (failure) { const w = waiter; waiter = null; return w.reject(failure); }
        const lines = buf.split('\r\n');
        for (let i = 0; i < lines.length - 1; i++) {
          if (/^\d{3}(?: |$)/.test(lines[i])) {
            const text = lines.slice(0, i + 1).join('\n');
            buf = lines.slice(i + 1).join('\r\n');
            const code = Number(lines[i].slice(0, 3));
            const w = waiter; waiter = null;
            return w.codes.includes(code) ? w.resolve(text) : w.reject(new Error('SMTP ' + text.slice(0, 200)));
          }
        }
      };
      const expect = (codes) => new Promise((res, rej) => { waiter = { codes, resolve: res, reject: rej }; tryResolve(); });
      const cmd = (line, codes) => { sock.write(line + '\r\n'); return expect(codes); };
      sock.setEncoding('utf8');
      sock.setTimeout(30000, () => { failure = new Error('serverul de email nu răspunde'); sock.destroy(); tryResolve(); });
      sock.on('data', (d) => { buf += d; tryResolve(); });
      sock.on('error', (e) => { failure = e; tryResolve(); reject(e); });
      sock.once('secureConnect', async () => {
        try {
          await expect([220]);
          await cmd('EHLO neobyte.fr', [250]);
          await cmd('AUTH LOGIN', [334]);
          await cmd(Buffer.from(cfg.user).toString('base64'), [334]);
          await cmd(Buffer.from(cfg.pass).toString('base64'), [235]);
          resolve({ cmd, close: () => { sock.write('QUIT\r\n'); setTimeout(() => sock.destroy(), 500); } });
        } catch (e) { sock.destroy(); reject(e); }
      });
    });
  }

  const b64h = (s) => '=?UTF-8?B?' + Buffer.from(s, 'utf8').toString('base64') + '?=';

  function buildMail(cfg, to, subject, body) {
    const from = cfg.user;
    const domain = from.split('@')[1];
    const text = body.replace(/\r?\n/g, '\r\n');
    const b64 = Buffer.from(text, 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n');
    return [
      `From: ${b64h(cfg.fromName || 'Neobyte Construction FR')} <${from}>`,
      `To: <${to}>`,
      `Subject: ${b64h(subject)}`,
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
      `Message-ID: <${crypto.randomUUID()}@${domain}>`,
      `List-Unsubscribe: <mailto:${from}?subject=STOP>`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      b64
    ].join('\r\n');
  }

  const FOOTER = '\n\n—\nVous recevez ce message car votre adresse professionnelle est publiée sur votre site internet. ' +
    'Pour ne plus recevoir de message de notre part, répondez simplement « STOP ».';

  function personalize(msg, contact) {
    const firma = (contact && contact.firma) || '';
    const fill = (s) => s.replace(/\{firma\}/g, firma).replace(/\s+,/g, ',');
    return { subject: fill(msg.subject), body: fill(msg.body) + FOOTER };
  }

  async function runJob(emails) {
    const cfg = readJson(SMTP_FILE, null);
    const msg = loadMessage();
    job = { running: true, total: emails.length, done: 0, ok: 0, errors: [], current: '' };
    let smtp;
    try {
      smtp = await smtpConnect(cfg);
      for (const email of emails) {
        job.current = email;
        const db = loadDb();
        const c = db.contacts[email];
        if (!c || c.sent || c.unsub) { job.done++; continue; }
        if (sentToday(db) >= LIMITA_ZI) { job.errors.push('Limita de ' + LIMITA_ZI + ' pe zi a fost atinsă.'); break; }
        try {
          const m = personalize(msg, c);
          await smtp.cmd(`MAIL FROM:<${cfg.user}>`, [250]);
          await smtp.cmd(`RCPT TO:<${email}>`, [250, 251]);
          await smtp.cmd('DATA', [354]);
          const raw = buildMail(cfg, email, m.subject, m.body).replace(/\r\n\./g, '\r\n..');
          await smtp.cmd(raw + '\r\n.', [250]);
          c.sent = new Date().toISOString();
          writeJson(DB_FILE, db);
          job.ok++; logLine('TRIMIS ' + email);
        } catch (e) {
          job.errors.push(email + ': ' + e.message);
          logLine('EROARE ' + email + ' ' + e.message);
          await smtp.cmd('RSET', [250]).catch(() => {});
        }
        job.done++;
        if (job.done < job.total) await new Promise((r) => setTimeout(r, PAUZA_MS));
      }
    } catch (e) {
      job.errors.push('Conectare la mail.neobyte.fr eșuată: ' + e.message);
      logLine('EROARE conectare ' + e.message);
    } finally {
      if (smtp) smtp.close();
      job.running = false; job.current = '';
    }
  }

  // ---------- usa pentru pagina prospect.html ----------
  async function handle(url, request) {
    // Doar pagina PROSPECT pune acest antet; un site strain nu il poate pune (browserul ar cere voie, iar aici nu se da).
    if (request.headers.get('x-neobyte-prospect') !== '1') return new Response('PROSPECT: acces refuzat', { status: 403 });
    const route = url.pathname.replace('/oi-prospect/api/', '');
    try {
      if (request.method === 'GET' && route === 'search') {
        const q = (url.searchParams.get('q') || '').trim().slice(0, 300);
        if (!q) return Response.json({ ok: false, error: 'Scrie domeniul de interes.' }, { status: 400 });
        const page = Math.max(1, Math.min(5, parseInt(url.searchParams.get('p'), 10) || 1));
        return Response.json({ ok: true, q, page, ...(await doSearch(q, page)) });
      }
      if (request.method === 'GET' && route === 'status') {
        const cfg = readJson(SMTP_FILE, null);
        const db = loadDb();
        return Response.json({ ok: true, smtpReady: Boolean(cfg && cfg.user && cfg.pass), from: cfg ? cfg.user : '', sentToday: sentToday(db), limit: LIMITA_ZI, job });
      }
      if (request.method === 'GET' && route === 'message') return Response.json({ ok: true, ...loadMessage(), footer: FOOTER });
      if (request.method === 'POST' && route === 'message') {
        const { subject, body } = await request.json();
        if (typeof subject !== 'string' || typeof body !== 'string' || !subject.trim() || !body.trim()) {
          return Response.json({ ok: false, error: 'Subiectul și mesajul nu pot fi goale.' }, { status: 400 });
        }
        writeJson(MSG_FILE, { subject: subject.slice(0, 200), body: body.slice(0, 8000) });
        return Response.json({ ok: true });
      }
      if (request.method === 'POST' && route === 'preview') {
        const { email } = await request.json();
        const db = loadDb();
        return Response.json({ ok: true, ...personalize(loadMessage(), db.contacts[email]) });
      }
      if (request.method === 'POST' && route === 'unsub') {
        const { email } = await request.json();
        const db = loadDb();
        if (!db.contacts[email]) return Response.json({ ok: false, error: 'Adresă necunoscută.' }, { status: 404 });
        db.contacts[email].unsub = true;
        writeJson(DB_FILE, db); logLine('NU DORESTE ' + email);
        return Response.json({ ok: true });
      }
      if (request.method === 'POST' && route === 'send') {
        if (job.running) return Response.json({ ok: false, error: 'O trimitere e deja în curs.' }, { status: 409 });
        const cfg = readJson(SMTP_FILE, null);
        if (!cfg || !cfg.user || !cfg.pass) return Response.json({ ok: false, error: 'Parola emailului nu e setată (rulează PAROLA_EMAIL_V08.sh).' }, { status: 400 });
        const { emails } = await request.json();
        const db = loadDb();
        const free = LIMITA_ZI - sentToday(db);
        const list = [...new Set(Array.isArray(emails) ? emails : [])]
          .filter((e) => db.contacts[e] && !db.contacts[e].sent && !db.contacts[e].unsub)
          .slice(0, Math.max(0, free));
        if (!list.length) return Response.json({ ok: false, error: free <= 0 ? 'Ai atins limita de azi (' + LIMITA_ZI + ').' : 'Nicio adresă validă selectată.' }, { status: 400 });
        runJob(list);
        return Response.json({ ok: true, queued: list.length });
      }
      return new Response('Not found', { status: 404 });
    } catch (error) {
      return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
  }

  return { handle, _test: { extract, contactLinks, buildMail, personalize, firmaFromTitle } };
};
