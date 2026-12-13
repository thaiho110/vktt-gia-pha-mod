// A small in-memory IndexedDB for tests: open/upgrade, one object store, get/put/getAllKeys on a key range.
// failPut: make every write abort (quota full).
export function installFakeIndexedDB({ failPut = false } = {}) {
  const stores = new Map();
  const later = (fn) => setTimeout(fn, 0);
  const request = (run) => {
    const req = {};
    later(() => { try { req.result = run(); if (req.onsuccess) req.onsuccess(); } catch (e) { req.error = e; if (req.onerror) req.onerror(); } });
    return req;
  };
  const db = {
    objectStoreNames: { contains: (n) => stores.has(n) },
    createObjectStore: (n) => { stores.set(n, new Map()); },
    transaction(name) {
      const data = stores.get(name);
      const t = {};
      t.objectStore = () => ({
        get: (k) => request(() => structuredClone(data.get(k))),
        getAllKeys: (range) => request(() => [...data.keys()].filter((k) => k >= range.lower && k <= range.upper).sort()),
        put: (v, k) => {
          later(() => {
            if (failPut) { t.error = new Error('QuotaExceededError'); if (t.onabort) t.onabort(); return; }
            data.set(k, structuredClone(v));
            if (t.oncomplete) t.oncomplete();
          });
        },
      });
      return t;
    },
  };
  globalThis.IDBKeyRange = { bound: (lower, upper) => ({ lower, upper }) };
  globalThis.indexedDB = {
    open() {
      const req = {};
      later(() => { req.result = db; if (!stores.size && req.onupgradeneeded) req.onupgradeneeded(); req.onsuccess(); });
      return req;
    },
  };
  return () => { delete globalThis.indexedDB; delete globalThis.IDBKeyRange; };
}
