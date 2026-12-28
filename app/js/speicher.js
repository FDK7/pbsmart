// Ablage auf dem Gerät (IndexedDB). "info" ist klein und schnell gelistet, "daten" enthält die Dateitexte.
let offen;
const auf = () => (offen ??= new Promise((ja, nein) => {
  const r = indexedDB.open('pbsmart', 1);
  r.onupgradeneeded = () => {
    for (const s of ['info', 'daten', 'ansichten', 'merker']) r.result.createObjectStore(s);
  };
  r.onsuccess = () => ja(r.result);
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

export const liste = () => tx(['info'], 'readonly', (s) => s('info').getAll());
export const texte = (id) => tx(['daten'], 'readonly', (s) => s('daten').get(id));
export const ablegen = (info, daten) => tx(['info', 'daten'], 'readwrite', (s) => { s('info').put(info, info.id); s('daten').put(daten, info.id); });
export const loeschen = (id) => tx(['info', 'daten', 'ansichten'], 'readwrite', (s) => {
  s('info').delete(id); s('daten').delete(id);
  s('ansichten').delete(IDBKeyRange.bound([id], [id, []]));
});
export const ansicht = (id, tab) => tx(['ansichten'], 'readonly', (s) => s('ansichten').get([id, tab]));
export const ansichtSetzen = (id, tab, a) => tx(['ansichten'], 'readwrite', (s) => (a ? s('ansichten').put(a, [id, tab]) : s('ansichten').delete([id, tab])));
export const merker = (k) => tx(['merker'], 'readonly', (s) => s('merker').get(k));
export const merkerSetzen = (k, v) => tx(['merker'], 'readwrite', (s) => s('merker').put(v, k));
