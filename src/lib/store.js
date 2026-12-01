// Tiny IndexedDB store for answer recordings (kept on this device only).
const DB = 'mockboard', STORE = 'audio';

function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}

export const saveAudio = (key, blob) => tx('readwrite', (s) => s.put(blob, key));
export const getAudio = (key) => tx('readonly', (s) => s.get(key));
export const deleteAudio = (key) => tx('readwrite', (s) => s.delete(key));
