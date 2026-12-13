import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeGame } from './fake_game.mjs';
import { createStore } from '../src/core/store.js';
import { createRecorder, setRecorder, loadSaveIndex } from '../src/features/recorder.js';
import { setEnv } from '../src/core/env.js';
import { heirloomFeature, markItem, clearMark } from '../src/features/heirloom.js';

const content = { items: new Map([['item.kiem_sat', { ten: 'Kiếm sắt', pham_cap: 1 }], ['item.tien_trainer_x', { ten: 'Đồ mod' }]]) };
const run = { kiep: 2, nam: 10, namBatDau: 1, log: [], npc: {}, mods: [{ id: 'tien_trainer' }], nhanVat: { ten: 'A', tuoi: 9, tuiDo: { 'item.kiem_sat': 1, 'item.tien_trainer_x': 1 } } };

async function setup() {
  const g = makeFakeGame({ state: { run, meta: { kiep: 1 } }, content });
  setEnv(g.tt, g.mod);
  const r = createRecorder({ store: await createStore('memory'), content, schedule: () => 0, cancel: () => {} });
  await r.onState(g.tt.state());
  setRecorder(r);
  return g;
}

test('markItem stores the mark in the save index', async () => {
  const g = await setup();
  assert.equal(await markItem('item.kiem_sat'), '');
  assert.equal((await loadSaveIndex()).mark, 'item.kiem_sat');
  assert.ok(g.toasts.some((t) => t.includes('Kiếm sắt')));
  await clearMark();
  assert.equal((await loadSaveIndex()).mark, null);
});

test('markItem refuses a mod item with the reason', async () => {
  const g = await setup();
  assert.equal(await markItem('item.tien_trainer_x'), 'Vật phẩm của mod khác không làm gia bảo được.');
  assert.equal((await loadSaveIndex()).mark, null);
  assert.ok(g.toasts.includes('Vật phẩm của mod khác không làm gia bảo được.'));
});

test('the panel mounts and its buttons do not throw', async () => {
  const g = await setup();
  const el = g.el('panel');
  const off = heirloomFeature.mount(el, g.tt);
  await new Promise((r) => setTimeout(r, 5));
  for (const [, fn] of g.clicks) fn();
  await new Promise((r) => setTimeout(r, 5));
  off();
});
