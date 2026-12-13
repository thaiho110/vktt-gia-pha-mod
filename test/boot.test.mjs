import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeGame } from './fake_game.mjs';

test('boot registers the mod, gp-prefixed actions and mountable panels', async () => {
  const g = makeFakeGame({ state: { run: undefined, meta: { kiep: 0 } } });
  await import('../main.js');
  const entry = window.tuTienMods.find((m) => m.id === 'gia_pha');
  assert.ok(entry, 'mod registered');
  entry.boot(g.tt, g.mod);
  entry.ready(g.tt, g.mod);
  for (const name of Object.keys(g.actions)) assert.match(name, /^gp[A-Z]/);
  for (const p of g.panels) assert.doesNotThrow(() => p.mount(g.el('panel'), g.tt));
});
