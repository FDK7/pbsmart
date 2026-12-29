// Ablage auf dem Gerät (IndexedDB). "info" ist klein und schnell gelistet, "daten" enthält die Dateitexte.
let offen;
const auf = () => (offen ??= new Promise((ja, nein) => {
  const r = indexedDB.open('pbsmart', 2);
  r.onupgradeneeded = () => {
    for (const s of ['info', 'daten', 'ansichten', 'merker', 'bilder', 'minis'])
      if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
  };
  r.onblocked = () => { offen = undefined; nein(new Error('PBSmart ist noch in einem anderen Fenster offen. Bitte dort schließen und neu starten.')); };
  r.onsuccess = () => {
    r.result.onversionchange = () => { r.result.close(); offen = undefined; };
    ja(r.result);
  };
  r.onerror = () => { offen = undefined; nein(r.error); };
}));

async function tx(stores, modus, tun) {
  const db = await auf();
  return new Promise((ja, nein) => {
    const t = db.transaction(stores, modus);
    const r = tun((s) => t.objectStore(s));
    t.oncomplete = () => ja(r?.result);
    t.onerror = t.onabort = () => nein(t.error || new Error('Speichern abgebrochen'));
  });
}

const bereich = (id) => IDBKeyRange.bound([id], [id, []]);

export const liste = () => tx(['info'], 'readonly', (s) => s('info').getAll());
export const texte = (id) => tx(['daten'], 'readonly', (s) => s('daten').get(id));
export const ablegen = (info, daten) => tx(['info', 'daten'], 'readwrite', (s) => { s('info').put(info, info.id); s('daten').put(daten, info.id); });
export const loeschen = (id) => tx(['info', 'daten', 'ansichten', 'bilder', 'minis'], 'readwrite', (s) => {
  s('info').delete(id); s('daten').delete(id);
  for (const n of ['ansichten', 'bilder', 'minis']) s(n).delete(bereich(id));
});
export const ansicht = (id, tab) => tx(['ansichten'], 'readonly', (s) => s('ansichten').get([id, tab]));
export const ansichtSetzen = (id, tab, a) => tx(['ansichten'], 'readwrite', (s) => (a ? s('ansichten').put(a, [id, tab]) : s('ansichten').delete([id, tab])));
export const merker = (k) => tx(['merker'], 'readonly', (s) => s('merker').get(k));
export const merkerSetzen = (k, v) => tx(['merker'], 'readwrite', (s) => s('merker').put(v, k));

// Bilder: "bilder" enthält die Anzeigegröße, "minis" Vorschau und Herkunft
export const infoSetzen = (info) => tx(['info'], 'readwrite', (s) => s('info').put(info, info.id));
export const bild = (id, key) => tx(['bilder'], 'readonly', (s) => s('bilder').get([id, key]));
export const bildSetzen = (id, key, b, quelle) => tx(['bilder', 'minis'], 'readwrite', (s) => {
  s('bilder').put({ daten: b.gross, typ: b.typ }, [id, key]);
  s('minis').put({ daten: b.klein, typ: b.kleinTyp, quelle }, [id, key]);
});
export const bilderLoeschen = (id, keys) => tx(['bilder', 'minis'], 'readwrite', (s) => {
  for (const k of keys) { s('bilder').delete([id, k]); s('minis').delete([id, k]); }
});
export const bildKeys = async (id) => (await tx(['minis'], 'readonly', (s) => s('minis').getAllKeys(bereich(id)))).map((k) => k[1]);
export const mini = (id, key) => tx(['minis'], 'readonly', (s) => s('minis').get([id, key]));
