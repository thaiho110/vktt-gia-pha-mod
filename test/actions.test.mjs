import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeGame } from './fake_game.mjs';
import { setEnv } from '../src/core/env.js';
import { safeHandler, callAction, runAction, logToLife } from '../src/core/actions.js';

test('safeHandler logs a returned line, swallows errors and never ticks', () => {
  const g = makeFakeGame({ state: { run: { nam: 1, log: [] } } });
  setEnv(g.tt, g.mod);
  const env = { run: { nam: 1, log: [] } };
  assert.equal(safeHandler('a', () => 'Một dòng.')(env), 'khong_tick');
  assert.equal(env.run.log[0].text, 'Một dòng.');
  assert.equal(safeHandler('b', () => { throw new Error('hỏng'); })(env), 'khong_tick');
  assert.ok(g.logs.some((l) => l.includes('Action "b" failed')));
});

test('logToLife without the game log function only writes a dev log', () => {
  const g = makeFakeGame({ src: { 'core/kernel/context': {} } });
  setEnv(g.tt, g.mod);
  logToLife({ run: { log: [] } }, 'x');
  assert.ok(g.logs.some((l) => l.includes('missing core/kernel/context.log')));
});

test('callAction outside a run and a failing action report the error', () => {
  const g = makeFakeGame({ state: { run: undefined } });
  setEnv(g.tt, g.mod);
  assert.deepEqual(callAction('gpX'), { ok: false, loi: 'Chưa vào kiếp chơi' });
  g.setState({ run: { nhanVat: {} } });
  const r = callAction('gpMissing');
  assert.equal(r.ok, false);
  assert.equal(runAction('gpMissing', {}), null);
  assert.ok(g.toasts.some((t) => t.startsWith('Lỗi: ')));
});

test('runAction toasts the success text', () => {
  const g = makeFakeGame({ state: { run: { nam: 1, log: [], nhanVat: { ten: 'A' } } } });
  setEnv(g.tt, g.mod);
  g.mod.addAction('gpOk', safeHandler('gpOk', (e) => { e.run.nhanVat.ten = 'B'; }));
  const r = runAction('gpOk', {}, (res) => 'Tên: ' + res.run.nhanVat.ten);
  assert.equal(r.ok, true);
  assert.deepEqual(g.toasts, ['Tên: B']);
});
