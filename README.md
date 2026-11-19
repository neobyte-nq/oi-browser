# NEOBYTE O.I. Browser v0.10

[Français](#français) · [English](#english) · [Română](#română)

Licence / License / Licență: **AGPL-3.0** — voir / see / vezi `LICENSE`, `NOTICE`.
© 2026 Neobyte Construction FR · Toulouse · https://www.neobyte.fr

---

## Français

### Qu'est-ce que c'est
Un navigateur web de bureau (Linux, Electron), au style steampunk, **sans IA**, qui se comporte comme un navigateur ordinaire :
onglets, raccourcis clavier (Ctrl+T/W/L/F/H/J…), clic droit, téléchargements, historique local, fenêtre privée, zoom par site.

- **Sans Google ni Microsoft** : moteur de recherche **SearXNG intégré** (écoute uniquement sur 127.0.0.1), moteurs libres par défaut ;
  géolocalisation toujours refusée, correcteur orthographique désactivé (les deux passeraient par des services Google).
- **O.I. Legal** : textes européens (RGPD, AI Act) en local + un « témoin » qui signale les traceurs d'une page
  (liste EasyPrivacy en local). Il signale seulement : il ne bloque rien, n'envoie rien, ne garde pas d'historique.
- **Prospect** : petit outil de prospection par email (contacts gardés dans le profil local, jamais dans le code).
- Langues : français, anglais, roumain.

### Installation (Linux)
Il faut : Node.js 20+, npm, Python 3.11+, git.

```sh
git clone https://git.neobyte.fr/neobyte-arm/oi-browser.git
cd oi-browser
npm install                      # installe Electron dans node_modules/

# SearXNG (moteur de recherche local) dans oi-search/
git clone https://github.com/searxng/searxng oi-search/searxng-src
git -C oi-search/searxng-src checkout a7128d5d1d5af2837a68fbeaaee9c3e8391aa9cf   # version testée
python3 -m venv oi-search/venv
oi-search/venv/bin/pip install -U pip setuptools wheel pyyaml msgspec
oi-search/venv/bin/pip install --use-pep517 --no-build-isolation -e oi-search/searxng-src
```

### Lancement
```sh
npm start
```
Au premier lancement, `oi-search/settings.yml` est créé à partir de `oi-search/settings.example.yml`
avec une **clé secrète neuve, générée localement**. Ce fichier n'est jamais publié (`.gitignore`).

---

## English

### What it is
A desktop web browser (Linux, Electron), steampunk look, **no AI**, that behaves like a normal browser:
tabs, keyboard shortcuts (Ctrl+T/W/L/F/H/J…), right-click menus, downloads, local history, private window, per-site zoom.

- **No Google, no Microsoft**: **built-in SearXNG** search engine (listens on 127.0.0.1 only), open search engines by default;
  geolocation always denied, spell checker off (both would go through Google services).
- **O.I. Legal**: EU legal texts (GDPR, AI Act) stored locally + a "witness" that reports trackers on a page
  (local EasyPrivacy list). It only reports: it blocks nothing, sends nothing, keeps no history.
- **Prospect**: a small email prospecting tool (contacts are kept in the local profile, never in the code).
- Languages: French, English, Romanian.

### Install (Linux)
You need: Node.js 20+, npm, Python 3.11+, git.

```sh
git clone https://git.neobyte.fr/neobyte-arm/oi-browser.git
cd oi-browser
npm install                      # installs Electron into node_modules/

# SearXNG (local search engine) inside oi-search/
git clone https://github.com/searxng/searxng oi-search/searxng-src
git -C oi-search/searxng-src checkout a7128d5d1d5af2837a68fbeaaee9c3e8391aa9cf   # tested version
python3 -m venv oi-search/venv
oi-search/venv/bin/pip install -U pip setuptools wheel pyyaml msgspec
oi-search/venv/bin/pip install --use-pep517 --no-build-isolation -e oi-search/searxng-src
```

### Start
```sh
npm start
```
On first start, `oi-search/settings.yml` is created from `oi-search/settings.example.yml`
with a **new secret key generated locally**. That file is never published (`.gitignore`).

---

## Română

### Ce este
Un browser web de calculator (Linux, Electron), aspect steampunk, **fără AI**, care se poartă ca un browser obișnuit:
file, scurtături (Ctrl+T/W/L/F/H/J…), click dreapta, descărcări, istoric local, fereastră privată, zoom ținut minte pe site.

- **Fără Google și Microsoft**: căutare **SearXNG inclusă** (ascultă doar pe 127.0.0.1), motoare libere din start;
  localizarea e refuzată mereu, corectorul ortografic e oprit (amândouă ar trece prin servicii Google).
- **O.I. Legal**: texte europene (RGPD, AI Act) pe calculator + un „martor” care semnalează trackerele unei pagini
  (lista EasyPrivacy locală). Doar semnalează: nu blochează, nu trimite nimic, nu ține istoric.
- **Prospect**: unealtă mică de prospectare prin email (contactele stau în profilul local, niciodată în cod).
- Limbi: franceză, engleză, română.

### Instalare (Linux)
Trebuie: Node.js 20+, npm, Python 3.11+, git.

```sh
git clone https://git.neobyte.fr/neobyte-arm/oi-browser.git
cd oi-browser
npm install                      # pune Electron în node_modules/

# SearXNG (căutarea locală) în oi-search/
git clone https://github.com/searxng/searxng oi-search/searxng-src
git -C oi-search/searxng-src checkout a7128d5d1d5af2837a68fbeaaee9c3e8391aa9cf   # versiunea testată
python3 -m venv oi-search/venv
oi-search/venv/bin/pip install -U pip setuptools wheel pyyaml msgspec
oi-search/venv/bin/pip install --use-pep517 --no-build-isolation -e oi-search/searxng-src
```

### Pornire
```sh
npm start
```
La prima pornire se creează `oi-search/settings.yml` din `oi-search/settings.example.yml`,
cu o **cheie secretă nouă, generată local**. Fișierul ăsta nu se publică niciodată (`.gitignore`).
