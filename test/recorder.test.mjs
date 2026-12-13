import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newLifeRecord, appendLog, snapshotOf, diffMilestones, updatePeople, finishLife, classify,
} from '../src/core/recorder.js';
import { createRecorder } from '../src/features/recorder.js';
import { createStore } from '../src/core/store.js';

const logOf = (from, to) => Array.from({ length: to - from }, (_, i) => ({ nam: from + i, text: 'Sự kiện ' + (from + i) }));

function baseRun(over = {}) {
  return {
    kiep: 1, nam: 100, namBatDau: 100, xuatPhat: 'slot.a', ketThuc: undefined, log: [], npc: {}, flags: {},
    family: { members: [] }, grudges: [],
    nhanVat: { ten: 'Lâm Phong', gioiTinh: 'nam', xuatThan: 'nong_dan', tuoi: 16, canhGioi: 0, tieuCanhGioi: 0, linhCan: { pham: 'song', he: ['kim', 'moc'] }, theChat: 'the_chat.pham_the', nghe: {} },
    ...over,
  };
}

test('newLifeRecord fills the identity', () => {
  const content = { origins: new Map([['origin.nong_dan', { ten: 'Nông dân' }]]), theChat: new Map([['the_chat.pham_the', { ten: 'Phàm thể' }]]) };
  const rec = newLifeRecord(baseRun(), content, 'f1');
  assert.equal(rec.kiep, 1);
  assert.equal(rec.status, 'living');
  assert.equal(rec.identity.name, 'Lâm Phong');
  assert.equal(rec.identity.origin, 'Nông dân');
  assert.equal(rec.identity.birthYear, 84);
  assert.equal(rec.identity.talent, 'Phàm thể');
  assert.equal(rec.identity.bornInto, 'f1');
  assert.deepEqual(rec.entries, []);
});

test('appendLog adds only new entries across the 200 trim', () => {
  const rec = newLifeRecord(baseRun(), {}, null);
  assert.equal(appendLog(rec, logOf(0, 200)), 200);
  assert.equal(appendLog(rec, logOf(50, 250)), 50);
  assert.equal(rec.entries.length, 250);
  assert.equal(new Set(rec.entries.map((e) => e.nam)).size, 250);
  assert.equal(rec.cursor.lastNam, 249);
});

test('appendLog keeps repeated identical lines', () => {
  const rec = newLifeRecord(baseRun(), {}, null);
  const same = { nam: 5, text: 'Bế quan.' };
  appendLog(rec, [{ nam: 4, text: 'A' }, same]);
  assert.equal(appendLog(rec, [{ nam: 4, text: 'A' }, same, { ...same }]), 1);
  assert.equal(rec.entries.length, 3);
});

test('appendLog stores the message key and params', () => {
  const rec = newLifeRecord(baseRun(), {}, null);
  appendLog(rec, [{ nam: 1, text: 'x', msg: { k: 'log.a', p: { n: 1 } } }]);
  assert.deepEqual(rec.entries[0], { nam: 1, text: 'x', k: 'log.a', p: { n: 1 } });
});

test('resume after reload dedupes', () => {
  const rec = newLifeRecord(baseRun(), {}, null);
  appendLog(rec, logOf(0, 120));
  const restored = structuredClone(rec);
  assert.equal(appendLog(restored, logOf(0, 120)), 0);
  assert.equal(appendLog(restored, logOf(0, 121)), 1);
});

test('tolerates missing fields', () => {
  const rec = newLifeRecord({ kiep: 2 }, undefined, null);
  assert.equal(appendLog(rec, undefined), 0);
  assert.equal(appendLog(rec, [null, { nam: 1 }]), 0);
  assert.doesNotThrow(() => snapshotOf({}));
  assert.doesNotThrow(() => updatePeople(rec, { nam: 1 }, () => ''));
  assert.deepEqual(diffMilestones(null, snapshotOf({}), {}), []);
  assert.equal(classify(null, {}), 'none');
  assert.equal(classify(null, null), 'none');
});

test('diffMilestones realm up, sect join, child, craft, kin death', () => {
  const run = baseRun({
    npc: {
      c1: { ten: 'Lâm Nhi', song: true, danhPhan: 'con' },
      k1: { ten: 'Lâm Lão', song: true, danhPhan: 'con' },
    },
    family: { members: ['k1'] },
  });
  const prev = snapshotOf(run);
  run.nhanVat.canhGioi = 1;
  run.nhanVat.tieuCanhGioi = 1;
  run.flags.mon_phai = 'slot.sect';
  run.tongMon = { slot: 'slot.sect', capBac: 0, congTich: 0 };
  run.family.members = ['k1', 'c1'];
  run.nhanVat.nghe = { luyen_dan: { bac: 1, kinhNghiem: 0 } };
  run.npc.k1.song = false;
  const kinds = diffMilestones(prev, snapshotOf(run), run).map((m) => m.kind).sort();
  assert.deepEqual(kinds, ['child', 'craft', 'kin_death', 'realm', 'sect_join']);
  const realm = diffMilestones(prev, snapshotOf(run), run, { realmName: (r) => 'Luyện Khí' + r }).find((m) => m.kind === 'realm');
  assert.equal(realm.text, 'Đột phá Luyện Khí1');
  assert.equal(realm.nam, 100);
  assert.equal(realm.age, 16);
});

test('diffMilestones on first sight is empty', () => {
  assert.deepEqual(diffMilestones(null, snapshotOf(baseRun()), baseRun()), []);
});

test('updatePeople keeps family, master, partner and extreme affinity', () => {
  const run = baseRun({
    npc: {
      kid: { ten: 'Con', song: true, danhPhan: 'con', haoCam: 60 },
      fan: { ten: 'Bạn', song: true, haoCam: 95, kinOfPast: true },
      foe: { ten: 'Thù', song: true, haoCam: -80 },
      ss: { ten: 'Lạ', song: true, haoCam: 50 },
      gone: { ten: 'Chưa gặp', song: true, chuaGap: true, danhPhan: 'su_phu' },
    },
  });
  const rec = newLifeRecord(run, {}, null);
  let calls = 0;
  updatePeople(rec, run, () => { calls++; return 'tiền bối'; });
  assert.deepEqual(Object.keys(rec.people).sort(), ['fan', 'foe', 'kid']);
  assert.equal(rec.people.fan.kinOfPast, true);
  assert.equal(rec.people.kid.relation, 'con');
  assert.equal(rec.people.kid.address, 'tiền bối');
  assert.deepEqual(rec.people.kid.affinity, [[100, 60]]);
  run.nam = 101;
  updatePeople(rec, run, () => 'x');
  assert.deepEqual(rec.people.kid.affinity, [[100, 60]], 'no change, no point');
  run.nam = 102;
  run.npc.kid.haoCam = 70;
  run.npc.kid.song = false;
  updatePeople(rec, run, () => 'x');
  assert.deepEqual(rec.people.kid.affinity, [[100, 60], [102, 70]]);
  assert.equal(rec.people.kid.alive, false);
  assert.equal(rec.people.kid.lastNam, 102);
  assert.equal(calls, 3, 'address is read when a person is added, not every time');
});

test('finishLife seals the end with the matching lineage', () => {
  const run = baseRun({ kiep: 3, nam: 180, ketThuc: { lyDo: 'het_tho', nam: 180 } });
  run.nhanVat.tuoi = 96;
  run.nhanVat.canhGioi = 2;
  const rec = newLifeRecord(run, {}, null);
  finishLife(rec, run, [{ kiep: 2, surname: 'X' }, { kiep: 3, surname: 'Lâm', name: 'Lâm gia' }]);
  assert.equal(rec.status, 'ended');
  assert.deepEqual(rec.end, { cause: 'het_tho', age: 96, realm: 2, stage: 0, nam: 180, lineage: { kiep: 3, surname: 'Lâm', name: 'Lâm gia' } });
});

test('classify', () => {
  assert.equal(classify(null, baseRun()), 'newLife');
  assert.equal(classify({ kiep: 1, ended: false }, baseRun({ kiep: 2 })), 'newLife');
  assert.equal(classify({ kiep: 1, ended: false }, baseRun()), 'continue');
  assert.equal(classify({ kiep: 1, ended: false }, baseRun({ ketThuc: { lyDo: 'x', nam: 1 } })), 'died');
  assert.equal(classify({ kiep: 1, ended: true }, baseRun({ ketThuc: { lyDo: 'x', nam: 1 } })), 'none');
});

// ---- wiring ------------------------------------------------------------------------------

function manualTimer() {
  const jobs = [];
  return { schedule: (fn) => { jobs.push(fn); return jobs.length; }, cancel: () => {}, run: () => jobs.splice(0).forEach((f) => f()), jobs };
}

async function recorderWith(store, timer = manualTimer()) {
  const r = createRecorder({ store, content: {}, schedule: timer.schedule, cancel: timer.cancel });
  return { r, timer };
}

test('first sight does not create past records', async () => {
  const store = await createStore('memory');
  const { r } = await recorderWith(store);
  await r.onState({ run: baseRun({ kiep: 5, nam: 300, namBatDau: 120, log: logOf(280, 300) }), meta: { kiep: 4 } });
  await r.flush();
  const keys = await store.keys('life:');
  assert.deepEqual(keys, ['life:s1:5']);
  assert.equal(r.getCurrent().rec.entries.length, 20);
  const save = await store.get('save:s1');
  assert.equal(save.lastKiep, 5);
});

test('unfinished when a later kiep appears', async () => {
  const store = await createStore('memory');
  await store.put('profile', { current: 's1', seen: [{ saveId: 's1', maxKiep: 3, metaKiep: 2 }] });
  const old = newLifeRecord(baseRun({ kiep: 3 }), {}, null);
  await store.put('life:s1:3', old);
  const { r } = await recorderWith(store);
  await r.onState({ run: baseRun({ kiep: 4 }), meta: { kiep: 3 } });
  await r.flush();
  assert.equal((await store.get('life:s1:3')).status, 'unfinished');
  assert.equal((await store.get('life:s1:4')).status, 'living');
});

test('reload mid-life resumes the stored record without duplicates', async () => {
  const store = await createStore('memory');
  const a = await recorderWith(store);
  await a.r.onState({ run: baseRun({ log: logOf(0, 10) }), meta: { kiep: 0 } });
  await a.r.flush();
  const b = await recorderWith(store);
  await b.r.onState({ run: baseRun({ log: logOf(0, 12) }), meta: { kiep: 0 } });
  await b.r.flush();
  assert.equal(b.r.getCurrent().rec.entries.length, 12);
  assert.equal((await store.get('life:s1:1')).entries.length, 12);
});

test('persists after the debounce and at once on death', async () => {
  const store = await createStore('memory');
  const { r, timer } = await recorderWith(store);
  await r.onState({ run: baseRun({ log: logOf(0, 3) }), meta: { kiep: 0 } });
  await r.onState({ run: baseRun({ log: logOf(0, 5) }), meta: { kiep: 0 } });
  assert.equal(timer.jobs.length > 0, true, 'a trailing write is scheduled');
  timer.run();
  await r.idle();
  assert.equal((await store.get('life:s1:1')).entries.length, 5);
  await r.onState({ run: baseRun({ log: logOf(0, 6), ketThuc: { lyDo: 'tu_nan', nam: 105 } }), meta: { kiep: 0, lineages: [] } });
  await r.idle();
  const ended = await store.get('life:s1:1');
  assert.equal(ended.status, 'ended');
  assert.equal(ended.end.cause, 'tu_nan');
  assert.equal(ended.entries.length, 6);
});

test('the same state twice does no work', async () => {
  const store = await createStore('memory');
  const { r } = await recorderWith(store);
  const s = { run: baseRun({ log: logOf(0, 3) }), meta: { kiep: 0 } };
  await r.onState(s);
  assert.equal(r.onState(s), null, 'skipped synchronously');
});

test('a broken state never throws', async () => {
  const store = await createStore('memory');
  const { r } = await recorderWith(store);
  await r.onState(undefined);
  await r.onState({ run: { kiep: 'x' } });
  await r.onState({ run: { kiep: 1, log: 'not an array', npc: null, nhanVat: null } });
  await r.flush();
});

test('death attaches the family and leaves the heirloom', async () => {
  const store = await createStore('memory');
  const content = { items: new Map([['item.kiem_sat', { ten: 'Kiếm sắt', pham_cap: 1 }]]) };
  const r = createRecorder({ store, content, schedule: () => 0, cancel: () => {} });
  const run = baseRun();
  run.nhanVat.tuiDo = { 'item.kiem_sat': 1 };
  await r.onState({ run, meta: { kiep: 0 } });
  const index = await store.get('save:s1');
  index.mark = 'item.kiem_sat';
  await store.put('save:s1', index);
  const lineage = { surname: 'Lâm', kiep: 1, founder: 'Lâm Phong', slot: 'slot.a', size: 2, bestRealm: 1, names: ['Lâm Nhi'] };
  await r.onState({ run: { ...run, ketThuc: { lyDo: 'het_tho', nam: 170 } }, meta: { kiep: 1, lineages: [lineage] } });
  await r.idle();
  const after = await store.get('save:s1');
  assert.equal(after.families.f1.surname, 'Lâm');
  assert.equal(after.pendingHeirloom.itemId, 'item.kiem_sat');
  assert.equal(after.mark, null);
  const life = await store.get('life:s1:1');
  assert.equal(life.familyId, 'f1');
  assert.equal(life.heirloom.itemId, 'item.kiem_sat');
});

test('appendLog keeps a fourth identical line while the log is not full', () => {
  const rec = newLifeRecord(baseRun(), {}, null);
  const A = { nam: 1, text: 'A' };
  const B = { nam: 2, text: 'B' };
  appendLog(rec, [A, B, B, B]);
  assert.equal(appendLog(rec, [A, B, B, B, B]), 1);
  assert.equal(rec.entries.length, 5);
});

test('appendLog after the game rolled back to an older save does not duplicate', () => {
  const rec = newLifeRecord(baseRun(), {}, null);
  appendLog(rec, logOf(0, 10));
  rec.milestones.push({ nam: 9, age: 1, kind: 'realm', text: 'x' }, { nam: 3, age: 1, kind: 'realm', text: 'y' });
  appendLog(rec, logOf(0, 8));
  assert.deepEqual(rec.entries.map((e) => e.nam), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(rec.milestones.map((m) => m.nam), [3], 'milestones after the rollback are dropped');
  assert.equal(appendLog(rec, logOf(0, 9)), 1);
});

test('appendLog that loses its place adds only newer years', () => {
  const rec = newLifeRecord(baseRun(), {}, null);
  appendLog(rec, logOf(0, 10));
  const rewritten = logOf(0, 11).map((e) => (e.nam >= 7 && e.nam <= 9 ? { ...e, text: e.text + ' (sửa)' } : e));
  assert.equal(appendLog(rec, rewritten), 1);
  assert.equal(rec.entries.length, 11);
});

test('a death undone by a rollback reopens the life and gives the mark back', async () => {
  const store = await createStore('memory');
  const content = { items: new Map([['item.kiem_sat', { ten: 'Kiếm sắt', pham_cap: 1 }]]) };
  const r = createRecorder({ store, content, schedule: () => 0, cancel: () => {} });
  const run = baseRun({ log: logOf(0, 5) });
  run.nhanVat.tuiDo = { 'item.kiem_sat': 1 };
  await r.onState({ run, meta: { kiep: 0 } });
  const index = await store.get('save:s1');
  index.mark = 'item.kiem_sat';
  await store.put('save:s1', index);
  const lineage = { surname: 'Lâm', kiep: 1, founder: 'Lâm Phong', slot: 'slot.a', size: 2, bestRealm: 1, names: [] };
  await r.onState({ run: { ...run, log: logOf(0, 6), ketThuc: { lyDo: 'het_tho', nam: 105 } }, meta: { kiep: 1, lineages: [lineage] } });
  await r.idle();
  assert.equal((await store.get('save:s1')).pendingHeirloom.itemId, 'item.kiem_sat');
  await r.onState({ run: { ...run, log: logOf(0, 4) }, meta: { kiep: 0 } });
  await r.idle();
  const life = r.getCurrent().rec;
  assert.equal(life.status, 'living');
  assert.equal(life.end, null);
  assert.equal(life.entries.length, 4);
  const after = await store.get('save:s1');
  assert.equal(after.mark, 'item.kiem_sat');
  assert.equal(after.pendingHeirloom, null);
});
