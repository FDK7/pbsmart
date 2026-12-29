import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePb, wendeLogAn, bytesZuText, PbFehler } from '../app/js/pbparser.js';
import { datum, uhrzeit, zahl, textHtml, stempel } from '../app/js/format.js';
import { ansichtFuer, zumSpeichern, Leser } from '../app/js/ansicht.js';
import { Suche, falte, begriffe } from '../app/js/suche.js';
import { alleVerweise, ordneZu } from '../app/js/bilder.js';

const pb = (def, daten) => `<?xml version="1.0" standalone="yes"?>
<PAPBASE VERSION="24094" REORG_COUNT="5" REORG_TIME="20261018T19:15:18">
<PBHEADER>
${def}
</PBHEADER>
${daten}
</PAPBASE>
`;
const log = (inhalt, count = 5) => `<?xml version="1.0"?>\n<PAPBASE_LOG VERSION="24094" REORG_COUNT="${count}" REORG_TIME="20261018T19:15:18">\n${inhalt}`;
const EINFACH = pb('<DBTABDEF ID="1"><FIELDDEF NAME="a" TYPE="STD"></FIELDDEF><FIELDDEF NAME="b" TYPE="STD" EXPR="Kunde->Name"/><FIELDDEF NAME="c" TYPE="DATE"><DATE_ATTR DATE_SEP="." TIME_SEP=":"/></FIELDDEF></DBTABDEF>',
  '<DBTAB ID="1">\n<D/><D/>\n<R>eins\nx &amp; y&#10;z\n20260102</R>\n<R><L ID="8"/><L I="1" ID="2"/>zwei</R>\n<R/>\n</DBTAB>');

test('Datensätze, Nummern, Umbruch im Feld, Verknüpfungen', () => {
  const t = parsePb(EINFACH).tabellen[0];
  assert.deepEqual(t.felder.map((f) => f.name), ['a', 'b', 'c']);
  assert.equal(t.felder[1].attrs.EXPR, 'Kunde->Name');
  assert.deepEqual(t.saetze.map((s) => s.nr), [3, 4, 5]);
  assert.deepEqual(t.saetze[0].werte, ['eins', 'x & y\nz', '20260102']);
  assert.deepEqual(t.saetze[1].links, [{ rel: 0, nr: 8 }, { rel: 1, nr: 2 }]);
  assert.deepEqual(t.saetze[1].werte, ['zwei']);
});
test('CRLF und mehrere Tabellen', () => {
  const s = pb('<DBTABDEF ID="1"><FIELDDEF NAME="a"/></DBTABDEF><DBTABDEF ID="2" NAME="Zwei"><FIELDDEF NAME="b"/></DBTABDEF>', '<DBTAB ID="1"><R>1</R></DBTAB>\n<DBTAB ID="2"><R>2\nx</R></DBTAB>');
  const db = parsePb(s.replace(/\n/g, '\r\n'));
  assert.deepEqual(db.tabellen.map((t) => t.saetze.map((r) => [r.nr, r.werte])), [[[1, ['1']]], [[1, ['2', 'x']]]]);
});
test('Unlesbare und abgeschnittene Dateien werden abgelehnt', () => {
  assert.throws(() => parsePb('irgendwas'), PbFehler);
  assert.throws(() => parsePb(EINFACH.slice(0, -40)), /unvollständig/);
  assert.throws(() => parsePb(log('')), /Begleitdatei/);
});
test('.log: neu, geändert, gelöscht, letzter gewinnt', () => {
  const db = parsePb(EINFACH);
  const st = wendeLogAn(db, log('<A ID="6">neu\n1</A><B ID="3" U="1"/><C ID="3">alt</C><C ID="3">neuer</C><D ID="4"/><C ID="5">halb'));
  assert.deepEqual(st, { passt: true, neu: 1, geaendert: 2, geloescht: 1 });
  assert.deepEqual(db.tabellen[0].saetze.map((s) => [s.nr, s.werte[0]]), [[3, 'neuer'], [5, ''], [6, 'neu']]);
});
test('.log: fremder Stand wird ignoriert, alte Kopfzeile gelesen', () => {
  const db = parsePb(EINFACH);
  assert.equal(wendeLogAn(db, log('<D ID="3"/>', 4)).passt, false);
  assert.equal(db.tabellen[0].saetze.length, 3);
  assert.equal(wendeLogAn(db, '<PAPBASE_LOG REORG_COUNT="5" REORG_TIME="20261018T19:15:18"/>\n<D ID="3"/>').geloescht, 1);
});
test('Zeichensatz', () => {
  assert.equal(bytesZuText(new Uint8Array([0xc3, 0xa4])), 'ä');
  assert.equal(bytesZuText(new Uint8Array([0xe4, 0x20])), 'ä ');
});
test('Formate', () => {
  assert.equal(datum('20260102'), '02.01.2026');
  assert.equal(datum('20260102', { NOZERO: '1', MONTH_NAME: '1' }), '2. Januar 2026');
  assert.equal(datum('ca. 1950'), 'ca. 1950');
  assert.equal(uhrzeit('9:45:17', { TIME_FORMAT: '1' }), '09:45');
  assert.equal(zahl('1234567.5', { POINTC: ',', GROUPC: '.', GROUP: '3', PRECISION: '2', ZEROFILL: '1' }), '1.234.567,50');
  assert.equal(zahl('1000', { POINTC: ',', PRECISION: '0' }), '1000');
  assert.equal(stempel('20261018T9:05:18'), '18.10.2026, 09:05');
});
test('Feldtext kann kein HTML einschleusen', () => {
  const h = textHtml('<u>ok</u>|<img src=x onerror=alert(1)>|a\tb|• p');
  assert.match(h, /<u>ok<\/u>/);
  assert.doesNotMatch(h, /<img/);
  assert.match(h, /<ul><li>p<\/li><\/ul>/);
});
const LIT = pb('<DBTABDEF ID="1"><FIELDDEF NAME="verf"/><FIELDDEF NAME="j"/><FIELDDEF NAME="ti"/><FIELDDEF NAME="ov"/><FIELDDEF NAME="de"/><FIELDDEF NAME="dst"/><FIELDDEF NAME="ExtDatInh"/><FIELDDEF NAME="ExtDat" TYPE="FILEREF"/></DBTABDEF>',
  '<DBTAB ID="1"><R>Weiß, É.\n1990\nDie Straße\nKöln\nsport\nbk\nText</R><R>• Straßenbau\n--\n--\n\n\nsk</R><R>A\n2001\nGroßstraßen\n\nsyntax\nbk</R></DBTAB>');
test('Literaturvorlage', () => {
  const t = parsePb(LIT).tabellen[0];
  const l = new Leser(t, ansichtFuer(t));
  assert.equal(l.titel(t.saetze[0]), 'Die Straße');
  assert.equal(l.untertitel(t.saetze[0]), 'Weiß, É. · 1990');
  assert.equal(l.titel(t.saetze[1]), 'Straßenbau');
  assert.ok(!l.sichtbar(t.saetze[0]).some((f) => f.name === 'ExtDatInh'), 'Vorgabewert ohne Datei bleibt verborgen');
  const g = zumSpeichern(ansichtFuer(t));
  g.felder = g.felder.filter((f) => f.name !== 'de');
  g.felder[0].label = 'X'; g.unter = ['weg', 'j'];
  const a = ansichtFuer(t, g);
  assert.equal(a.felder[0].label, 'X');
  assert.deepEqual(a.unter, ['j']);
  assert.equal(a.felder.at(-1).name, 'de');
});
test('Suche', () => {
  const t = parsePb(LIT).tabellen[0];
  const s = new Suche(new Leser(t, ansichtFuer(t)));
  assert.equal(falte('Éß„'), 'ess"');
  assert.deepEqual(begriffe('„Die Straße“ köln'), ['die strasse', 'koln']);
  assert.deepEqual(s.finde({ anfrage: 'strasse' }), [1, 0, 2], 'Titelanfang, dann Wortanfang, dann Wortinneres');
  assert.deepEqual(s.finde({ anfrage: 'weiss sport' }), [0]);
  assert.deepEqual(s.finde({ anfrage: 'text' }), []);
  assert.deepEqual(s.finde({ anfrage: 'syntax', feld: 'de' }), [2]);
  assert.deepEqual(s.finde({ nach: 'j' }), [0, 2, 1], 'leere Werte zuletzt');
  assert.deepEqual(s.finde({ nach: 'j', rueckwaerts: true }), [2, 0, 1], 'auch rückwärts leere Werte zuletzt');
  assert.deepEqual(s.finde({ rueckwaerts: true }), [1, 2, 0]);
  assert.deepEqual(s.finde({ nach: '#', rueckwaerts: true }), [2, 1, 0]);
  assert.deepEqual(s.finde({ anfrage: 'strasse', nach: 'j', rueckwaerts: true }), [2, 0, 1], 'gewählte Sortierung schlägt Trefferqualität');
  assert.equal(s.fundstelle(0, 'koln').label, 'Ort und Verlag');
});
test('Bildverweise und Zuordnung', () => {
  const t = parsePb(pb('<DBTABDEF ID="1"><FIELDDEF NAME="Name"/><FIELDDEF NAME="Bild" TYPE="PICREF"><PIC_ATTR COPY="1" COPY_PATH="Bilder"/></FIELDDEF><FIELDDEF NAME="Gallery_Images" TYPE="STRING"/><FIELDDEF NAME="Datei" TYPE="FILEREF"/></DBTABDEF>',
    '<DBTAB ID="1"><R>A\nJäger.PNG\na.png;1,2,3,4;b (1).png;5.5,-6,7,8;\nx.pdf</R><R>B\nC:\\Fotos\\Z.jpg</R></DBTAB>'));
  const keys = alleVerweise(t);
  assert.deepEqual([...keys].sort(), ['bilder/a.png', 'bilder/b (1).png', 'bilder/jäger.png', 'z.jpg']);
  const d = (p) => ({ pfad: p });
  const m = ordneZu(keys, [d('P/alt/Bilder/a.png'), d('P/Bilder/a.png'), d('P/Anderes/a.png'), d('P/Bilder/Ja\u0308ger.png'), d('P/z.jpg'), d('P/fremd.png')], 'P/');
  assert.deepEqual([...m].map(([k, v]) => [k, v.pfad]).sort(), [['bilder/a.png', 'P/Bilder/a.png'], ['bilder/jäger.png', 'P/Bilder/Ja\u0308ger.png'], ['z.jpg', 'P/z.jpg']]);
  assert.equal(ordneZu(keys, [d('a.png')]).get('bilder/a.png').pfad, 'a.png', 'einzeln gewählte Dateien ohne Ordner');
  const l = new Leser(t.tabellen[0], ansichtFuer(t.tabellen[0]));
  const s = t.tabellen[0].saetze[0];
  assert.equal(l.hauptbild(s, new Set(['bilder/b (1).png'])).name, 'b (1).png');
  assert.equal(l.hauptbild(s, keys).feld, 'Bild');
  assert.equal(l.hauptbild(s, new Set()), null);
});
