import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeGame } from './fake_game.mjs';
import { INSTALL_URL, linkInstalledCopy } from '../src/core/link.js';

// The game's mod store: database 'tu-tien-mods', store 'mods' keyed by id. `records` null = no such database yet.
function fakeModStore(records, { failPut = false, noStore = false } = {}) {
  const log = { puts: [], closed: 0, created: false };
  const later = (fn) => setTimeout(fn, 0);
  const db = {
    objectStoreNames: { contains: (n) => !noStore && n === 'mods' },
    close: () => { log.closed++; },
    transaction() {
      const t = { error: null };
      let writing = false;
      t.objectStore = () => ({
        get(id) {
          const req = {};
          later(() => { req.result = structuredClone(records.get(id)); req.onsuccess(); later(() => { if (!writing && t.oncomplete) t.oncomplete(); }); });
          return req;
        },
        put(rec) {
          writing = true;
          later(() => {
            if (failPut) { t.error = new Error('QuotaExceededError'); t.onabort(); return; }
            log.puts.push(rec.id); records.set(rec.id, structuredClone(rec)); t.oncomplete();
          });
        },
      });
      return t;
    },
  };
  globalThis.indexedDB = {
    open(name) {
      assert.equal(name, 'tu-tien-mods');
      const req = { result: db };
      later(() => {
        if (records) { req.onsuccess(); return; }
        let aborted = false;
        req.transaction = { abort: () => { aborted = true; } };
        req.onupgradeneeded();
        if (aborted) { req.error = new Error('AbortError'); req.onerror(); } else { log.created = true; req.onsuccess(); }
      });
      return req;
    },
  };
  return log;
}
test.afterEach(() => { delete globalThis.indexedDB; });

const fileRecord = () => ({ id: 'gia_pha', name: 'Gia Phả', version: '0.2.0', source: 'file', label: 'gia_pha.zip', files: { 'main.js': new Uint8Array([1, 2]).buffer }, addedAt: 1, updatedAt: 2 });

test('a copy installed from a file gets the link; nothing else changes', async () => {
  const other = { id: 'tien_trainer', source: 'file' };
  const records = new Map([['gia_pha', fileRecord()], ['tien_trainer', { ...other }]]);
  const log = fakeModStore(records);
  assert.equal(await linkInstalledCopy(), true);
  assert.deepEqual(records.get('gia_pha'), { ...fileRecord(), source: 'url', url: INSTALL_URL });
  assert.deepEqual(records.get('tien_trainer'), other);
  assert.deepEqual(log.puts, ['gia_pha']);
  assert.equal(log.closed, 1);
  assert.equal(await linkInstalledCopy(), false, 'already linked');
});

test('a copy that has a link keeps it', async () => {
  const records = new Map([['gia_pha', { ...fileRecord(), source: 'url', url: 'https://example.com/my.zip' }]]);
  const log = fakeModStore(records);
  assert.equal(await linkInstalledCopy(), false);
  assert.equal(records.get('gia_pha').url, 'https://example.com/my.zip');
  assert.deepEqual(log.puts, []);
});

test('not installed in the game (app folder, userscript): nothing is written', async () => {
  const log = fakeModStore(new Map());
  assert.equal(await linkInstalledCopy(), false);
  assert.deepEqual(log.puts, []);
});

test('a missing game database is not created', async () => {
  const log = fakeModStore(null);
  assert.equal(await linkInstalledCopy(), false);
  assert.equal(log.created, false);
});

test('no IndexedDB or no mod store: false', async () => {
  assert.equal(await linkInstalledCopy(), false);
  const log = fakeModStore(new Map(), { noStore: true });
  assert.equal(await linkInstalledCopy(), false);
  assert.equal(log.closed, 1);
});

test('a refused write rejects and closes the database', async () => {
  const log = fakeModStore(new Map([['gia_pha', fileRecord()]]), { failPut: true });
  await assert.rejects(linkInstalledCopy(), /Quota/);
  assert.equal(log.closed, 1);
});

test('a feature without a panel links the copy on ready', async () => {
  makeFakeGame({ state: { run: undefined, meta: { kiep: 0 } } });
  const { FEATURES } = await import('../src/features/index.js');
  const feature = FEATURES.find((f) => f.id === 'link');
  assert.ok(feature && !feature.mount);
  const records = new Map([['gia_pha', fileRecord()]]);
  fakeModStore(records);
  await feature.ready();
  assert.equal(records.get('gia_pha').url, INSTALL_URL);
});
