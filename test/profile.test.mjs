import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSaveId } from '../src/core/profile.js';

test('resolveSaveId first sight', () => {
  const r = resolveSaveId(null, 3, 4);
  assert.equal(r.isNewSave, true);
  assert.equal(r.saveId, 's1');
  assert.equal(r.profile.current, 's1');
  assert.deepEqual(r.profile.seen, [{ saveId: 's1', maxKiep: 4, metaKiep: 3 }]);
});

test('resolveSaveId same save', () => {
  const profile = { current: 's1', seen: [{ saveId: 's1', maxKiep: 4, metaKiep: 3 }] };
  const r = resolveSaveId(profile, 4, 5);
  assert.equal(r.isNewSave, false);
  assert.equal(r.saveId, 's1');
  assert.deepEqual(r.profile.seen, [{ saveId: 's1', maxKiep: 5, metaKiep: 4 }]);
});

test('resolveSaveId new save after reset', () => {
  const profile = { current: 's1', seen: [{ saveId: 's1', maxKiep: 8, metaKiep: 7 }] };
  const r = resolveSaveId(profile, 0, 1);
  assert.equal(r.isNewSave, true);
  assert.equal(r.saveId, 's2');
  assert.equal(r.profile.current, 's2');
  assert.equal(r.profile.seen.length, 2);
  assert.deepEqual(r.profile.seen[0], { saveId: 's1', maxKiep: 8, metaKiep: 7 });
});

test('resolveSaveId does not mutate its input', () => {
  const profile = { current: 's1', seen: [{ saveId: 's1', maxKiep: 4, metaKiep: 3 }] };
  const copy = structuredClone(profile);
  resolveSaveId(profile, 4, 5);
  assert.deepEqual(profile, copy);
});
