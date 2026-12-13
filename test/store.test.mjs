import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/core/store.js';

test('memory store round-trips', async () => {
  const s = await createStore('memory');
  assert.equal(s.kind, 'memory');
  await s.put('life:s1:1', { kiep: 1 });
  await s.put('life:s1:2', { kiep: 2 });
  await s.put('save:s1', { saveId: 's1' });
  assert.deepEqual(await s.get('life:s1:2'), { kiep: 2 });
  assert.equal(await s.get('missing'), undefined);
  assert.deepEqual((await s.keys('life:')).sort(), ['life:s1:1', 'life:s1:2']);
});

test('memory store returns copies, not live objects', async () => {
  const s = await createStore('memory');
  const v = { a: [1] };
  await s.put('k', v);
  v.a.push(2);
  const got = await s.get('k');
  assert.deepEqual(got, { a: [1] });
  got.a.push(3);
  assert.deepEqual(await s.get('k'), { a: [1] });
});

test('falls back to memory when IndexedDB throws', async () => {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'indexedDB');
  const old = globalThis.indexedDB;
  globalThis.indexedDB = { open() { throw new Error('denied'); } };
  try {
    let fired = 0;
    const s = await createStore('idb', { onFallback: () => { fired++; } });
    assert.equal(s.kind, 'memory');
    assert.equal(fired, 1);
    await s.put('profile', { current: 's1' });
    assert.deepEqual(await s.get('profile'), { current: 's1' });
  } finally {
    if (had) globalThis.indexedDB = old; else delete globalThis.indexedDB;
  }
});

test('falls back to memory when IndexedDB is missing', async () => {
  let fired = 0;
  const s = await createStore('idb', { onFallback: () => { fired++; } });
  assert.equal(s.kind, 'memory');
  assert.equal(fired, 1);
});

import { installFakeIndexedDB } from './fake_idb.mjs';

test('IndexedDB store round-trips and lists keys by prefix', async () => {
  const remove = installFakeIndexedDB();
  try {
    let fired = 0;
    const s = await createStore('idb', { onFallback: () => { fired++; } });
    assert.equal(s.kind, 'idb');
    await s.put('life:s1:1', { kiep: 1 });
    await s.put('life:s1:2', { kiep: 2 });
    await s.put('save:s1', { saveId: 's1' });
    assert.deepEqual(await s.get('life:s1:2'), { kiep: 2 });
    assert.deepEqual(await s.keys('life:'), ['life:s1:1', 'life:s1:2']);
    assert.equal(fired, 0);
  } finally { remove(); }
});

test('a full IndexedDB switches to memory once and keeps the write', async () => {
  const remove = installFakeIndexedDB({ failPut: true });
  try {
    let fired = 0;
    const s = await createStore('idb', { onFallback: () => { fired++; } });
    await s.put('profile', { current: 's1' });
    await s.put('profile', { current: 's2' });
    assert.equal(s.kind, 'memory');
    assert.equal(fired, 1);
    assert.deepEqual(await s.get('profile'), { current: 's2' });
  } finally { remove(); }
});
