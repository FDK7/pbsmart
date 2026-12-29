import { parsePb, wendeLogAn, bytesZuText, PbFehler } from './pbparser.js';
import { ansichtFuer, zumSpeichern, Leser, GRUPPEN } from './ansicht.js';
import { Suche } from './suche.js';
import { glatt, textHtml, stempel } from './format.js';
import { bildtyp, istBildfeld, alleVerweise, ordneZu, verkleinere } from './bilder.js';
import * as speicher from './speicher.js';

const $ = (id) => document.getElementById(id);
function el(tag, eigenschaften = {}, ...kinder) {
  const e = Object.assign(document.createElement(tag), eigenschaften);
  e.append(...kinder.filter((k) => k !== null && k !== undefined));
  return e;
}

const SEITE = 60;
const z = { info: null, db: null, tab: null, ansicht: null, leser: null, suche: null, treffer: [], gezeigt: 0, i: 0, bilder: new Set(), rueckwaerts: false };

/* ---------- Meldungen ---------- */
let meldungUhr;
function melde(text, dauer = 5000) {
  $('meldung').textContent = text;
  $('meldung').hidden = false;
  clearTimeout(meldungUhr);
  if (dauer) meldungUhr = setTimeout(() => { $('meldung').hidden = true; }, dauer);
}
$('meldung').onclick = () => { $('meldung').hidden = true; };
const fehlertext = (e) => (e instanceof PbFehler ? e.message
  : e?.name === 'QuotaExceededError' ? 'Auf dem Gerät ist nicht genug Speicher frei.'
  : e?.name === 'NotReadableError' || e?.name === 'NotFoundError' ? 'Die Datei ließ sich nicht öffnen. Liegt sie in der Cloud, lade sie in der Dateien-App zuerst herunter.'
  : `Unerwarteter Fehler: ${e?.message || e}`);

function frage(text, ja) {
  return new Promise((fertig) => {
    const d = $('frage');
    $('frage-text').textContent = text;
    $('frage-ja').textContent = ja;
    d.returnValue = '';
    $('frage-ja').onclick = () => d.close('ja');
    $('frage-nein').onclick = () => d.close('');
    d.onclose = () => fertig(d.returnValue === 'ja');
    d.showModal();
  });
}

/* ---------- Schirme; der Verlauf trägt die Zurück-Geste ---------- */
function zeige(s) {
  for (const n of ['dbs', 'liste', 'satz', 'bild', 'ansicht']) $(`s-${n}`).hidden = n !== s;
}
function gehe(s, extra = {}) {
  history.pushState({ s, ...extra }, '');
  zeichne(history.state);
}
function zeichne(st) {
  let s = st?.s || 'liste';
  if (!z.db) s = 'dbs';
  if ((s === 'satz' || s === 'bild') && !z.treffer.length) s = 'liste';
  const vomBild = !$('s-bild').hidden;
  zeige(s);
  if (s === 'bild') { zeichneBild(st); return; }
  if (s === 'satz' && vomBild && st.i === z.i) return; // Leseposition behalten
  if (s === 'dbs') zeichneDbs().catch((e) => melde(fehlertext(e)));
  if (s === 'satz') { z.i = Math.min(st.i ?? z.i, z.treffer.length - 1); zeichneSatz(); }
  if (s === 'ansicht') zeichneAnsicht();
}
window.addEventListener('popstate', (e) => {
  if (ansichtGeaendert) uebernimmAnsicht();
  zeichne(e.state);
});
for (const id of ['dbs-zurueck', 'satz-zurueck', 'bild-zurueck', 'ansicht-zurueck']) $(id).onclick = () => history.back();

/* ---------- Datenbanken ---------- */
async function zeichneDbs() {
  const infos = (await speicher.liste()).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  $('dbs-zurueck').hidden = !z.db;
  // Nur die passende Anleitung zeigen; auf unbekannten Geräten beide
  const installiert = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  $('installieren-ios').hidden = installiert || /Android/.test(navigator.userAgent);
  $('installieren-android').hidden = installiert || /iPhone|iPad/.test(navigator.userAgent);
  $('dbs-liste').replaceChildren(...infos.map((info) => el('div', { className: 'db' },
    el('button', { className: 'oeffnen', onclick: () => oeffneUndZeige(info) },
      el('b', { textContent: info.name }),
      el('small', { textContent: `${info.anzahl.toLocaleString('de')} Datensätze${info.bilder ? `, ${info.bilder.toLocaleString('de')} ${info.bilder === 1 ? 'Bild' : 'Bilder'}` : ''}` }),
      el('small', { textContent: `Stand ${stempel(info.reorgTime)}${info.mitLog ? ' + .log' : ''}` })),
    el('button', { className: 'weg', textContent: 'Entfernen', onclick: () => entferne(info) }))));
}

async function oeffneUndZeige(info) {
  try {
    if (z.info?.id !== info.id) await oeffne(info);
    // Listenschirm liegt im Verlauf immer ganz unten
    if (history.state?.s === 'dbs') history.back(); else zeichne({ s: 'liste' });
  } catch (e) { melde(fehlertext(e)); }
}

async function entferne(info) {
  if (!await frage(`„${info.name}“ von diesem Gerät entfernen? Das Original bleibt erhalten.`, 'Entfernen')) return;
  try {
    await speicher.loeschen(info.id);
    if (z.info?.id === info.id) { z.db = z.info = null; z.treffer = []; vergissBilder(); }
    await zeichneDbs();
  } catch (e) { melde(fehlertext(e)); }
}

function lies(daten) {
  const db = parsePb(daten.pb);
  const log = daten.log ? wendeLogAn(db, daten.log) : null;
  return { db, log };
}

async function oeffne(info) {
  const daten = await speicher.texte(info.id);
  if (!daten) throw new PbFehler('Die gespeicherte Datenbank fehlt. Bitte lade sie erneut.');
  const { db } = lies(daten);
  const keys = await speicher.bildKeys(info.id);
  z.info = info;
  z.db = db;
  vergissBilder(keys);
  await speicher.merkerSetzen('zuletzt', info.id);
  $('db-knopf').textContent = info.name;
  $('tabelle').replaceChildren(...db.tabellen.map((t, i) => el('option', { value: String(i), textContent: t.name || info.name })));
  $('tabelle').hidden = db.tabellen.length < 2;
  await waehleTabelle(0);
}

const teile = (name) => { const m = /^(.*)\.([^.]+)$/.exec(name.normalize('NFC')); return m ? [m[1], m[2].toLowerCase()] : [name, '']; };

const pfad = (d) => (d.webkitRelativePath || d.name).normalize('NFC');
const ordnerVon = (d) => pfad(d).slice(0, pfad(d).lastIndexOf('/') + 1);

$('laden').onclick = () => $('datei').click();
$('laden-ordner').onclick = () => $('ordner').click();
for (const id of ['datei', 'ordner']) $(id).onchange = async () => {
  // Sicherungen (backup.1 …) und versteckte Dateien im gewählten Ordner übergehen
  const dateien = [...$(id).files].filter((d) => !d.name.startsWith('.') && !/\/backup\.\d+\//i.test(pfad(d)));
  const leer = !$(id).files.length;
  $(id).value = '';
  if (leer) return;
  $('laden').disabled = $('laden-ordner').disabled = true;
  try {
    const pbs = dateien.filter((d) => teile(d.name)[1] === 'pb');
    const logs = dateien.filter((d) => teile(d.name)[1] === 'log');
    const bilder = dateien.filter((d) => bildtyp(d.name)).map((d) => ({ pfad: pfad(d), datei: d }));
    if (!pbs.length && bilder.length) {
      if (!z.db) throw new PbFehler('Lade zuerst die Datenbank, zu der die Bilder gehören.');
      const b = await ladeBilder(z.info, z.db, bilder, '');
      vergissBilder(await speicher.bildKeys(z.info.id));
      richteEin();
      await zeichneDbs();
      melde(`${bildText(b) || 'Keins der Bilder kommt in dieser Datenbank vor.'} Datenbank: „${z.info.name}“.`, 9000);
      return;
    }
    if (!pbs.length) throw new PbFehler('Es war keine .pb-Datei dabei. Bitte wähle die Hauptdatei der Datenbank aus.');
    let letzte = null;
    for (const d of pbs) letzte = (await importiere(d, logs, bilder)) || letzte;
    if (letzte) {
      navigator.storage?.persist?.().catch(() => {});
      z.info = null;
      await oeffneUndZeige(letzte);
    }
  } catch (e) {
    melde(fehlertext(e), 9000);
  } finally {
    $('laden').disabled = $('laden-ordner').disabled = false;
  }
};

// Übernimmt die von der Datenbank benutzten Bilder verkleinert; Unverändertes wird übersprungen
async function ladeBilder(info, db, dateien, pbOrdner) {
  const keys = alleVerweise(db);
  const da = new Set(await speicher.bildKeys(info.id));
  const weg = [...da].filter((k) => !keys.has(k));
  if (weg.length) await speicher.bilderLoeschen(info.id, weg);
  const paare = ordneZu(keys, dateien, pbOrdner);
  const erg = { gesamt: keys.size, da: 0, unlesbar: 0 };
  let i = 0;
  for (const [key, { datei }] of paare) {
    i++;
    const quelle = `${datei.size}/${datei.lastModified}`;
    if (da.has(key) && (await speicher.mini(info.id, key))?.quelle === quelle) continue;
    melde(`Bild ${i} von ${paare.size} wird übernommen …`, 0);
    let klein;
    try { klein = await verkleinere(datei); } catch (e) {
      console.warn(key, e);
      erg.unlesbar++;
      continue;
    }
    await speicher.bildSetzen(info.id, key, klein, quelle);
  }
  erg.da = info.bilder = (await speicher.bildKeys(info.id)).length;
  await speicher.infoSetzen(info);
  return erg;
}
const bildText = (b) => (b.da || b.unlesbar
  ? `${b.da} von ${b.gesamt} Bildern auf dem Gerät.${b.unlesbar ? ` ${b.unlesbar} ließen sich nicht lesen.` : ''}` : '');

async function importiere(datei, logs, bilder) {
  melde(`„${datei.name}“ wird eingelesen …`, 0);
  await new Promise((r) => setTimeout(r, 30)); // Meldung erst zeichnen lassen
  const name = teile(datei.name)[0];
  const id = name.toLowerCase();
  const logDatei = logs.find((l) => teile(l.name)[0].toLowerCase() === id && ordnerVon(l) === ordnerVon(datei));
  const daten = { pb: bytesZuText(await datei.arrayBuffer()), log: logDatei ? bytesZuText(await logDatei.arrayBuffer()) : '' };
  const { db, log } = lies(daten);
  if (log && !log.passt) daten.log = '';

  const alt = (await speicher.liste()).find((i) => i.id === id);
  if (alt && (db.reorgCount < alt.reorgCount || (db.reorgCount === alt.reorgCount && alt.mitLog && !daten.log))) {
    $('meldung').hidden = true;
    const grund = db.reorgCount < alt.reorgCount
      ? `Die gewählte Datei ist älter (Stand ${stempel(db.reorgTime)}) als die auf dem Gerät (${stempel(alt.reorgTime)}).`
      : 'Die Fassung auf dem Gerät enthält Änderungen aus einer .log-Datei, die jetzt fehlt oder nicht passt.';
    if (!await frage(`${grund} „${name}“ trotzdem ersetzen?`, 'Ersetzen')) return null;
  }
  const info = {
    id, name, reorgCount: db.reorgCount, reorgTime: db.reorgTime, mitLog: !!daten.log,
    anzahl: db.tabellen.reduce((n, t) => n + t.saetze.length, 0), geladen: Date.now(), bilder: 0,
  };
  await speicher.ablegen(info, daten);
  let bildFehler = '', b = null;
  try { b = await ladeBilder(info, db, bilder, ordnerVon(datei)); } catch (e) { bildFehler = ` Bilder unvollständig: ${fehlertext(e)}`; }
  let text = `${info.anzahl.toLocaleString('de')} Datensätze geladen.`;
  if (log?.passt) {
    const n = log.neu + log.geaendert + log.geloescht;
    text += n ? ` ${n} ${n === 1 ? 'Änderung' : 'Änderungen'} aus dem .log übernommen.` : ' Das .log enthielt keine Änderungen.';
  } else if (log) text += ' Das .log gehört zu einem anderen Stand und wurde ignoriert. Räume die Datenbank in Papyrus auf und lade sie neu.';
  if (b && bildText(b)) text += ` ${bildText(b)}`;
  text += bildFehler;
  melde(text, log && !log.passt ? 12000 : 5000);
  return info;
}

/* ---------- Tabelle, Suche, Trefferliste ---------- */
async function waehleTabelle(i) {
  z.tab = z.db.tabellen[i];
  z.ansicht = ansichtFuer(z.tab, await speicher.ansicht(z.info.id, z.tab.id));
  $('tabelle').value = String(i);
  $('suche').value = '';
  richteEin();
}

function option(wert, text) { return el('option', { value: wert, textContent: text }); }

function richteEin() {
  const vorher = { feld: $('feld').value, sort: $('sortierung').value };
  z.leser = new Leser(z.tab, z.ansicht);
  z.suche = new Suche(z.leser);
  const label = new Map(z.ansicht.felder.map((f) => [f.name, f.label]));
  const sichtbar = z.ansicht.felder.filter((f) => f.gruppe !== 'aus');
  $('feld').replaceChildren(option('', 'Alle Felder'), ...sichtbar.map((f) => option(f.name, f.label)));
  const nach = [...new Set([...z.ansicht.unter, ...z.tab.felder.filter((f) => f.attrs.STDFIELD === 'd').map((f) => f.name)])];
  $('sortierung').replaceChildren(option('', `Nach ${label.get(z.ansicht.titel) || 'Titel'}`),
    ...nach.filter((n) => n !== z.ansicht.titel).map((n) => option(n, `Nach ${label.get(n)}`)), option('#', 'Nach Datensatznummer'));
  for (const [id, w] of [['feld', vorher.feld], ['sortierung', vorher.sort]]) {
    $(id).value = w;
    if ($(id).selectedIndex < 0) $(id).value = '';
  }
  const ff = z.ansicht.filter;
  $('filter').replaceChildren(option('', label.get(ff) || 'Filter'),
    ...(ff ? z.suche.werte(ff).map(([w, n]) => option(w, `${glatt(z.leser.lesbar(ff, w))} (${n})`)) : []));
  $('filter').hidden = !ff || $('filter').options.length < 2;
  sucheNeu();
}

function sucheNeu() {
  z.treffer = z.suche.finde({
    anfrage: $('suche').value, feld: $('feld').value,
    filterFeld: z.ansicht.filter, filterWert: $('filter').value, nach: $('sortierung').value, rueckwaerts: z.rueckwaerts,
  });
  for (const id of ['feld', 'filter']) $(id).classList.toggle('aktiv', $(id).value !== '');
  const n = z.treffer.length, alle = z.tab.saetze.length;
  $('anzahl').textContent = n === alle ? `${n.toLocaleString('de')} Datensätze`
    : n ? `${n.toLocaleString('de')} von ${alle.toLocaleString('de')} Datensätzen`
    : 'Nichts gefunden. Versuche weniger Wörter oder „Alle Felder“.';
  z.gezeigt = 0;
  $('treffer').replaceChildren();
  $('liste-main').scrollTop = 0;
  zeigeMehr();
}

function zeigeMehr() {
  if (!z.suche || z.gezeigt >= z.treffer.length) return;
  const anfrage = $('suche').value.trim(), feld = $('feld').value;
  const teil = document.createDocumentFragment();
  const bis = Math.min(z.gezeigt + SEITE, z.treffer.length);
  for (let i = z.gezeigt; i < bis; i++) {
    const satz = z.tab.saetze[z.treffer[i]];
    const fund = anfrage ? z.suche.fundstelle(z.treffer[i], anfrage, feld) : null;
    const u = z.leser.untertitel(satz);
    const bild = z.leser.hauptbild(satz, z.bilder);
    teil.append(el('li', {}, el('button', { className: bild ? 'mit-bild' : '', onclick: () => gehe('satz', { i }) },
      bild ? miniatur(bild.key) : null,
      el('span', { className: 't', dir: 'auto', textContent: z.leser.titel(satz) }),
      u ? el('span', { className: 'u', textContent: u }) : null,
      fund ? el('span', { className: 'f' }, el('b', { textContent: `${fund.label}: ` }), fund.text) : null)));
  }
  z.gezeigt = bis;
  $('treffer').append(teil);
}

/* ---------- Bilder ---------- */
const miniUrls = new Map(); // key -> Promise<URL>, gilt für die geöffnete Datenbank
let grossUrls = [];
function vergissBilder(keys = []) {
  for (const p of miniUrls.values()) p.then((u) => u && URL.revokeObjectURL(u));
  miniUrls.clear();
  z.bilder = new Set(keys);
}
const urlAus = (b) => (b ? URL.createObjectURL(new Blob([b.daten], { type: b.typ })) : '');
function miniatur(key) {
  if (!miniUrls.has(key)) miniUrls.set(key, speicher.mini(z.info.id, key).then(urlAus, () => ''));
  const img = el('img', { className: 'mini', alt: '' });
  miniUrls.get(key).then((u) => { if (u) img.src = u; });
  return img;
}
function bildknopf(v, klasse) {
  const img = el('img', { alt: v.name });
  speicher.bild(z.info.id, v.key).then((b) => {
    if (!b) return;
    const u = urlAus(b);
    grossUrls.push(u);
    img.src = u;
  }).catch((e) => melde(fehlertext(e)));
  return el('button', { className: klasse, ariaLabel: `Bild ${v.name} vergrößern`, onclick: () => gehe('bild', { i: z.i, key: v.key, name: v.name }) }, img);
}
async function zeichneBild({ key, name }) {
  const img = $('bild-gross');
  $('bild-name').textContent = name;
  $('bild-flaeche').classList.remove('nah');
  if (img.src) URL.revokeObjectURL(img.src);
  img.removeAttribute('src');
  img.alt = name;
  try {
    const b = await speicher.bild(z.info.id, key);
    if (b) img.src = urlAus(b); else melde('Das Bild ist nicht mehr auf dem Gerät.');
  } catch (e) { melde(fehlertext(e)); }
}
$('bild-gross').onclick = () => $('bild-flaeche').classList.toggle('nah');
new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) zeigeMehr(); }, { root: $('liste-main'), rootMargin: '800px' }).observe($('mehr'));

let suchUhr;
$('suche').oninput = () => { clearTimeout(suchUhr); suchUhr = setTimeout(sucheNeu, 120); };
$('suche').onkeydown = (e) => { if (e.key === 'Enter') { clearTimeout(suchUhr); sucheNeu(); $('suche').blur(); } };
for (const id of ['feld', 'filter', 'sortierung']) $(id).onchange = sucheNeu;
function zeigeRichtung() {
  $('richtung').textContent = z.rueckwaerts ? '↓' : '↑';
  $('richtung').title = z.rueckwaerts ? 'Absteigend sortiert, umkehren' : 'Aufsteigend sortiert, umkehren';
  $('richtung').ariaLabel = $('richtung').title;
}
zeigeRichtung();
$('richtung').onclick = () => { z.rueckwaerts = !z.rueckwaerts; zeigeRichtung(); sucheNeu(); };
$('tabelle').onchange = () => waehleTabelle(Number($('tabelle').value)).catch((e) => melde(fehlertext(e)));
$('db-knopf').onclick = () => gehe('dbs');
$('ansicht-knopf').onclick = () => gehe('ansicht');

/* ---------- Datensatz ---------- */
function sucheWert(feld, wert) {
  $('suche').value = wert;
  $('feld').value = feld;
  $('filter').value = '';
  sucheNeu();
  history.back();
}

function wertKnoten(f, satz) {
  const feld = z.leser.feld(f.name);
  const text = z.leser.text(satz, f.name);
  const rein = glatt(text);
  if (f.name === z.ansicht.schlagwort)
    return el('div', { className: 'marken' }, ...rein.split(/[;,]/.test(rein) ? /\s*[;,]\s*/ : /\s+/).filter(Boolean)
      .map((w) => el('button', { textContent: w, onclick: () => sucheWert(f.name, w) })));
  const bilder = z.leser.bilder(satz, f.name);
  if (bilder.some((v) => z.bilder.has(v.key))) return el('div', { className: 'galerie' },
    ...bilder.map((v) => (z.bilder.has(v.key) ? bildknopf(v, 'kachel') : el('span', { textContent: `${v.name} (nicht auf dem Gerät)` }))));
  if (istBildfeld(feld)) return el('span', { textContent: `${bilder.map((v) => v.name).join(', ') || rein} (nicht auf dem Gerät)` });
  const verweis = (href) => el('a', { href, textContent: rein, target: '_blank', rel: 'noopener noreferrer' });
  if (feld.typ === 'URL' || /^https?:\/\/\S+$/i.test(rein)) {
    const url = /^https?:\/\//i.test(rein) ? rein : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(rein) ? `https://${rein}` : '';
    if (url) return verweis(url);
  }
  if (feld.typ === 'EMAIL' && /^[^\s@?&]+@[^\s@?&]+$/.test(rein)) return el('a', { href: `mailto:${rein}`, textContent: rein });
  if (feld.typ === 'TELNR' && /\d/.test(rein)) return el('a', { href: `tel:${rein.replace(/[^\d+]/g, '')}`, textContent: rein });
  if (feld.typ === 'FILEREF') return el('span', { textContent: `${rein.split(/[\\/]/).pop()} (nicht auf dem Gerät)` });
  const lesbar = z.leser.lesbar(f.name, text);
  // textHtml maskiert den gesamten Inhalt und lässt nur b/i/u/sup/sub/del zu
  return el('div', { innerHTML: textHtml(lesbar) });
}

function zeichneSatz() {
  const satz = z.tab.saetze[z.treffer[z.i]];
  const l = z.leser;
  $('satz-pos').textContent = `${(z.i + 1).toLocaleString('de')} von ${z.treffer.length.toLocaleString('de')}`;
  $('vor').disabled = z.i === 0;
  $('nach').disabled = z.i >= z.treffer.length - 1;

  for (const u of grossUrls) URL.revokeObjectURL(u);
  grossUrls = [];
  const titelFeld = l.titelFeld(satz);
  const haupt = l.hauptbild(satz, z.bilder);
  const kopf = new Set([titelFeld, ...z.ansicht.unter]);
  // Das Hauptbild steht oben, sein Feld entfällt unten, außer es enthält weitere Bilder
  const felder = l.sichtbar(satz).filter((f) => f.name !== haupt?.feld || l.bilder(satz, f.name).length > 1);
  const gruppe = (g) => felder.filter((f) => f.gruppe === g && !(g === 'haupt' && kopf.has(f.name) && !lang(f)));
  const lang = (f) => f.name !== titelFeld && glatt(l.text(satz, f.name)).length > 80;
  const dl = (fs) => el('dl', {}, ...fs.flatMap((f) => [el('dt', { textContent: f.label }), el('dd', { dir: 'auto' }, wertKnoten(f, satz))]));
  const klapp = (name, fs) => (fs.length ? el('details', {}, el('summary', { textContent: name }), dl(fs)) : null);

  const u = l.untertitel(satz);
  $('satz-main').replaceChildren(...[
    el('h1', { className: 'satztitel', dir: 'auto', textContent: l.titel(satz) }),
    el('p', { className: 'satzunter', textContent: u.length > 200 ? u.slice(0, 200) + '…' : u }),
    haupt ? bildknopf(haupt, 'hauptbild') : null,
    dl(gruppe('haupt')),
    klapp(z.ansicht.mehrName, gruppe('mehr')),
    klapp(GRUPPEN.verw, gruppe('verw')),
  ].filter(Boolean));
  $('satz-main').scrollTop = 0;
}

function blaettere(d) {
  const i = z.i + d;
  if (i < 0 || i >= z.treffer.length) return;
  z.i = i;
  history.replaceState({ s: 'satz', i }, '');
  zeichneSatz();
}
$('vor').onclick = () => blaettere(-1);
$('nach').onclick = () => blaettere(1);
document.addEventListener('keydown', (e) => {
  if ($('s-satz').hidden) return;
  if (e.key === 'ArrowLeft') blaettere(-1);
  if (e.key === 'ArrowRight') blaettere(1);
});
let start = null;
$('satz-main').addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  // Bildschirmrand gehört der Zurück-Geste von iOS
  start = e.touches.length === 1 && t.clientX > 30 && t.clientX < innerWidth - 30 ? [t.clientX, t.clientY] : null;
}, { passive: true });
$('satz-main').addEventListener('touchend', (e) => {
  if (!start) return;
  const dx = e.changedTouches[0].clientX - start[0], dy = e.changedTouches[0].clientY - start[1];
  start = null;
  if (String(getSelection())) return;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) blaettere(dx < 0 ? 1 : -1);
}, { passive: true });

/* ---------- Ansicht anpassen ---------- */
let ansichtGeaendert = false;
function uebernimmAnsicht() {
  ansichtGeaendert = false;
  richteEin();
}
async function sichereAnsicht(neu) {
  ansichtGeaendert = true;
  try { await speicher.ansichtSetzen(z.info.id, z.tab.id, neu); } catch (e) { melde(fehlertext(e)); }
}

function zeichneAnsicht() {
  const a = z.ansicht;
  const sichern = () => sichereAnsicht(zumSpeichern(a));
  const zahl = new Map(z.tab.felder.map((f, i) => [f.name, z.tab.saetze.reduce((n, s) => n + (s.werte[i]?.trim() ? 1 : 0), 0)]));
  const feldwahl = (text, wert, leer, setze) => {
    const s = el('select', { onchange: () => { setze(s.value); sichern(); } },
      ...(leer ? [option('', leer)] : []), ...a.felder.map((f) => option(f.name, f.label)));
    s.value = wert || '';
    return el('label', {}, text, s);
  };
  const unter = (i) => (w) => {
    const u = [a.unter[0] || '', a.unter[1] || '', a.unter[2] || ''];
    u[i] = w;
    a.unter = [...new Set(u.filter(Boolean))];
    zeichneAnsicht();
  };
  const zeile = (f, i) => {
    const name = el('input', { value: f.label, ariaLabel: `Anzeigename für ${f.name}`, onchange: () => { f.label = name.value.trim() || f.name; name.value = f.label; sichern(); } });
    const gr = el('select', { ariaLabel: `Bereich für ${f.name}`, onchange: () => { f.gruppe = gr.value; sichern(); } },
      ...Object.entries(GRUPPEN).map(([k, v]) => option(k, k === 'mehr' ? a.mehrName : v)));
    gr.value = f.gruppe;
    const hoch = el('button', { textContent: '↑', ariaLabel: `${f.label} nach oben`, disabled: i === 0, onclick: () => {
      a.felder.splice(i - 1, 0, ...a.felder.splice(i, 1));
      sichern();
      const y = $('ansicht-main').scrollTop;
      zeichneAnsicht();
      $('ansicht-main').scrollTop = y;
    } });
    return el('div', { className: 'feldzeile' }, el('small', { textContent: `${f.name}, gefüllt in ${zahl.get(f.name).toLocaleString('de')} Datensätzen` }), el('div', {}, name, gr, hoch));
  };
  $('ansicht-main').replaceChildren(
    el('h2', { textContent: 'Trefferliste' }),
    feldwahl('Titel', a.titel, '', (w) => { a.titel = w; }),
    feldwahl('Untertitel 1', a.unter[0], 'keiner', unter(0)),
    feldwahl('Untertitel 2', a.unter[1], 'keiner', unter(1)),
    feldwahl('Untertitel 3', a.unter[2], 'keiner', unter(2)),
    feldwahl('Filter', a.filter, 'keiner', (w) => { a.filter = w; }),
    el('h2', { textContent: 'Felder' }),
    ...a.felder.map(zeile),
    el('p', {}, el('button', { className: 'schlicht', textContent: 'Auf Vorgabe zurücksetzen', onclick: async () => {
      if (!await frage('Alle Anpassungen für diese Tabelle verwerfen?', 'Zurücksetzen')) return;
      await sichereAnsicht(null);
      z.ansicht = ansichtFuer(z.tab);
      zeichneAnsicht();
    } })));
}

/* ---------- Start ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Offline-Betrieb nicht verfügbar', e));

history.replaceState({ s: 'liste' }, '');
try {
  const infos = await speicher.liste();
  const zuletzt = await speicher.merker('zuletzt');
  const info = infos.find((i) => i.id === zuletzt) || infos[0];
  if (info) await oeffne(info);
} catch (e) {
  melde(fehlertext(e), 9000);
}
zeichne({ s: 'liste' });
