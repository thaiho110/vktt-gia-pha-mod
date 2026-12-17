// =========================================================================
//  GIA PHẢ - INSTALL LINK: the game's Mods menu offers "Kiểm bản mới" only for mods installed from a link.
//  A copy installed from a zip file gets the mod's own link, so it can find updates too. Only `source` and
//  `url` of this mod's record in the game's mod store change: never its files, another mod or the save.
// =========================================================================
import { MOD_ID } from './version.js';

export const INSTALL_URL = 'https://raw.githubusercontent.com/thaiho110/vktt-gia-pha-mod/dist/gia_pha.zip';
const GAME_DB = 'tu-tien-mods';
const GAME_STORE = 'mods';

// The game's mod database, or null when there is none (it is never created here).
function openModStore() {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(GAME_DB);
    let missing = false;
    req.onupgradeneeded = () => { missing = true; req.transaction.abort(); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => (missing ? resolve(null) : reject(req.error || new Error('IndexedDB open failed')));
  });
}

// True when the record was changed; the Mods menu shows it after the next page load.
export async function linkInstalledCopy() {
  if (!globalThis.indexedDB) return false;
  const db = await openModStore();
  if (!db) return false;
  try {
    if (!db.objectStoreNames.contains(GAME_STORE)) return false;
    return await new Promise((resolve, reject) => {
      const t = db.transaction(GAME_STORE, 'readwrite');
      const store = t.objectStore(GAME_STORE);
      let changed = false;
      const fail = () => reject(t.error || new Error('IndexedDB write failed'));
      t.oncomplete = () => resolve(changed);
      t.onerror = fail;
      t.onabort = fail;
      const req = store.get(MOD_ID);
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec || rec.url) return;
        changed = true;
        store.put({ ...rec, source: 'url', url: INSTALL_URL });
      };
    });
  } finally { db.close(); }
}
