import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeGame } from './fake_game.mjs';
import { createStore } from '../src/core/store.js';
import { createRecorder, setRecorder, loadSaveIndex } from '../src/features/recorder.js';
import { setEnv } from '../src/core/env.js';
import { safeHandler } from '../src/core/actions.js';
import { birthFeature, acceptBirth, declineBirth, currentCandidates } from '../src/features/birth.js';

const content = { items: new Map([['item.kiem_sat', { ten: 'Kiếm sắt', pham_cap: 1 }]]), bangTen: new Map([['bang_ten.nhan', { ho: ['Bạch', 'Trần'] }]]) };

function newRun() {
  return {
    kiep: 2, nam: 1000, namBatDau: 1000, xuatPhat: 'slot.1', viTri: 'slot.1', daKhamPha: ['slot.1'], npc: {}, mods: [],
    log: [
      { nam: 1000, msg: { k: 'Kiếp thứ {kiep}: {ten}, {xuat}, quê ở {que}.', p: { kiep: 2, ten: { npc: 'Bạch Minh', g: 'nam' }, xuat: 'Nông dân', que: { noi: 'slot.1' } } }, text: 'Kiếp thứ 2: Bạch Minh, Nông dân, quê ở Tiểu Thị.' },
      { nam: 1000, text: 'Học thuộc trận đồ.' },
    ],
    nhanVat: { ten: 'Bạch Minh', tuoi: 16, tuiDo: {} },
    lineageSeeds: [{ surname: 'Trần', kiep: 1, founder: 'Trần Một', slot: 'slot.9', size: 2, bestRealm: 1, names: ['Trần Lão'] }],
    factionOverlay: { fk1: { kind: 'clan', name: 'Trần gia', surname: 'Trần', origin: 'lineage', lineage: 0, slot: 'slot.9' } },
  };
}

const reveals = [];
async function setup({ heirloom = true } = {}) {
  const src = { 'core/world/suong': { moSuongQuanh: (ctx) => reveals.push(ctx.run.viTri) } };
  const g = makeFakeGame({ state: { run: newRun(), meta: { kiep: 1 } }, content, src });
  g.tt.game.env = { world: { info: (slot) => ({ ten: slot === 'slot.9' ? 'Hạ Thành' : 'Tiểu Thị' }) } };
  setEnv(g.tt, g.mod);
  for (const [name, fn] of Object.entries(birthFeature.actions)) g.mod.addAction(name, safeHandler(name, fn));
  const store = await createStore('memory');
  await store.put('profile', { current: 's1', seen: [{ saveId: 's1', maxKiep: 1, metaKiep: 1 }] });
  await store.put('save:s1', {
    saveId: 's1', lastKiep: 1, mark: null, births: {},
    families: { f1: { id: 'f1', surname: 'Trần', name: 'Trần gia', founderKiep: 1, founderName: 'Trần Một', lives: [1], members: [], home: 'slot.9', ancestorUnknown: false } },
    pendingHeirloom: heirloom ? { itemId: 'item.kiem_sat', name: 'Kiếm sắt', grade: 1, familyId: 'f1', fromKiep: 1 } : null,
  });
  const r = createRecorder({ store, content, schedule: () => 0, cancel: () => {} });
  g.tt.subscribe((s) => r.onState(s));
  await r.onState(g.tt.state());
  setRecorder(r);
  return { g, r, store };
}

test('accepting a birth renames, adds the heirloom once and records the family', async () => {
  const { g, r } = await setup();
  const [cand] = await currentCandidates();
  assert.equal(cand.familyId, 'f1');
  assert.equal(cand.heirloom.itemId, 'item.kiem_sat');
  assert.equal(await acceptBirth(cand), '');
  await r.idle();
  const run = g.tt.state().run;
  assert.equal(run.nhanVat.ten, 'Trần Minh');
  assert.equal(run.viTri, 'slot.9');
  assert.deepEqual(reveals, ['slot.9'], 'the fog opens around the new home');
  assert.equal(run.nhanVat.tuiDo['item.kiem_sat'], 1);
  assert.equal(run.log[run.log.length - 1].text, 'Sinh ra trong Trần gia, hậu duệ của Trần Một. Mang theo gia bảo Kiếm sắt.');
  const index = await loadSaveIndex();
  assert.equal(index.births[2], 'f1');
  assert.deepEqual(index.families.f1.lives, [1, 2]);
  assert.equal(index.pendingHeirloom, null);
  const rec = r.getCurrent().rec;
  assert.equal(rec.identity.bornInto, 'f1');
  assert.equal(rec.identity.name, 'Trần Minh');
  assert.equal(rec.familyId, 'f1');
  assert.deepEqual(rec.received, { itemId: 'item.kiem_sat', name: 'Kiếm sắt' });
  assert.deepEqual(rec.entries.map((e) => e.text), run.log.map((e) => e.text), 'no duplicated log lines');
  assert.equal(await acceptBirth(cand), 'Kiếp này đã chọn rồi.', 'never twice');
  assert.equal(g.tt.state().run.nhanVat.tuiDo['item.kiem_sat'], 1);
});

test('declining loses the heirloom and changes nothing in the game', async () => {
  const { g } = await setup();
  const before = structuredClone(g.tt.state().run);
  await declineBirth();
  assert.deepEqual(g.tt.state().run, before);
  const index = await loadSaveIndex();
  assert.equal(index.births[2], 'none');
  assert.equal(index.pendingHeirloom, null);
});

test('accepting after time moved is refused', async () => {
  const { g } = await setup();
  g.setState({ ...g.tt.state(), run: { ...g.tt.state().run, nam: 1000.3 } });
  const [cand] = await currentCandidates();
  assert.equal(await acceptBirth(cand), 'Gia Phả: đã qua lúc chào đời, không đổi được.');
  assert.equal(g.tt.state().run.nhanVat.ten, 'Bạch Minh');
  assert.equal((await loadSaveIndex()).births[2], undefined);
});

test('the panel mounts in and out of the birth moment', async () => {
  const { g } = await setup();
  const off = birthFeature.mount(g.el('panel'), g.tt);
  await new Promise((res) => setTimeout(res, 5));
  off();
});

test('a double click gives the heirloom once', async () => {
  const { g } = await setup();
  const [cand] = await currentCandidates();
  const results = await Promise.all([acceptBirth(cand), acceptBirth(cand)]);
  assert.equal(results.filter((r) => r === '').length, 1);
  const run = g.tt.state().run;
  assert.equal(run.nhanVat.tuiDo['item.kiem_sat'], 1);
  assert.equal(run.log.filter((e) => e.text.startsWith('Sinh ra trong')).length, 1);
});

test('gpBirth called directly (console, another mod) changes nothing', async () => {
  const { g } = await setup();
  const before = structuredClone(g.tt.state().run);
  g.tt.game.modAction('gia_pha', 'gpBirth', { surname: 'Trần', name: 'Trần gia', home: 'slot.9', heirloomId: 'item.kiem_sat', founderName: 'X' });
  assert.deepEqual(g.tt.state().run, before);
});

test('the prompt opens by itself once at the birth moment', async () => {
  const { g } = await setup();
  const opened = [];
  g.mod.ui.openPanel = (id) => opened.push(id);
  birthFeature.ready(g.tt, g.mod);
  await new Promise((r) => setTimeout(r, 10));
  g.setState({ ...g.tt.state() }); // more state changes at the same moment do not reopen it
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(opened, ['sinh_vao']);
});

test('the prompt does not open once the choice is made', async () => {
  const { g } = await setup();
  await declineBirth();
  const opened = [];
  g.mod.ui.openPanel = (id) => opened.push(id);
  birthFeature.ready(g.tt, g.mod);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(opened, []);
});
