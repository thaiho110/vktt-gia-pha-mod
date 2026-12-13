// =========================================================================
//  GIA PHẢ - STORAGE: the mod's own key/value store (IndexedDB 'gia_pha', store 'kv').
//  Never the game's save. If IndexedDB is missing, refused or fails later (private mode,
//  quota), the store switches to memory, calls onFallback(err) once and keeps working.
// =========================================================================
const DB_NAME = 'gia_pha';
const STORE = 'kv';

const copy = (v) => (v === undefined ? undefined : structuredClone(v));

function memoryBackend() {
  const map = new Map();
  return {
    kind: 'memory',
    async get(key) { return copy(map.get(key)); },
    async put(key, value) { map.set(key, copy(value)); },
    async keys(prefix = '') { return [...map.keys()].filter((k) => k.startsWith(prefix)); },
  };
}

const promised = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
});

function openDb() {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB open blocked'));
  });
}

function idbBackend(db) {
  const tx = (mode) => db.transaction(STORE, mode).objectStore(STORE);
  return {
    kind: 'idb',
    get: (key) => promised(tx('readonly').get(key)),
    put: (key, value) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      t.objectStore(STORE).put(value, key);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error || new Error('IndexedDB write failed'));
      t.onabort = () => reject(t.error || new Error('IndexedDB write aborted'));
    }),
    keys: async (prefix = '') => (await promised(tx('readonly').getAllKeys(globalThis.IDBKeyRange.bound(prefix, prefix + '￿'))))
      .map(String),
  };
}

/**
 * @param {'idb'|'memory'} [backend]
 * @param {{ onFallback?: (err: unknown) => void }} [opts]
 * @returns {Promise<{ kind: 'idb'|'memory', get(key: string): Promise<any>, put(key: string, value: any): Promise<void>, keys(prefix?: string): Promise<string[]> }>}
 */
export async function createStore(backend = 'idb', { onFallback } = {}) {
  let active = null;
  let fellBack = false;
  const fallBack = (err) => {
    active = memoryBackend();
    if (fellBack) return;
    fellBack = true;
    try { if (onFallback) onFallback(err); } catch (e) { /* the caller's problem */ }
  };
  if (backend === 'memory') active = memoryBackend();
  else {
    try {
      if (!globalThis.indexedDB) throw new Error('IndexedDB unavailable');
      active = idbBackend(await openDb());
    } catch (err) {
      fallBack(err);
    }
  }
  // Every call goes through the active backend; an IndexedDB failure switches to memory and retries there.
  const call = (op) => async (...args) => {
    try { return await active[op](...args); } catch (err) {
      if (active.kind === 'memory') throw err;
      fallBack(err);
      return active[op](...args);
    }
  };
  return {
    get kind() { return active.kind; },
    get: call('get'),
    put: call('put'),
    keys: call('keys'),
  };
}
