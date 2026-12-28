// Erzeugt eine künstliche Literaturdatenbank samt .log. Aufruf: node tools/testdb.mjs [Anzahl]
import { writeFileSync, mkdirSync } from 'node:fs';
const N = Number(process.argv[2] || 15000);
let z = 42;
const zufall = (n) => (z = (z * 1103515245 + 12345) % 2147483648, (z >>> 12) % n);
const aus = (a) => a[zufall(a.length)];
const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const FELDER = 'verf j pt ti t ov kap se pp fo pr bb listen abg q e_d de ko txt sem lg übers bio dst cd ExtDatInh ExtDat ExtDatInh_2 ExtDat_2 url da geä Bild ExtDat_Exz ExtDat_4 Markierung Alarm erw zust rel primschl ArabTitel HebrTitel JapTitel Bild2 ISBN url2 url3 ExtDat_5_nasw'.split(' ');
const TYP = { url: 'URL', url2: 'URL', url3: 'URL', Bild: 'PICREF', Bild2: 'PICREF', Alarm: 'DATE', geä: 'DATETIME', ExtDat: 'FILEREF', ExtDat_2: 'FILEREF', ExtDat_Exz: 'FILEREF', ExtDat_4: 'FILEREF', ExtDat_5_nasw: 'FILEREF' };
const NACH = ['Müller', 'Šimánek', 'Lefèvre', 'Østergård', 'Weiß', 'García', 'Yılmaz', 'Nowak', 'Brandt', 'Köhler', 'Tanaka', 'O’Neill', 'Çelik', 'Förster', 'Adler'];
const VOR = ['Anna', 'José', 'Émile', 'Karin', 'Björn', 'Mei', 'Paul', 'Zoë', 'Ulrich', 'Nadia'];
const A = ['Kleine', 'Neue', 'Vergleichende', 'Historische', 'Angewandte', 'Allgemeine', 'Moderne', 'Kritische'];
const B = ['Grammatik', 'Phonologie', 'Syntax', 'Wortbildung', 'Semantik', 'Lexikographie', 'Typologie', 'Stilistik', 'Straßenkunde', 'Übersetzungslehre'];
const C = ['des Türkischen', 'der Fachsprachen', 'im 19. Jahrhundert', 'für Anfänger', 'des Französischen', 'der Dialekte', 'des Japanischen', 'und Sprachwandel'];
const ORT = ['Berlin: Musterverlag', 'Köln: Beispiel & Söhne', 'Paris: Éditions Exemple', 'Tübingen: Probe'];
const SW = ['syntax', 'phon.', 'semantik', 'türk.', 'franz.', 'lexikon', 'typologie', 'didaktik', 'sport', 'philos.'];
const SATZ = ['Der Begriff wird hier enger gefasst.', 'Siehe auch das Kapitel zur Wortstellung.', '<b>Wichtig</b> für den Vergleich.', 'Die Beispiele sind gut gewählt.', '• erster Punkt', '• zweiter Punkt'];

function buch(i) {
  const t = String(1 + zufall(28)).padStart(2, '0'), m = String(1 + zufall(12)).padStart(2, '0'), j = 1995 + zufall(31);
  const r = {
    verf: `${aus(NACH)}, ${aus(VOR)}` + (zufall(4) ? '' : `; ${aus(NACH)}, ${aus(VOR)}`), j: String(1950 + zufall(76)),
    pt: aus(['b', 'b', 'b', 'a', 'zta', 'zs']), ti: `${aus(A)} ${aus(B)} ${aus(C)}. Band ${i}`, ov: aus(ORT), pp: String(80 + zufall(700)),
    fo: aus(['Tb.', 'geb.', 'Br.']), pr: `eur ${5 + zufall(80)}`, bb: 'wpr priv.', de: `${aus(SW)} ${aus(SW)}`, dst: 'bk',
    ExtDatInh: 'Text', ExtDatInh_2: 'InhVerz', da: `${j}.${m}.${t}`, geä: `${j}${m}${t}T${zufall(24)}:${String(zufall(60)).padStart(2, '0')}:00`,
  };
  if (!zufall(3)) r.txt = Array.from({ length: 1 + zufall(12) }, () => aus(SATZ)).join('|');
  if (!zufall(10)) r.url = `https://example.org/buch/${i}`;
  if (!zufall(25)) r.ExtDat = `Scan ${i}.pdf`;
  if (!zufall(50)) r.JapTitel = '日本語のガイド';
  if (!zufall(50)) r.ArabTitel = 'كِتَاب النحو';
  return r;
}
const zeile = (r) => x(FELDER.map((f) => r[f] || '').join('\n').replace(/\n+$/, ''));
const kopf = 'VERSION="25054" REORG_COUNT="7" REORG_TIME="20261201T12:00:00"';
const def = FELDER.map((f) => {
  const mehr = f === 'pt' ? ' ENUM="--&#10;a|a - Aufsatz (unselbst. Veröff.)&#10;b|b - Buch (selbständige Veröffentlichung)&#10;zs|zs - Zeitschrift&#10;zta|zta - Zeitschriftenartikel"' : '';
  const kind = f === 'geä' ? '<DATE_ATTR DATE_SEP="." TIME_SEP=":" YEAR_FIRST="1" MONTH_FIRST="1" TIME_FORMAT="1"/>' : '';
  return `<FIELDDEF NAME="${f}" TYPE="${TYP[f] || 'STD'}"${mehr}>${kind}</FIELDDEF>`;
}).join('\n');
const saetze = [];
for (let i = 1; i <= N; i++) saetze.push(i % 100 === 0 ? '<D/>' : `<R>${zeile(buch(i))}</R>`);

const ordner = new URL('../testdaten/', import.meta.url);
mkdirSync(ordner, { recursive: true });
const pb = `<?xml version="1.0" standalone="yes"?>\n<PAPBASE ${kopf}>\n<PBHEADER>\n<DBTABDEF ID="1">\n${def}\n</DBTABDEF>\n</PBHEADER>\n<DBTAB ID="1">\n${saetze.join('\n')}\n</DBTAB>\n</PAPBASE>\n`;
writeFileSync(new URL('LitTest.pb', ordner), pb);
const neu = { ...buch(N + 1), ti: 'Nur im Log: neuer Titel' }, geaendert = { ...buch(1), ti: 'Nur im Log: geänderter Titel' };
writeFileSync(new URL('LitTest.log', ordner), `<?xml version="1.0" standalone="yes"?>\n<PAPBASE_LOG ${kopf}>\n<LOGIN U="1" USER="Test" COMP="PC" C="20261202T9:00:00"/>\n<ID ID="${N + 1}"/><A ID="${N + 1}">${zeile(neu)}</A>\n<B ID="1" U="1"/><C ID="1">${zeile(geaendert)}</C>\n<D ID="2"/>\n`);
console.log(`testdaten/LitTest.pb: ${N} Plätze, ${(Buffer.byteLength(pb) / 1e6).toFixed(1)} MB, dazu LitTest.log`);
