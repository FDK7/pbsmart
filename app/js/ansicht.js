// Ansicht = welche Felder wie heißen, wo sie stehen und was in der Trefferliste erscheint.
import { anzeige, glatt } from './format.js';
import { istBildfeld, istGalerie, verweise } from './bilder.js';

export const GRUPPEN = { haupt: 'Hauptbereich', mehr: 'Weitere Angaben', verw: 'Verwaltung', aus: 'Ausblenden' };

// Vorlage für den Literaturkatalog; Namen nach den Info-Karten der Datenbank.
// [Feld, Anzeigename, Gruppe, nur zeigen wenn dieses Feld gefüllt ist]
const LITERATUR = {
  titel: 'ti', unter: ['verf', 'j', 'pt'], filter: 'pt', schlagwort: 'de', leer: ['--'],
  mehrName: 'Erwerb und Bestand',
  arten: [{ feld: 'dst', werte: ['sk', 'swk'], titel: 'verf', unter: ['de'], name: 'Schlagwortkarte' }],
  felder: [
    ['ti', 'Titel', 'haupt'], ['verf', 'Verfasser', 'haupt'], ['j', 'Jahr', 'haupt'], ['pt', 'Publikationstyp', 'haupt'],
    ['ArabTitel', 'Titel (arabisch)', 'haupt'], ['HebrTitel', 'Titel (hebräisch)', 'haupt'], ['JapTitel', 'Titel (japanisch)', 'haupt'],
    ['ov', 'Ort und Verlag', 'haupt'], ['kap', 'Kapitel', 'haupt'], ['se', 'Reihe', 'haupt'], ['t', 'Gesamtangabe (Import)', 'haupt'],
    ['pp', 'Umfang', 'haupt'], ['fo', 'Format', 'haupt'], ['de', 'Schlagwörter', 'haupt'], ['ko', 'Kommentar', 'haupt'],
    ['txt', 'Exzerpte und Zitate', 'haupt'], ['sem', 'Inhaltliche Vermerke', 'haupt'], ['lg', 'Sprache', 'haupt'],
    ['übers', 'Übersetzung', 'haupt'], ['bio', 'Biographisches', 'haupt'], ['ISBN', 'ISBN', 'haupt'],
    ['url', 'Web-Adresse', 'haupt'], ['url2', 'Web-Adresse 2', 'haupt'], ['url3', 'Web-Adresse 3', 'haupt'],
    ['Bild', 'Bild', 'haupt'], ['Bild2', 'Bild 2', 'haupt'],
    ['bb', 'Bibliographie/Bibliothek', 'mehr'], ['q', 'Quelle', 'mehr'], ['e_d', 'Erworben am', 'mehr'], ['pr', 'Preis', 'mehr'],
    ['erw', 'Erworben', 'mehr'], ['zust', 'Zustand', 'mehr'], ['abg', 'Zurückgegeben', 'mehr'], ['rel', 'Relevanz', 'mehr'], ['listen', 'Literaturlisten', 'mehr'],
    ['ExtDat', 'Datei', 'verw'], ['ExtDatInh', 'Dateiinhalt', 'verw', 'ExtDat'],
    ['ExtDat_2', 'Datei 2', 'verw'], ['ExtDatInh_2', 'Dateiinhalt 2', 'verw', 'ExtDat_2'],
    ['ExtDat_Exz', 'Exzerpt-Datei', 'verw'], ['ExtDat_4', 'Buch-Datei', 'verw'], ['ExtDat_5_nasw', 'Buch-Datei (Nicht-Fachbuch)', 'verw'],
    ['da', 'Angelegt am', 'verw'], ['geä', 'Geändert am', 'verw'], ['dst', 'Datensatztyp', 'verw'], ['cd', 'Hierarchie', 'verw'],
    ['primschl', 'Schlüssel', 'verw'], ['Markierung', 'Markierung', 'verw'], ['Alarm', 'Alarm', 'verw'],
  ],
};

const TEXTTYP = new Set(['STD', 'STRING']);

function allgemein(tab) {
  const f = tab.felder;
  const text = f.filter((x) => TEXTTYP.has(x.typ) && !istGalerie(x) && x.attrs.NOT_IN_FORM !== '1');
  return {
    titel: (text[0] || f[0])?.name || '', unter: text.slice(1, 3).map((x) => x.name),
    filter: f.find((x) => x.attrs.ENUM && text.includes(x))?.name || '',
    schlagwort: '', leer: [], mehrName: GRUPPEN.mehr, arten: [],
    felder: f.map((x) => ({
      name: x.name, label: istGalerie(x) ? 'Galerie' : x.name,
      gruppe: istBildfeld(x) ? 'haupt' : x.attrs.NOT_IN_FORM === '1' || /^[duc]$/.test(x.attrs.STDFIELD || '') ? 'verw' : 'haupt',
    })),
  };
}

export function standardAnsicht(tab) {
  const da = new Set(tab.felder.map((f) => f.name));
  const basis = allgemein(tab);
  if (!['verf', 'ti', 'j', 'ov'].every((n) => da.has(n))) return basis;
  const felder = LITERATUR.felder.filter((f) => da.has(f[0])).map(([name, label, gruppe, mit]) => ({ name, label, gruppe, mit }));
  const bekannt = new Set(felder.map((f) => f.name));
  return {
    ...basis, ...LITERATUR,
    unter: LITERATUR.unter.filter((n) => da.has(n)),
    filter: da.has(LITERATUR.filter) ? LITERATUR.filter : '',
    schlagwort: da.has(LITERATUR.schlagwort) ? LITERATUR.schlagwort : '',
    arten: LITERATUR.arten.filter((a) => da.has(a.feld)),
    felder: [...felder, ...basis.felder.filter((f) => !bekannt.has(f.name))],
  };
}

// Gespeicherte Anpassungen über die Vorlage legen; geänderte Tabellenstruktur wird toleriert
export function ansichtFuer(tab, gespeichert) {
  const a = standardAnsicht(tab);
  if (!gespeichert) return a;
  const da = new Set(tab.felder.map((f) => f.name));
  const alt = new Map(a.felder.map((f) => [f.name, f]));
  const felder = gespeichert.felder.filter((f) => alt.has(f.name)).map((f) => ({ ...alt.get(f.name), label: f.label, gruppe: f.gruppe }));
  const fertig = new Set(felder.map((f) => f.name));
  return {
    ...a,
    titel: da.has(gespeichert.titel) ? gespeichert.titel : a.titel,
    unter: gespeichert.unter.filter((n) => da.has(n)),
    filter: da.has(gespeichert.filter) ? gespeichert.filter : '',
    felder: [...felder, ...a.felder.filter((f) => !fertig.has(f.name))],
  };
}

export const zumSpeichern = (a) => ({
  titel: a.titel, unter: a.unter, filter: a.filter,
  felder: a.felder.map(({ name, label, gruppe }) => ({ name, label, gruppe })),
});

// Auswahlliste "a|a - Aufsatz (unselbst. Veröff.)" -> Map a => Aufsatz
function auswahl(feld) {
  const m = new Map();
  for (const z of (feld.attrs.ENUM || '').split('\n')) {
    const i = z.indexOf('|');
    if (i < 0) continue;
    const wert = z.slice(0, i).trim();
    let text = z.slice(i + 1).trim();
    if (text.startsWith(wert + ' - ')) text = text.slice(wert.length + 3);
    m.set(wert, text.replace(/\s*\([^)]*\)\s*$/, '') || wert);
  }
  return m;
}

// Verbindet Tabelle und Ansicht zu schnellen Zugriffen auf Feldwerte
export class Leser {
  constructor(tab, ansicht) {
    this.tab = tab;
    this.ansicht = ansicht;
    this.index = new Map(tab.felder.map((f, i) => [f.name, i]));
    this.enums = new Map(tab.felder.filter((f) => f.attrs.ENUM).map((f) => [f.name, auswahl(f)]));
    this.leer = new Set(ansicht.leer);
  }
  feld(name) { return this.tab.felder[this.index.get(name)]; }
  roh(satz, name) {
    const w = satz.werte[this.index.get(name)];
    return w === undefined || this.leer.has(w.trim()) ? '' : w;
  }
  text(satz, name) { return anzeige(this.feld(name), this.roh(satz, name)); }
  lesbar(name, wert) { return this.enums.get(name)?.get(wert) || wert; }
  art(satz) { return this.ansicht.arten.find((a) => a.werte.includes(this.roh(satz, a.feld))); }
  titelFeld(satz) {
    const n = this.art(satz)?.titel || this.ansicht.titel;
    if (this.roh(satz, n).trim()) return n;
    return this.ansicht.unter.find((u) => this.roh(satz, u).trim()) || n;
  }
  titel(satz) { return glatt(this.text(satz, this.titelFeld(satz))).replace(/^•\s*/, '') || `(ohne Titel, Nr. ${satz.nr})`; }
  untertitel(satz) {
    const art = this.art(satz), tf = this.titelFeld(satz);
    const teile = (art?.unter || this.ansicht.unter).filter((n) => n !== tf)
      .map((n) => glatt(this.lesbar(n, this.text(satz, n)))).filter(Boolean);
    return [art?.name, ...teile].filter(Boolean).join(' · ');
  }
  bilder(satz, name) { return verweise(this.tab, this.feld(name), this.roh(satz, name)); }
  // Erstes Bild des Satzes, das auf dem Gerät liegt: { feld, name, key }
  hauptbild(satz, vorhanden) {
    if (!vorhanden.size) return null;
    this.bildfelder ??= this.ansicht.felder.filter((f) => f.gruppe !== 'aus' && istBildfeld(this.feld(f.name)))
      .sort((a, b) => istGalerie(this.feld(a.name)) - istGalerie(this.feld(b.name)));
    for (const f of this.bildfelder)
      for (const v of this.bilder(satz, f.name)) if (vorhanden.has(v.key)) return { feld: f.name, ...v };
    return null;
  }
  // Sichtbare, gefüllte Felder eines Satzes in Anzeigereihenfolge
  sichtbar(satz) {
    return this.ansicht.felder.filter((f) => f.gruppe !== 'aus' && this.roh(satz, f.name).trim() && (!f.mit || this.roh(satz, f.mit).trim()));
  }
}
