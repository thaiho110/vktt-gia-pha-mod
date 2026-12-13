import test from 'node:test';
import assert from 'node:assert/strict';
import { modItemPrefixes, canMark, heirloomAtDeath, claimable, eligibleItems } from '../src/core/heirloom.js';

const content = {
  items: new Map([
    ['item.kiem_sat', { id: 'item.kiem_sat', ten: 'Kiếm sắt', pham_cap: 1 }],
    ['item.than_kiem', { id: 'item.than_kiem', ten: 'Thần kiếm', pham_cap: 8 }],
    ['item.tien_trainer_x', { id: 'item.tien_trainer_x', ten: 'Đồ mod', pham_cap: 8 }],
  ]),
};
const nv = (tuiDo) => ({ tuiDo });
const PREFIXES = ['item.tien_trainer_'];

test('modItemPrefixes reads run and meta mod lists', () => {
  const p = modItemPrefixes({ mods: [{ id: 'tien_trainer' }] }, { mods: [{ id: 'ho_tro' }, { id: 'tien_trainer' }] });
  assert.deepEqual(p.sort(), ['item.ho_tro_', 'item.tien_trainer_']);
  assert.deepEqual(modItemPrefixes(undefined, null), []);
});

test('canMark refuses mod items', () => {
  assert.equal(canMark(nv({ 'item.tien_trainer_x': 1 }), 'item.tien_trainer_x', PREFIXES, content), 'Vật phẩm của mod khác không làm gia bảo được.');
});

test('canMark refuses items the game does not know', () => {
  assert.equal(canMark(nv({ 'item.la': 1 }), 'item.la', PREFIXES, content), 'Vật phẩm của mod khác không làm gia bảo được.');
});

test('canMark refuses items not in bag', () => {
  assert.equal(canMark(nv({}), 'item.kiem_sat', PREFIXES, content), 'Vật phẩm không còn trong túi.');
  assert.equal(canMark(nv({ 'item.kiem_sat': 0 }), 'item.kiem_sat', PREFIXES, content), 'Vật phẩm không còn trong túi.');
  assert.equal(canMark(undefined, 'item.kiem_sat', PREFIXES, content), 'Vật phẩm không còn trong túi.');
});

test('canMark accepts a game item in bag', () => {
  assert.equal(canMark(nv({ 'item.kiem_sat': 2 }), 'item.kiem_sat', PREFIXES, content), '');
  assert.equal(canMark(nv({ 'item.than_kiem': 1 }), 'item.than_kiem', PREFIXES, content), '', 'no grade cap');
});

test('eligibleItems lists game items in the bag, best grade first', () => {
  const list = eligibleItems(nv({ 'item.kiem_sat': 1, 'item.than_kiem': 1, 'item.tien_trainer_x': 1, 'item.la': 1 }), PREFIXES, content);
  assert.deepEqual(list.map((x) => x.id), ['item.than_kiem', 'item.kiem_sat']);
  assert.equal(list[0].name, 'Thần kiếm');
});

test('heirloomAtDeath returns the heirloom for a marked item still in the bag', () => {
  assert.deepEqual(heirloomAtDeath(nv({ 'item.than_kiem': 3 }), 'item.than_kiem', content, 'f1', 4), {
    itemId: 'item.than_kiem', name: 'Thần kiếm', grade: 8, familyId: 'f1', fromKiep: 4,
  });
});

test('heirloomAtDeath null when the item left the bag', () => {
  assert.equal(heirloomAtDeath(nv({ 'item.kiem_sat': 0 }), 'item.kiem_sat', content, 'f1', 4), null);
  assert.equal(heirloomAtDeath(nv({}), 'item.kiem_sat', content, 'f1', 4), null);
  assert.equal(heirloomAtDeath(nv({ 'item.kiem_sat': 1 }), null, content, 'f1', 4), null);
});

test('heirloomAtDeath null when no family', () => {
  assert.equal(heirloomAtDeath(nv({ 'item.kiem_sat': 1 }), 'item.kiem_sat', content, null, 4), null);
});

test('claimable only for the very next kiep and same family', () => {
  const pending = { itemId: 'item.kiem_sat', name: 'Kiếm sắt', grade: 1, familyId: 'fam', fromKiep: 4 };
  assert.equal(claimable(pending, 5, 'fam'), true);
  assert.equal(claimable(pending, 6, 'fam'), false);
  assert.equal(claimable(pending, 5, 'other'), false);
  assert.equal(claimable(null, 5, 'fam'), false);
});
