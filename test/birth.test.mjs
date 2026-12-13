import test from 'node:test';
import assert from 'node:assert/strict';
import { renameWithSurname, shouldOffer, applyBirth, MSG_TOO_LATE } from '../src/core/birth.js';
import { emptySaveIndex } from '../src/features/recorder.js';

const SURNAMES = ['Bạch', 'Trần', 'Âu Dương', 'Âu'];
const content = { items: new Map([['item.kiem_sat', { ten: 'Kiếm sắt', pham_cap: 1 }]]), bangTen: new Map([['bang_ten.nhan', { ho: SURNAMES }]]) };

function newRun(over = {}) {
  return {
    kiep: 2, nam: 1000, namBatDau: 1000, xuatPhat: 'slot.1', viTri: 'slot.1', daKhamPha: ['slot.1'], mods: [{ id: 'tien_trainer' }],
    log: [{ nam: 1000, msg: { k: 'Kiếp thứ {kiep}: {ten}, {xuat}, quê ở {que}.', p: { kiep: 2, ten: { npc: 'Bạch Minh', g: 'nam' }, xuat: 'Nông dân', que: { noi: 'slot.1' } } }, text: 'Kiếp thứ 2: Bạch Minh, Nông dân, quê ở Tiểu Thị.' }],
    nhanVat: { ten: 'Bạch Minh', tuiDo: {} },
    lineageSeeds: [{ surname: 'Trần', kiep: 1, founder: 'Trần Một', slot: 'slot.9', size: 2, bestRealm: 1, names: [] }],
    factionOverlay: { fk1: { kind: 'clan', name: 'Trần gia', surname: 'Trần', origin: 'lineage', lineage: 0, slot: 'slot.9' } },
    ...over,
  };
}
const arg = (heirloomId = null) => ({ familyId: 'f1', surname: 'Trần', name: 'Trần gia', home: 'slot.9', homeName: 'Hạ Thành', heirloomId, founderName: 'Trần Một' });

test('renameWithSurname replaces a one-word surname', () => {
  assert.equal(renameWithSurname('Bạch Minh', 'Trần', ['Bạch', 'Trần']), 'Trần Minh');
});

test('renameWithSurname replaces a two-word surname', () => {
  assert.equal(renameWithSurname('Âu Dương Phong', 'Trần', ['Âu', 'Âu Dương', 'Trần']), 'Trần Phong');
});

test('renameWithSurname with an unknown surname replaces the first word', () => {
  assert.equal(renameWithSurname('Lạ Minh Tâm', 'Trần', []), 'Trần Minh Tâm');
  assert.equal(renameWithSurname('Minh', 'Trần', []), 'Trần Minh');
});

test('gpBirth renames, moves the start and fixes the birth line', () => {
  const run = newRun();
  const r = applyBirth(run, arg(), content);
  assert.equal(r.error, '');
  assert.equal(run.nhanVat.ten, 'Trần Minh');
  assert.equal(run.viTri, 'slot.9');
  assert.equal(run.xuatPhat, 'slot.9');
  assert.deepEqual(run.daKhamPha, ['slot.1', 'slot.9']);
  assert.equal(run.log[0].msg.p.ten.npc, 'Trần Minh');
  assert.deepEqual(run.log[0].msg.p.que, { noi: 'slot.9' });
  assert.equal(run.log[0].text, 'Kiếp thứ 2: Trần Minh, Nông dân, quê ở Hạ Thành.');
  assert.equal(r.line, 'Sinh ra trong Trần gia, hậu duệ của Trần Một.');
});

test('gpBirth adds exactly one heirloom', () => {
  let run = newRun();
  assert.equal(applyBirth(run, arg('item.kiem_sat'), content).line, 'Sinh ra trong Trần gia, hậu duệ của Trần Một. Mang theo gia bảo Kiếm sắt.');
  assert.equal(run.nhanVat.tuiDo['item.kiem_sat'], 1);
  run = newRun({ nhanVat: { ten: 'Bạch Minh', tuiDo: { 'item.kiem_sat': 3 } } });
  applyBirth(run, arg('item.kiem_sat'), content);
  assert.equal(run.nhanVat.tuiDo['item.kiem_sat'], 4);
  run = newRun();
  applyBirth(run, arg(null), content);
  assert.deepEqual(run.nhanVat.tuiDo, {});
});

test('gpBirth never adds a mod item or an unknown item', () => {
  for (const id of ['item.tien_trainer_x', 'item.unknown']) {
    const run = newRun();
    const r = applyBirth(run, arg(id), content);
    assert.deepEqual(run.nhanVat.tuiDo, {});
    assert.equal(r.line, 'Sinh ra trong Trần gia, hậu duệ của Trần Một.');
  }
});

test('gpBirth refuses after time moved', () => {
  const run = newRun({ nam: 1000.2 });
  const before = structuredClone(run);
  assert.equal(applyBirth(run, arg('item.kiem_sat'), content).error, MSG_TOO_LATE);
  assert.equal(MSG_TOO_LATE, 'Gia Phả: đã qua lúc chào đời, không đổi được.');
  assert.deepEqual(run, before);
});

test('gpBirth refuses a bad argument without changes', () => {
  const run = newRun();
  const before = structuredClone(run);
  assert.notEqual(applyBirth(run, { surname: '' }, content).error, '');
  assert.notEqual(applyBirth(null, arg(), content).error, '');
  assert.deepEqual(run, before);
});

test('shouldOffer at the start of a life with a candidate', () => {
  assert.equal(shouldOffer(newRun(), emptySaveIndex('s1')), true);
  assert.equal(shouldOffer(newRun({ nam: 1000.5 }), emptySaveIndex('s1')), false);
  assert.equal(shouldOffer(newRun({ lineageSeeds: [] }), emptySaveIndex('s1')), false);
  assert.equal(shouldOffer(newRun({ lineageSeeds: undefined }), emptySaveIndex('s1')), false);
  assert.equal(shouldOffer({}, emptySaveIndex('s1')), false);
});

test('prompt not offered when births[kiep] set', () => {
  const index = emptySaveIndex('s1');
  index.births[2] = 'f1';
  assert.equal(shouldOffer(newRun(), index), false);
  index.births[2] = 'none';
  assert.equal(shouldOffer(newRun(), index), false);
});
