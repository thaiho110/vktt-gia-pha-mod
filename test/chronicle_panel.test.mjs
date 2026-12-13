import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeGame } from './fake_game.mjs';
import { createStore } from '../src/core/store.js';
import { createRecorder, setRecorder } from '../src/features/recorder.js';
import { setEnv } from '../src/core/env.js';
import { chronicleFeature, loadLives } from '../src/features/chronicle.js';

const textOf = (el) => {
  if (!el || typeof el !== 'object') return '';
  const own = [el.textContent, el.props && el.props.text, el.props && el.props.label, el.props && el.props.value].filter((x) => typeof x === 'string');
  return [...own, ...(el.children || []).map(textOf)].join(' ');
};
const tick = () => new Promise((r) => setTimeout(r, 10));

async function setup() {
  const run = { kiep: 2, nam: 1010, namBatDau: 1000, log: [{ nam: 1000, text: 'a' }, { nam: 1001, text: 'b' }], npc: {}, nhanVat: { ten: 'Trần Hai', tuoi: 26 } };
  const g = makeFakeGame({ state: { run, meta: { kiep: 1 } } });
  setEnv(g.tt, g.mod);
  const store = await createStore('memory');
  await store.put('profile', { current: 's1', seen: [{ saveId: 's1', maxKiep: 1, metaKiep: 1 }] });
  await store.put('save:s1', { saveId: 's1', lastKiep: 1, mark: null, births: {}, pendingHeirloom: null, families: { f1: { id: 'f1', surname: 'Trần', name: 'Trần gia', founderKiep: 1, founderName: 'Trần Một', lives: [1], members: ['Trần Lão'], home: null, ancestorUnknown: false } } });
  await store.put('life:s1:1', {
    kiep: 1, status: 'ended', identity: { name: 'Trần Một', origin: 'Nông dân', birthYear: 900, bornInto: null },
    entries: [{ nam: 910, text: 'Học chữ.' }], cursor: {}, milestones: [{ nam: 950, age: 50, kind: 'realm', text: 'Đột phá Trúc Cơ' }],
    people: { n1: { id: 'n1', name: 'Trần Lão', relation: 'con', address: 'phụ thân', kinOfPast: false, affinity: [[950, 80]], firstNam: 950, lastNam: 990, alive: true } },
    end: { cause: 'het_tho', age: 99, realm: 2, stage: 0, nam: 999, lineage: null }, familyId: 'f1', heirloom: { name: 'Kiếm sắt' }, received: null,
  });
  const r = createRecorder({ store, content: {}, schedule: () => 0, cancel: () => {} });
  await r.onState(g.tt.state());
  setRecorder(r);
  return g;
}

test('loadLives reads every life of the current save', async () => {
  await setup();
  const { lives, index } = await loadLives();
  assert.deepEqual(lives.map((x) => x.kiep).sort(), [1, 2]);
  assert.equal(index.saveId, 's1');
});

test('the panel seals the living life and lists the ended one', async () => {
  const g = await setup();
  const el = g.el('panel');
  const off = chronicleFeature.mount(el, g.tt);
  await tick();
  const t = textOf(el);
  assert.match(t, /Đang ghi chép kiếp này \(2 sự kiện\)\. Mở được sau khi kiếp kết thúc\./);
  assert.match(t, /Trần Một/);
  assert.doesNotMatch(t, /Trần Hai/, 'nothing of the living life is shown');
  // Open the ended life, the full log, the tree and the export view: nothing throws.
  for (let round = 0; round < 3; round++) {
    for (const [, fn] of g.clicks.splice(0)) { fn(); await tick(); }
  }
  assert.match(textOf(el), /Tải JSON/, 'the clicks end on the export tab');
  off();
});

const clickText = async (g, text) => {
  const hit = g.clicks.filter(([t]) => t === text).pop();
  assert.ok(hit, 'button ' + text);
  hit[1]();
  await tick();
};

test('a life page shows the summary, family, people and the full log on demand', async () => {
  const g = await setup();
  const copied = [];
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async (t) => { copied.push(t); } } }, configurable: true });
  const el = g.el('panel');
  const off = chronicleFeature.mount(el, g.tt);
  await tick();
  await clickText(g, 'Xem');
  let t = textOf(el);
  assert.match(t, /Kiếp 1: Trần Một, Nông dân/);
  assert.match(t, /Dòng họ Trần gia/);
  assert.match(t, /Gia bảo để lại Kiếm sắt/);
  assert.match(t, /50 tuổi · Đột phá Trúc Cơ/);
  assert.match(t, /Trần Lão · con · gọi là "phụ thân"/);
  assert.doesNotMatch(t, /Học chữ/);
  await clickText(g, 'Xem toàn bộ nhật ký');
  assert.match(textOf(el), /10 tuổi · Học chữ\./);
  await clickText(g, 'Chép đời này');
  await tick();
  assert.match(copied[0], /Trần Một — Kiếp 1/);
  await clickText(g, 'Gia phả');
  assert.match(textOf(el), /1\. Kiếp 1: Trần Một, người lập họ/);
  await clickText(g, 'Chép Trần gia');
  await tick();
  assert.match(copied[1], /Trần gia/);
  off();
  delete globalThis.navigator;
});
