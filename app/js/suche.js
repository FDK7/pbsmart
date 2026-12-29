import { glatt } from './format.js';

// Vergleichsform: Kleinschreibung, ohne Akzente (auch arabische/hebräische Vokalzeichen).
// Japanische Zeichen bleiben unangetastet, dort unterscheiden die Zusatzzeichen Laute.
export function falte(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05c7\u064b-\u0652]/g, '').normalize('NFC')
    .replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ø/g, 'o').replace(/ł/g, 'l')
    .replace(/[“”„«»]/g, '"').replace(/[’‘‚]/g, "'");
}

// Wörter sind UND-verknüpft, "in Anführungszeichen" ist eine feste Wortfolge
export function begriffe(anfrage) {
  const aus = [];
  for (const m of falte(anfrage).matchAll(/"([^"]+)"?|[^\s"]+/g)) {
    const t = (m[1] ?? m[0]).trim();
    if (t) aus.push(t);
  }
  return aus;
}

const WORT = /[\p{L}\p{N}]/u;

// 0 = nicht enthalten, 1 = im Wortinneren, 2 = am Wortanfang
export function trefferart(text, begriff) {
  let i = text.indexOf(begriff), art = 0;
  while (i >= 0) {
    if (i === 0 || !WORT.test(text[i - 1])) return 2;
    art = 1;
    i = text.indexOf(begriff, i + 1);
  }
  return art;
}

export class Suche {
  constructor(leser) {
    this.leser = leser;
    this.saetze = leser.tab.saetze;
    this.titel = this.saetze.map((s) => falte(leser.titel(s)));
    this.alles = this.saetze.map((s) =>
      falte(leser.sichtbar(s).filter((f) => leser.feld(f.name).attrs.EXCLUDE !== '1').map((f) => glatt(leser.text(s, f.name))).join('\n')));
    this.felder = new Map();
    this.raenge = new Map();
  }
  spalte(name) {
    if (!this.felder.has(name)) this.felder.set(name, this.saetze.map((s) => falte(glatt(this.leser.text(s, name)))));
    return this.felder.get(name);
  }
  // Position jedes Satzes in der gewünschten Sortierung ('' = Titel, '#' = Datensatznummer).
  // Leere Werte stehen in beiden Richtungen am Ende.
  rang(nach, rueckwaerts = false) {
    const merk = `${rueckwaerts ? '-' : '+'}${nach}`;
    if (!this.raenge.has(merk)) {
      const n = this.saetze.length;
      const rang = new Uint32Array(n);
      let folge = Array.from({ length: n }, (_, i) => i);
      const v = rueckwaerts ? -1 : 1;
      if (nach === '#') { if (rueckwaerts) folge.reverse(); } else {
        const zeit = /^(DATE|TIME|FIX|FLOAT|INT)/.test(this.leser.feld(nach)?.typ || '');
        const key = nach === ''
          ? this.titel.map((t) => t.replace(/^[^\p{L}\p{N}]+/u, ''))
          : zeit ? this.saetze.map((s) => this.leser.roh(s, nach)) : this.spalte(nach);
        const c = new Intl.Collator('de', { numeric: true });
        folge.sort((a, b) => (!key[a] - !key[b]) || v * c.compare(key[a], key[b]) || a - b);
      }
      folge.forEach((i, r) => { rang[i] = r; });
      this.raenge.set(merk, rang);
    }
    return this.raenge.get(merk);
  }
  // Liefert Indizes in this.saetze
  finde({ anfrage = '', feld = '', filterFeld = '', filterWert = '', nach = '', rueckwaerts = false }) {
    const b = begriffe(anfrage);
    const heu = feld ? this.spalte(feld) : this.alles;
    const rang = this.rang(nach, rueckwaerts);
    // Beste Treffer zuerst nur in der Grundeinstellung, eine gewählte Sortierung gilt streng
    const nachGuete = nach === '' && !rueckwaerts;
    const treffer = [];
    for (let i = 0; i < this.saetze.length; i++) {
      if (filterWert && this.leser.roh(this.saetze[i], filterFeld).trim() !== filterWert) continue;
      let punkte = 0, ok = true;
      for (const t of b) {
        const a = trefferart(heu[i], t);
        if (!a) { ok = false; break; }
        const ti = feld ? 0 : trefferart(this.titel[i], t);
        punkte += ti === 2 ? 3 : a === 2 ? 1 : 0;
        if (ti && this.titel[i].startsWith(t)) punkte += 2;
      }
      if (!ok) continue;
      if (b.length === 1 && this.titel[i] === b[0]) punkte += 10;
      treffer.push([i, punkte]);
    }
    treffer.sort((x, y) => (nachGuete ? y[1] - x[1] : 0) || rang[x[0]] - rang[y[0]]);
    return treffer.map((t) => t[0]);
  }
  // Fundstelle, falls der Begriff nicht schon in Titel oder Untertitel zu sehen ist
  fundstelle(i, anfrage, feld = '') {
    const satz = this.saetze[i];
    const sicht = this.titel[i] + '\n' + falte(this.leser.untertitel(satz));
    const fehlt = begriffe(anfrage).find((t) => !sicht.includes(t));
    if (!fehlt) return null;
    for (const f of this.leser.sichtbar(satz)) {
      if (feld && f.name !== feld) continue;
      const text = glatt(this.leser.text(satz, f.name));
      const p = falte(text).indexOf(fehlt);
      if (p < 0) continue;
      const von = Math.max(0, p - 30);
      return { label: f.label, text: (von ? '…' : '') + text.slice(von, p + 90) };
    }
    return null;
  }
  werte(name) {
    const z = new Map();
    for (const s of this.saetze) {
      const w = this.leser.roh(s, name).trim();
      if (w) z.set(w, (z.get(w) || 0) + 1);
    }
    return [...z].sort((a, b) => b[1] - a[1]);
  }
}
