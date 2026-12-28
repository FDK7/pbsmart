// Anzeigeformate. Datum, Uhrzeit und Zahlen nach pb2 (dateTimeNumberFormatting.js),
// umgestellt von DOM-Elementen auf einfache Attribut-Objekte.

const MONATE = ['', 'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export function datum(roh, f = {}, heute = new Date()) {
  const m = /^(\d{4})(\d\d)(\d\d)$/.exec(roh);
  if (!m || +m[2] < 1 || +m[2] > 12) return roh;
  const [, j4, m2, t2] = m;
  const tag = new Date(+j4, +m2 - 1, +t2);
  if (f.SMART === '1') {
    const diff = Math.round((tag - new Date(heute.getFullYear(), heute.getMonth(), heute.getDate())) / 86400000);
    if (diff === 0) return 'heute';
    if (diff === -1) return 'gestern';
    if (diff === 1) return 'morgen';
    // Abweichend von pb2 sonst das volle Datum: auf dem Handy zählt das Jahr mit
    return `${t2}.${m2}.${j4}`;
  }
  const kurz = f.NOZERO === '1';
  const T = kurz ? String(+t2) : t2;
  const J = f.YEAR2 === '1' ? j4.slice(2) : j4;
  const vorn = f.YEAR_FIRST === '1', monatVorn = f.MONTH_FIRST === '1';
  let aus;
  if (f.MONTH_NAME) {
    let M = MONATE[+m2];
    if (f.MONTH_NAME !== '1') M = M.slice(0, 3);
    if (f.MONTH_NAME === '7') M = M.toUpperCase();
    aus = vorn ? (monatVorn ? `${J} ${M} ${T}` : `${J} ${T}. ${M}`) : monatVorn ? `${M} ${T} ${J}` : `${T}. ${M} ${J}`;
  } else {
    const M = kurz ? String(+m2) : m2;
    aus = (vorn ? [J, M, T] : monatVorn ? [M, T, J] : [T, M, J]).join(f.DATE_SEP || '.');
  }
  return f.WEEKDAY === '3' ? `${TAGE[tag.getDay()].slice(0, 2)} ${aus}` : aus;
}

export function uhrzeit(roh, f = {}) {
  if (!/^\d+(:\d+){1,2}$/.test(roh)) return roh;
  const [h, m, s = 0] = roh.split(':').map(Number);
  const p = (n) => String(n).padStart(2, '0');
  const sep = f.TIME_SEP || ':';
  const art = f.TIME_FORMAT;
  if (art === '4') return p(m) + sep + p(s);
  if (art === '5') return p(m);
  const ampm = f.AMPM === '1';
  const teile = [p(ampm ? h % 12 || 12 : h)];
  if (art !== '2') teile.push(p(m));
  if (art !== '2' && art !== '1') teile.push(p(s));
  return teile.join(sep) + (ampm ? (h >= 12 ? ' pm' : ' am') : '');
}

export function zahl(roh, f = {}) {
  const t = roh.trim();
  if (!t || !f.POINTC) return t;
  const vor = f.TEXT_BEFORE || '', nach = f.TEXT_AFTER || '';
  if (/^[-+]?[\d.]+e[-+]?\d+$/i.test(t)) return vor + t.replace('.', f.POINTC) + nach;
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return t;
  const n = Number(t);
  let fest = Math.abs(n).toFixed(Math.min(20, parseInt(f.PRECISION || '6', 10) || 0));
  if (f.ZEROFILL !== '1' && fest.includes('.')) fest = fest.replace(/\.?0+$/, '');
  let [ganz, rest] = fest.split('.');
  if (f.GROUP) ganz = ganz.replace(/\B(?=(\d{3})+$)/g, f.GROUPC || '.');
  let aus = rest ? ganz + f.POINTC + rest : ganz;
  if (n < 0) {
    const minus = f.MINUSC || '-', leer = f.MINUS_SPACE === '1' ? ' ' : '';
    aus = minus === '(' ? `(${aus})` : minus === '[' ? `|${aus}|` : f.MINUS_AFTER === '1' ? aus + leer + minus : minus + leer + aus;
  }
  const breite = parseInt(f.PADWIDTH || '0', 10);
  if (f.PADC && f.PADC !== ' ' && breite > aus.length) aus = aus.padStart(breite, f.PADC);
  return vor + aus + nach;
}

// Feldwert als einfacher Text in der Schreibweise, die Papyrus anzeigt
export function anzeige(feld, roh) {
  if (!roh) return '';
  switch (feld.typ) {
    case 'DATE': return datum(roh, feld.fmt);
    case 'TIME': case 'TIME_INTERVAL': return uhrzeit(roh, feld.fmt);
    case 'DATETIME': {
      const [d, z] = roh.split('T');
      return z === undefined ? datum(d, feld.fmt) : `${datum(d, feld.fmt)} ${uhrzeit(z, feld.fmt)}`;
    }
    case 'FIX': case 'FLOAT': case 'INT': return zahl(roh, feld.fmt);
    default: return roh;
  }
}

const AUSZEICHNUNG = /<(\/?)(b|i|u|sup|sub|del)>/g;

// Einzeiliger Text ohne Auszeichnung, für Listen und Suche
export const glatt = (s) => s.replace(AUSZEICHNUNG, '').replace(/[|\n\t]+/g, ' ').trim();

export const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Erst alles maskieren, dann nur die von Papyrus benutzten Tags wieder zulassen
const zeileHtml = (s) => escape(s).replace(/&#60;(\/?)(b|i|u|sup|sub|del)&#62;/g, '<$1$2>');

// Mehrzeiliger Feldtext als HTML: "|" = Absatz, "•" = Aufzählung, Tabulator = zwei Spalten
export function textHtml(s) {
  let aus = '', liste = false;
  const zeilen = s.replace(/[|\n\s]+$/, '').split(/[|\n]/);
  for (const z of zeilen) {
    const punkt = /^\s*•\s*(.*)$/.exec(z);
    if (punkt && !liste) { aus += '<ul>'; liste = true; }
    if (!punkt && liste) { aus += '</ul>'; liste = false; }
    if (punkt) { aus += `<li>${zeileHtml(punkt[1])}</li>`; continue; }
    const tab = z.indexOf('\t');
    if (tab > 0) aus += `<div class="spalten"><span>${zeileHtml(z.slice(0, tab))}</span><span>${zeileHtml(z.slice(tab + 1).trim())}</span></div>`;
    else aus += z.trim() ? `<div>${zeileHtml(z)}</div>` : '<div class="leer"></div>';
  }
  return liste ? aus + '</ul>' : aus;
}

// Papyrus-Zeitstempel "20261018T19:15:18" -> "18.10.2026, 19:15"
export function stempel(s) {
  const m = /^(\d{8})T(\d+:\d+)/.exec(s || '');
  return m ? `${datum(m[1])}, ${uhrzeit(m[2], { TIME_FORMAT: '1' })}` : 'unbekannt';
}
