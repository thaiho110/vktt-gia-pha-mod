import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleLives, summaryOf, timelineOf, peopleOf, toText, familyToText, toJson } from '../src/core/chronicle.js';

function life(kiep, status, over = {}) {
  return {
    kiep, status,
    identity: { name: 'Trần Minh', gender: 'nam', origin: 'Con thợ rèn', hometown: 'slot.9', birthYear: 984, root: 'song kim moc', talent: 'Phàm thể', bornInto: 'f1' },
    entries: [{ nam: 1000, text: 'Kiếp thứ 2: Trần Minh.' }, { nam: 1010, text: 'Bế quan.' }, { nam: 1020, text: 'Đột phá.' }],
    cursor: { n: 3 },
    milestones: [{ nam: 1020, age: 36, kind: 'realm', text: 'Đột phá Luyện Khí' }],
    people: {},
    end: status === 'ended' ? { cause: 'het_tho', age: 96, realm: 2, stage: 1, nam: 1080, lineage: null } : null,
    familyId: 'f1',
    heirloom: status === 'ended' ? { itemId: 'item.kiem', name: 'Kiếm sắt', grade: 1, familyId: 'f1', fromKiep: kiep } : null,
    received: null,
    ...over,
  };
}

test('visibleLives hides living', () => {
  const list = visibleLives([life(1, 'ended'), life(3, 'living'), life(2, 'unfinished')]);
  assert.deepEqual(list.map((r) => r.kiep), [2, 1]);
  assert.deepEqual(visibleLives(undefined), []);
});

test('summaryOf an ended and an unfinished life', () => {
  const s = summaryOf(life(2, 'ended'), { realmName: () => 'Trúc Cơ tầng 1' });
  assert.match(s, /Trần Minh/);
  assert.match(s, /96 tuổi/);
  assert.match(s, /hết thọ mà mất/);
  assert.match(s, /Trúc Cơ tầng 1/);
  assert.match(summaryOf(life(2, 'unfinished')), /dừng giữa chừng/);
});

test('timelineOf collapses to milestones unless full', () => {
  const rec = life(2, 'ended');
  assert.deepEqual(timelineOf(rec, { full: false }), [{ age: 36, text: 'Đột phá Luyện Khí', milestone: true }]);
  const full = timelineOf(rec, { full: true });
  assert.equal(full.length, 4);
  assert.deepEqual(full.map((x) => x.age), [16, 26, 36, 36]);
  assert.equal(full.filter((x) => x.milestone).length, 1);
  assert.equal(full[2].milestone, true, 'a milestone comes before the log lines of the same year');
});

test('peopleOf order', () => {
  const p = (id, relation, aff) => ({ id, name: id, relation, address: '', kinOfPast: false, affinity: [[1, aff]], firstNam: 1, lastNam: 2, alive: true });
  const rec = life(2, 'ended', {
    people: {
      a: p('fan', '', 95), b: p('foe', 'ke_thu', -90), c: p('kid', 'con', 60), d: p('master', 'su_phu', 70), e: p('wife', 'dao_lu', 99), f: p('meh', 'bang_huu', 55),
    },
  });
  assert.deepEqual(peopleOf(rec).map((x) => x.id), ['kid', 'master', 'wife', 'foe', 'fan', 'meh']);
});

test('toText contains name, kiếp, cause and heirloom', () => {
  const t = toText(life(2, 'ended', { received: { name: 'Thạch đỉnh' } }));
  for (const want of ['Trần Minh', 'Kiếp 2', 'hết thọ mà mất', 'Kiếm sắt', 'Thạch đỉnh', 'Đột phá Luyện Khí']) assert.ok(t.includes(want), want);
});

test('familyToText lists generations', () => {
  const t = familyToText({ familyId: 'f1', name: 'Trần gia', generations: [{ kiep: 1, name: 'Bạch Minh', status: 'ended', bornInto: false }, { kiep: 2, name: 'Trần Minh', status: 'unfinished', bornInto: true }], members: ['Trần Lão'], ancestorUnknown: true });
  for (const want of ['Trần gia', 'Bạch Minh', 'Trần Minh', 'Trần Lão', 'dừng giữa chừng', 'tổ tiên không rõ']) assert.ok(t.includes(want), want);
});

test('toJson round-trips through JSON.parse with the same keys', () => {
  const lives = [life(1, 'ended'), life(2, 'unfinished')];
  const index = { saveId: 's1', lastKiep: 2, families: {}, pendingHeirloom: null, mark: null, births: { 2: 'f1' } };
  const back = JSON.parse(toJson(lives, index));
  assert.equal(back.mod, 'gia_pha');
  assert.deepEqual(back.index, index);
  assert.deepEqual(back.lives, lives);
});
