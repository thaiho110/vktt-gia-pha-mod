import test from 'node:test';
import assert from 'node:assert/strict';
import { familyIdFor, onDeath, candidateFamilies, adoptCandidate, familyTree } from '../src/core/family.js';
import { emptySaveIndex } from '../src/features/recorder.js';

const content = { items: new Map([['item.kiem_sat', { ten: 'Kiếm sắt', pham_cap: 1 }]]) };
const rec = (kiep, name, bornInto = null, status = 'ended') => ({
  kiep, status, identity: { name, bornInto }, familyId: bornInto, heirloom: null, end: null,
});
const clan = (kiep, founder, surname = 'Trần', extra = {}) => ({ surname, kiep, founder, slot: 'slot.ha', size: 3, bestRealm: 2, names: ['Trần A', 'Trần B'], name: surname + ' gia', ...extra });

test('continuing family keeps its id', () => {
  const index = emptySaveIndex('s1');
  const r1 = rec(1, 'Trần Một');
  onDeath(index, r1, [clan(1, 'Trần Một')], { tuiDo: {} }, content);
  assert.equal(r1.familyId, 'f1');
  assert.equal(index.families.f1.founderName, 'Trần Một');
  assert.equal(index.families.f1.founderKiep, 1);
  const r2 = rec(2, 'Trần Hai', 'f1');
  onDeath(index, r2, [clan(2, 'Trần Hai'), clan(1, 'Trần Một')], { tuiDo: {} }, content);
  assert.equal(r2.familyId, 'f1');
  assert.deepEqual(index.families.f1.lives, [1, 2]);
  assert.equal(index.families.f1.founderName, 'Trần Một', 'the founder stays the first life');
  assert.equal(familyIdFor(index, clan(2, 'Trần Hai'), 'f1'), 'f1');
});

test('same surname not born into is a new family', () => {
  const index = emptySaveIndex('s1');
  onDeath(index, rec(1, 'Trần Một'), [clan(1, 'Trần Một')], {}, content);
  const r3 = rec(3, 'Trần Ba');
  onDeath(index, r3, [clan(3, 'Trần Ba')], {}, content);
  assert.equal(r3.familyId, 'f2');
  assert.deepEqual(Object.keys(index.families).sort(), ['f1', 'f2']);
});

test('a school lineage is not a family', () => {
  const index = emptySaveIndex('s1');
  const r = rec(1, 'A');
  onDeath(index, r, [{ ...clan(1, 'A'), kind: 'school' }], {}, content);
  assert.equal(r.familyId, null);
  assert.deepEqual(index.families, {});
});

test('onDeath sets pendingHeirloom only with a family and an item in bag', () => {
  let index = emptySaveIndex('s1');
  index.mark = 'item.kiem_sat';
  onDeath(index, rec(1, 'A'), [clan(1, 'A')], { tuiDo: { 'item.kiem_sat': 1 } }, content);
  assert.deepEqual(index.pendingHeirloom, { itemId: 'item.kiem_sat', name: 'Kiếm sắt', grade: 1, familyId: 'f1', fromKiep: 1 });
  assert.equal(index.mark, null, 'the mark is used up');

  index = emptySaveIndex('s1');
  index.mark = 'item.kiem_sat';
  onDeath(index, rec(1, 'A'), [], { tuiDo: { 'item.kiem_sat': 1 } }, content);
  assert.equal(index.pendingHeirloom, null, 'no family');

  index = emptySaveIndex('s1');
  index.mark = 'item.kiem_sat';
  onDeath(index, rec(1, 'A'), [clan(1, 'A')], { tuiDo: {} }, content);
  assert.equal(index.pendingHeirloom, null, 'item left the bag');
});

test('a life born into a family keeps it even without a new lineage', () => {
  const index = emptySaveIndex('s1');
  onDeath(index, rec(1, 'Trần Một'), [clan(1, 'Trần Một')], {}, content);
  const r2 = rec(2, 'Trần Hai', 'f1');
  onDeath(index, r2, [clan(1, 'Trần Một')], {}, content);
  assert.equal(r2.familyId, 'f1');
  assert.deepEqual(index.families.f1.lives, [1, 2]);
});

function runWithSeeds(kiep = 2) {
  return {
    kiep,
    lineageSeeds: [clan(1, 'Trần Một'), { ...clan(1, 'X'), kind: 'school' }, clan(0, 'Lý Cũ', 'Lý'), clan(0, 'Mất', 'Vũ')],
    factionOverlay: {
      fk1: { kind: 'clan', name: 'Trần gia', surname: 'Trần', origin: 'lineage', lineage: 0, slot: 'slot.ha' },
      fk2: { kind: 'sect', name: 'X phái', origin: 'lineage', lineage: 1, slot: 'slot.x' },
      fk3: { kind: 'clan', name: 'Lý gia', surname: 'Lý', origin: 'lineage', lineage: 2, slot: 'slot.ly' },
      fk9: { kind: 'clan', name: 'Khác', origin: 'player', slot: 'slot.k' },
    },
  };
}

test('candidateFamilies skips schools and missing factions', () => {
  const list = candidateFamilies(runWithSeeds(), emptySaveIndex('s1'));
  assert.deepEqual(list.map((c) => c.factionKey), ['fk1', 'fk3']);
  assert.equal(list[0].name, 'Trần gia');
  assert.equal(list[0].home, 'slot.ha');
  assert.equal(list[0].founderName, 'Trần Một');
  assert.equal(list[0].size, 3);
  assert.equal(list[0].bestRealm, 2);
});

test('candidateFamilies offers unrecorded lineage', () => {
  const index = emptySaveIndex('s1');
  const [, ly] = candidateFamilies(runWithSeeds(), index);
  assert.equal(ly.familyId, null);
  assert.equal(ly.heirloom, null);
  const id = adoptCandidate(index, ly);
  assert.equal(id, 'f1');
  assert.equal(index.families.f1.ancestorUnknown, true);
  assert.equal(index.families.f1.surname, 'Lý');
  assert.equal(index.families.f1.home, 'slot.ly');
  assert.equal(adoptCandidate(index, { ...ly, familyId: 'f1' }), 'f1', 'a known family is not created twice');
});

test('candidateFamilies matches a recorded family and its waiting heirloom', () => {
  const index = emptySaveIndex('s1');
  index.mark = 'item.kiem_sat';
  onDeath(index, rec(1, 'Trần Một'), [clan(1, 'Trần Một')], { tuiDo: { 'item.kiem_sat': 1 } }, content);
  const [tran] = candidateFamilies(runWithSeeds(2), index);
  assert.equal(tran.familyId, 'f1');
  assert.equal(tran.heirloom.itemId, 'item.kiem_sat');
  const [late] = candidateFamilies(runWithSeeds(3), index);
  assert.equal(late.heirloom, null, 'only the very next life');
});

test('candidateFamilies tolerates missing fields', () => {
  assert.deepEqual(candidateFamilies({}, emptySaveIndex('s1')), []);
  assert.deepEqual(candidateFamilies({ lineageSeeds: [null, 5] }, emptySaveIndex('s1')), []);
  assert.deepEqual(candidateFamilies(null, null), []);
});

test('familyTree orders generations by kiep and marks unfinished lives', () => {
  const index = emptySaveIndex('s1');
  onDeath(index, rec(3, 'Trần Ba', null), [clan(3, 'Trần Ba')], {}, content);
  index.families.f1.lives = [3];
  const lives = {
    3: rec(3, 'Trần Ba'),
    5: rec(5, 'Trần Năm', 'f1', 'unfinished'),
    4: rec(4, 'Trần Bốn', 'f1'),
  };
  index.families.f1.lives.push(4);
  const [tree] = familyTree(index, lives);
  assert.equal(tree.familyId, 'f1');
  assert.deepEqual(tree.generations, [
    { kiep: 3, name: 'Trần Ba', status: 'ended', bornInto: false },
    { kiep: 4, name: 'Trần Bốn', status: 'ended', bornInto: true },
    { kiep: 5, name: 'Trần Năm', status: 'unfinished', bornInto: true },
  ]);
  assert.equal(tree.ancestorUnknown, false);
});

test('candidateFamilies shows one entry per recorded family, the newest lineage', () => {
  const index = emptySaveIndex('s1');
  onDeath(index, rec(1, 'Trần Một'), [clan(1, 'Trần Một')], {}, content);
  onDeath(index, rec(2, 'Trần Hai', 'f1'), [clan(2, 'Trần Hai'), clan(1, 'Trần Một')], {}, content);
  const run = {
    kiep: 3,
    lineageSeeds: [{ ...clan(2, 'Trần Hai'), slot: 'slot.new' }, clan(1, 'Trần Một')],
    factionOverlay: {
      a: { kind: 'clan', name: 'Trần gia', origin: 'lineage', lineage: 0, slot: 'slot.new' },
      b: { kind: 'clan', name: 'Trần gia', origin: 'lineage', lineage: 1, slot: 'slot.old' },
    },
  };
  const list = candidateFamilies(run, index);
  assert.equal(list.length, 1);
  assert.equal(list[0].familyId, 'f1');
  assert.equal(list[0].home, 'slot.new');
  assert.equal(list[0].founderName, 'Trần Một', 'the family founder, not the latest lineage founder');
});

test('an adopted family (ancestor unknown) is offered once next generation, with its heirloom', () => {
  const index = emptySaveIndex('s1');
  const first = candidateFamilies({ kiep: 5, lineageSeeds: [clan(3, 'Trần Cũ')], factionOverlay: { a: { kind: 'clan', name: 'Trần gia', origin: 'lineage', lineage: 0, slot: 's' } } }, index);
  const id = adoptCandidate(index, first[0]);
  index.families[id].lives.push(5);
  index.pendingHeirloom = { itemId: 'item.kiem_sat', name: 'Kiếm sắt', grade: 1, familyId: id, fromKiep: 5 };
  const run6 = {
    kiep: 6,
    lineageSeeds: [clan(3, 'Trần Cũ')],
    factionOverlay: { a: { kind: 'clan', name: 'Trần gia', origin: 'lineage', lineage: 0, slot: 's' } },
  };
  const list = candidateFamilies(run6, index);
  assert.equal(list.length, 1);
  assert.equal(list[0].familyId, id);
  assert.equal(list[0].heirloom.itemId, 'item.kiem_sat');
  run6.lineageSeeds = [clan(5, 'Trần Năm'), clan(3, 'Trần Cũ')];
  run6.factionOverlay.b = { kind: 'clan', name: 'Trần gia', origin: 'lineage', lineage: 1, slot: 's' };
  run6.factionOverlay.a.lineage = 0;
  assert.equal(candidateFamilies(run6, index).length, 1, 'both lineages of the same family merge');
});
