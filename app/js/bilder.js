// Bildverweise der Datenbank und Zuordnung ausgewählter Dateien. Oberer Teil ohne DOM.

const BILDTYP = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  heic: 'image/heic', heif: 'image/heif', avif: 'image/avif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
};
const endung = (s) => /\.([^./\\]+)$/.exec(s)?.[1].toLowerCase() || '';
export const bildtyp = (name) => BILDTYP[endung(name)] || '';

const norm = (s) => s.normalize('NFC').replace(/\\/g, '/').replace(/^(\.\/)+/, '').toLowerCase();
const letzter = (p) => p.slice(p.lastIndexOf('/') + 1);
const absolut = (p) => /^([a-z]:)?\/|^file:/i.test(p.replace(/\\/g, '/'));

export const istGalerie = (feld) => feld.name.toLowerCase() === 'gallery_images';
export const istBildfeld = (feld) => feld.typ === 'PICREF' || istGalerie(feld);

// Verweise eines Feldwerts: [{ name, key }]. key = Pfad ab Datenbankordner, bei absoluten Pfaden nur der Dateiname
export function verweise(tab, feld, wert) {
  if (!wert?.trim()) return [];
  let ordner = feld.fmt.COPY_PATH || '', namen = [wert];
  if (istGalerie(feld)) {
    // "a.png;x,y,b,h;b.png;x,y,b,h;"
    namen = wert.split(';').filter((t) => bildtyp(t.trim()));
    ordner = tab.felder.find((f) => f.typ === 'PICREF' && f.fmt.COPY_PATH)?.fmt.COPY_PATH || 'Bilder/';
  } else if (feld.typ !== 'PICREF' && !(feld.typ === 'FILEREF' && bildtyp(wert.trim()))) return [];
  if (ordner && !/[\\/]$/.test(ordner)) ordner += '/';
  return namen.map((n) => n.trim()).map((n) => ({
    name: letzter(n.replace(/\\/g, '/')),
    key: absolut(n) || absolut(ordner) ? letzter(norm(n)) : norm(ordner + n),
  }));
}

export function alleVerweise(db) {
  const keys = new Set();
  for (const tab of db.tabellen) tab.felder.forEach((feld, i) => {
    if (!istBildfeld(feld) && feld.typ !== 'FILEREF') return;
    for (const s of tab.saetze) for (const v of verweise(tab, feld, s.werte[i])) keys.add(v.key);
  });
  return keys;
}

// Ordnet jedem Verweis die beste Datei zu: exakter Ort neben der .pb, dann gleicher Unterordner, dann gleicher Name.
// dateien: [{ pfad, ... }], pbOrdner: Ordner der .pb mit "/" am Ende oder ''
export function ordneZu(keys, dateien, pbOrdner = '') {
  const nachName = new Map();
  for (const d of dateien) {
    const p = norm(d.pfad), n = letzter(p);
    if (!nachName.has(n)) nachName.set(n, []);
    nachName.get(n).push({ p, d });
  }
  const aus = new Map();
  for (const key of keys) {
    const rang = ({ p }) => (p === norm(pbOrdner) + key ? 2 : p.endsWith('/' + key) ? 1 : 0);
    const beste = (nachName.get(letzter(key)) || []).reduce((a, b) => (a && rang(a) >= rang(b) ? a : b), null);
    if (beste) aus.set(key, beste.d);
  }
  return aus;
}

/* ---------- Verkleinern (nur im Browser) ---------- */
const GROSS = 1400, KLEIN = 160, UNVERAENDERT = 500000;

function male(img, breite, hoehe, sx, sy, sb, sh) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(breite));
  c.height = Math.max(1, Math.round(hoehe));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; // JPEG kennt keine Transparenz
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, sx, sy, sb, sh, 0, 0, c.width, c.height);
  return new Promise((ja, nein) => c.toBlob((b) => {
    c.width = c.height = 0; // Speicher auf iOS sofort freigeben
    if (b) ja(b.arrayBuffer()); else nein(new Error('Bild nicht umwandelbar'));
  }, 'image/jpeg', 0.85));
}

// Liefert { gross, typ, klein, kleinTyp } als ArrayBuffer oder wirft, wenn der Browser das Bild nicht lesen kann
export async function verkleinere(datei) {
  const typ = bildtyp(datei.name);
  const daten = await datei.arrayBuffer();
  const url = URL.createObjectURL(new Blob([daten], { type: typ }));
  try {
    const img = new Image();
    await new Promise((ja, nein) => { img.onload = ja; img.onerror = () => nein(new Error('Bild nicht lesbar')); img.src = url; });
    const b = img.naturalWidth || 300, h = img.naturalHeight || 300;
    const svg = typ === 'image/svg+xml';
    const f = Math.min(1, GROSS / Math.max(b, h));
    const behalten = svg || (daten.byteLength <= UNVERAENDERT && /jpeg|png|gif|webp/.test(typ));
    const gross = behalten ? daten : await male(img, b * f, h * f, 0, 0, b, h);
    const q = Math.min(b, h);
    let klein, kleinTyp = 'image/jpeg';
    try {
      // Quadratischer Ausschnitt, bei Hochformat eher oben (Gesichter)
      klein = await male(img, KLEIN, KLEIN, (b - q) / 2, (h - q) / 4, q, q);
    } catch (e) {
      if (!svg) throw e;
      klein = daten; kleinTyp = typ;
    }
    return { gross, typ: behalten ? typ : 'image/jpeg', klein, kleinTyp };
  } finally {
    URL.revokeObjectURL(url);
  }
}
