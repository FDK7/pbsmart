// Liest Papyrus-Base-Dateien (.pb) und arbeitet das .log ein. Ohne DOM, läuft auch in Node.
// Bewusst kein DOMParser: Felder sind durch echte Zeilenenden getrennt, Umbrüche im Feld
// stehen als &#10;. Nach XML-Dekodierung wären beide nicht mehr zu unterscheiden.

export class PbFehler extends Error {}

// Attributliste, in der ">" innerhalb von Anführungszeichen erlaubt ist (EXPR="Kunde->Name")
const ATTR = '((?:[^>"/]|"[^"]*"|/(?!>))*)';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function dekodiere(s) {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (ganz, e) => {
    if (e[0] !== '#') return ENT[e.toLowerCase()];
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ganz;
  });
}

export function attribute(s) {
  const a = {};
  for (const m of s.matchAll(/([^\s=/"]+)\s*=\s*"([^"]*)"/g)) a[m[1]] = dekodiere(m[2]);
  return a;
}

// UTF-8, sonst Windows-1252 (für den Fall sehr alter Dateien)
export function bytesZuText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function leseSatz(roh) {
  const links = [];
  let m;
  const re = new RegExp(`^\\s*<L\\b${ATTR}/>`);
  while (roh.includes('<L') && (m = re.exec(roh))) {
    const a = attribute(m[1]);
    links.push({ rel: Number(a.I || 0), nr: Number(a.ID) });
    roh = roh.slice(m[0].length);
  }
  return { werte: roh.split('\n').map(dekodiere), links };
}

function leseTabelle(attrs, inhalt) {
  const felder = [];
  const re = new RegExp(`<FIELDDEF\\b${ATTR}(?:/>|>([\\s\\S]*?)</FIELDDEF>)`, 'g');
  for (const m of inhalt.matchAll(re)) {
    const a = attribute(m[1]);
    const fmt = new RegExp(`<(?:NUM_ATTR|DATE_ATTR|PIC_ATTR|FILE_REF_ATTR)\\b${ATTR}/?>`).exec(m[2] || '');
    felder.push({ name: a.NAME || `Feld ${felder.length + 1}`, typ: a.TYPE || 'STD', attrs: a, fmt: fmt ? attribute(fmt[1]) : {} });
  }
  const relationen = [...inhalt.matchAll(new RegExp(`<RELATIONDEF\\b${ATTR}/?>`, 'g'))].map((m) => attribute(m[1]));
  return { id: attrs.ID || '1', name: attrs.NAME || '', felder, relationen, saetze: [] };
}

export function parsePb(text) {
  text = text.replace(/\r\n?/g, '\n');
  const kopf = new RegExp(`<PAPBASE\\b${ATTR}>`).exec(text.slice(0, 5000));
  if (!kopf) {
    throw new PbFehler(
      /<PAPBASE_(LOG|OPT)\b/.test(text.slice(0, 5000))
        ? 'Das ist eine Begleitdatei (.log oder .set), nicht die Datenbank selbst.'
        : 'Keine lesbare Papyrus-Base-Datei. Falls die Datenbank ein Passwort hat, muss es vorher in Papyrus entfernt werden.');
  }
  const k = attribute(kopf[1]);
  const erste = text.search(/<DBTAB[\s>]/);
  const header = erste < 0 ? text : text.slice(0, erste);

  const tabellen = [];
  for (const m of header.matchAll(new RegExp(`<DBTABDEF\\b${ATTR}>([\\s\\S]*?)</DBTABDEF>`, 'g')))
    tabellen.push(leseTabelle(attribute(m[1]), m[2]));
  if (!tabellen.length) throw new PbFehler('Die Datei enthält keine Tabellendefinition.');

  let pos = erste, tab = null, nr = 0;
  while (pos >= 0 && (pos = text.indexOf('<', pos)) >= 0) {
    const zu = text.indexOf('>', pos);
    if (zu < 0) break;
    const tag = text.slice(pos + 1, zu);
    if (tag[0] === 'R' && /^R(\s|\/|$)/.test(tag)) {
      nr++;
      if (tag.endsWith('/')) {
        tab?.saetze.push({ nr, werte: [''], links: [] });
      } else {
        const ende = text.indexOf('</R>', zu);
        if (ende < 0) throw new PbFehler('Die Datei ist unvollständig (abgebrochene Übertragung?).');
        tab?.saetze.push({ nr, ...leseSatz(text.slice(zu + 1, ende)) });
        pos = ende + 4;
        continue;
      }
    } else if (/^D(\s|\/|$)/.test(tag)) {
      nr++; // gelöschter Satz behält seine Nummer
    } else if (/^DBTAB(\s|$)/.test(tag)) {
      const id = attribute(tag).ID || '1';
      tab = tabellen.find((t) => t.id === id) || null;
      nr = 0;
    }
    pos = zu + 1;
  }
  if (!/<\/PAPBASE>\s*$/.test(text.slice(-200)))
    throw new PbFehler('Die Datei ist unvollständig (abgebrochene Übertragung?).');

  return {
    version: k.VERSION || '', reorgCount: Number(k.REORG_COUNT || 0), reorgTime: k.REORG_TIME || '', tabellen,
  };
}

// Wendet das .log auf eine geparste Datenbank an. Der letzte Eintrag gewinnt.
export function wendeLogAn(db, text) {
  text = text.replace(/\r\n?/g, '\n');
  const kopf = new RegExp(`<PAPBASE_LOG\\b${ATTR}/?>`).exec(text.slice(0, 5000));
  if (!kopf) throw new PbFehler('Die .log-Datei ist nicht lesbar.');
  const k = attribute(kopf[1]);
  const stat = { passt: true, neu: 0, geaendert: 0, geloescht: 0 };
  if (Number(k.REORG_COUNT || 0) !== db.reorgCount || (k.REORG_TIME || '') !== db.reorgTime) {
    stat.passt = false;
    return stat;
  }
  const karten = new Map(); // Tabellen-ID -> Map(nr -> Satz)
  const karte = (id) => {
    if (!karten.has(id)) {
      const t = db.tabellen.find((x) => x.id === id);
      if (!t) return null;
      karten.set(id, new Map(t.saetze.map((s) => [s.nr, s])));
    }
    return karten.get(id);
  };
  const re = new RegExp(`<([ACD])\\b${ATTR}(/?)>`, 'g');
  re.lastIndex = kopf.index + kopf[0].length;
  let m;
  while ((m = re.exec(text))) {
    const [, art, roh, leer] = m;
    const a = attribute(roh);
    const nr = Number(a.ID);
    let inhalt = '';
    if (art !== 'D' && !leer) {
      const ende = text.indexOf(`</${art}>`, re.lastIndex);
      if (ende < 0) break; // Papyrus schreibt gerade, letzter Eintrag unvollständig
      inhalt = text.slice(re.lastIndex, ende);
      re.lastIndex = ende + 4;
    }
    const saetze = karte(a.T || '1');
    if (!saetze || !nr) continue;
    if (art === 'D') {
      if (saetze.delete(nr)) stat.geloescht++;
    } else {
      if (saetze.has(nr)) stat.geaendert++; else stat.neu++;
      saetze.set(nr, { nr, ...leseSatz(inhalt) });
    }
  }
  for (const [id, saetze] of karten)
    db.tabellen.find((t) => t.id === id).saetze = [...saetze.values()].sort((x, y) => x.nr - y.nr);
  return stat;
}
