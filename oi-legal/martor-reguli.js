// v0.9 · Martorul O.I. Legal: regulile (functii pure). Scris de modelul local al atelierului (ministral-3:8b), corectat de Claude.
'use strict';
const SUFIXE_DUBLE = ["co.uk","org.uk","ac.uk","gov.uk","com.au","net.au","org.au","co.jp","co.nz","com.br","com.cn","com.mx","com.tr","co.za","gouv.fr","asso.fr","com.ro","org.ro","co.in"];

function domeniuBaza(host) {
    // corectat (Claude): litere mici, fara punct final, IPv6 intre paranteze
    host = String(host || '').toLowerCase().replace(/\.$/, '');
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host === "localhost" || host.includes(':') || host.startsWith('[')) return host;

    const parts = host.split('.').filter(part => part.length > 0);
    if (parts.length <= 2) return parts.join('.');

    // sufixe ca "co.uk": domeniul are 3 etichete
    if (SUFIXE_DUBLE.includes(parts.slice(-2).join('.'))) return parts.slice(-3).join('.');
    return parts.slice(-2).join('.');
}

function construiesteIndex(services) {
    // corectat (Claude): fiecare obiect are forma { NumeFirma: { url: [domenii], ... } };
    // cheia din index e domeniul exact din lista (nu domeniul de baza)
    const index = new Map();
    const prioritate = ["FingerprintingInvasive","FingerprintingGeneral","Cryptomining","Advertising","Analytics","Social","Content","ConsentManagers","Anti-fraud","Email","EmailAggressive"];
    const rang = (c) => { const i = prioritate.indexOf(c); return i < 0 ? 99 : i; };

    for (const [cat, firme] of Object.entries((services && services.categories) || {})) {
        if (!Array.isArray(firme)) continue;
        for (const firmaObj of firme) {
            for (const [firma, date] of Object.entries(firmaObj || {})) {
                for (const domenii of Object.values(date || {})) {
                    if (!Array.isArray(domenii)) continue;
                    for (const d of domenii) {
                        const domeniu = String(d).toLowerCase().replace(/\.$/, '');
                        const vechi = index.get(domeniu);
                        if (!vechi || rang(cat) < rang(vechi.cat)) index.set(domeniu, { cat, firma });
                    }
                }
            }
        }
    }
    return index;
}

function cautaTracker(index, host) {
    // corectat (Claude): se cauta host-ul exact, apoi fara prima eticheta (nu domeniul de baza)
    const parts = String(host || '').toLowerCase().replace(/\.$/, '').split('.').filter(part => part.length > 0);
    for (let i = 0; i <= parts.length - 2; i++) {
        const candidat = parts.slice(i).join('.');
        const entry = index.get(candidat);
        if (entry) return { domeniu: candidat, cat: entry.cat, firma: entry.firma };
    }
    return null;
}

function evalueaza(stare, reguli) {
    const puncte = [];
    // corectat (Claude): un prag lipsa = regula oprita; un punct apare doar daca n > 0
    const atinge = (cheie, n) => typeof reguli[cheie] === 'number' && n > 0 && n >= reguli[cheie];

    if (stare.formularHttpParola) {
        puncte.push({ id: "formular_http_parola", nivel: "grav", n: 1 });
    }
    if (stare.formularHttpDate && !stare.formularHttpParola) {
        puncte.push({ id: "formular_http_date", nivel: "grav", n: 1 });
    }

    if (atinge('prag_tracker_inainte', stare.trackereInainte.size + stare.cookieTrackerInainte)) {
        puncte.push({ id: "tracker_inainte_click", nivel: "grav", n: stare.trackereInainte.size + stare.cookieTrackerInainte });
    }

    if (atinge('prag_platforme_non_ue', stare.platformeNonUe)) {
        puncte.push({ id: "platforme_non_ue", nivel: "grav", n: stare.platformeNonUe });
    }

    if (atinge('prag_amprentare', stare.amprentareInvaziva.size)) {
        puncte.push({ id: "amprentare", nivel: "grav", n: stare.amprentareInvaziva.size });
    }

    if (atinge('prag_terti', stare.terti.size)) {
        puncte.push({ id: "terti", nivel: "minor", n: stare.terti.size });
    }

    if (atinge('prag_cookie_terte', stare.cookieTerte.size)) {
        puncte.push({ id: "cookie_terte", nivel: "minor", n: stare.cookieTerte.size });
    }

    if (atinge('prag_tracker_dupa', stare.trackereDupa.size)) {
        puncte.push({ id: "tracker_dupa_click", nivel: "minor", n: stare.trackereDupa.size });
    }

    if (atinge('prag_continut_mixt', stare.continutMixt)) {
        puncte.push({ id: "continut_mixt", nivel: "minor", n: stare.continutMixt });
    }

    if (atinge('prag_amprentare_posibila', stare.amprentareGenerala.size)) {
        puncte.push({ id: "amprentare_posibila", nivel: "minor", n: stare.amprentareGenerala.size });
    }

    // fisa-003: descarcari prin http — doar se noteaza (minor, fara bula)
    if (atinge('prag_descarcare_http', stare.descarcariHttp || 0)) {
        puncte.push({ id: "descarcare_http", nivel: "minor", n: stare.descarcariHttp });
    }

    const areGrav = puncte.some(p => p.nivel === "grav");
    const nivel = areGrav ? "grav" : puncte.length > 0 ? "minor" : "verde";

    return { nivel, puncte };
}

// --- fisa-002: lista EasyPrivacy (scrisa de modelul local, corectata de Claude) ---
const construiesteIndexEasyPrivacy = (text, firme) => {
    const index = new Map();
    const statistica = {
        reguli: 0,
        ignorate: 0,
        limitate: 0,
        exceptii: 0
    };
    let secventaCurenta = '';

    const linii = text.split('\n');
    for (const linie of linii) {
        const textLinie = linie.trim();
        if (!textLinie) {
            statistica.ignorate++;
            continue;
        }

        if (textLinie.startsWith('! *** easylist:')) {
            secventaCurenta = textLinie.split(':')[1].split('***')[0].trim();
            continue;
        }

        if (textLinie.startsWith('!') || textLinie.startsWith('[')) {
            statistica.ignorate++;
            continue;
        }

        if (textLinie.startsWith('@@')) {
            statistica.exceptii++;
            continue;
        }

        if (textLinie.startsWith('||')) {
            // corectat (Claude): forma e ||domeniu^$optiuni — optiunile vin DUPA "^"
            const m = /^\|\|([^\^]+)\^(?:\$(.*))?$/.exec(textLinie);
            if (!m) { statistica.ignorate++; continue; }
            const domeniu = m[1];
            const optiuniComplet = m[2] ? m[2].split(',') : [];
            const areOptiuniRestrictii = optiuniComplet.some(op => op.startsWith('domain=') || op.startsWith('~') || op.includes('denyallow'));

            if (areOptiuniRestrictii) {
                statistica.limitate++;
                continue;
            }

            if (!/^[a-z0-9.-]+\.[a-z0-9.-]+$/.test(domeniu)) {
                statistica.ignorate++;
                continue;
            }

            const cat = secventaCurenta.includes('mining') ? 'Cryptomining' : 'Analytics';
            if (!index.has(domeniu)) {
                let firma = '';
                const domeniiFirme = Object.values(firme).flat();
                for (const domeniuFirma of domeniiFirme) {
                    if (domeniu.endsWith(`.${domeniuFirma}`) || domeniu === domeniuFirma) {
                        firma = Object.keys(firme).find(key => firme[key].includes(domeniuFirma));
                        break;
                    }
                }
                index.set(domeniu, { cat, firma });
                statistica.reguli++;
            }
        } else {
            statistica.ignorate++;
        }
    }

    return { index, statistica };
};

module.exports = { domeniuBaza, cautaTracker, construiesteIndex, construiesteIndexEasyPrivacy, evalueaza };
