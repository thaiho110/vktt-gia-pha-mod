import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeGame } from './fake_game.mjs';
import { setEnv } from '../src/core/env.js';
import { recorderFeature, getCurrent, whenRecorder } from '../src/features/recorder.js';

test('ready records the game with its own realm names, sect names and address terms', async () => {
  const run = {
    kiep: 1, nam: 1000, namBatDau: 1000, log: [{ nam: 1000, text: 'Sinh ra.' }], flags: {},
    factionOverlay: { k: { kind: 'sect', name: 'Huyết Sát Tông', slot: 'slot.s' } },
    npc: { m: { ten: 'Sư Phụ', song: true, danhPhan: 'su_phu', haoCam: 70 } },
    nhanVat: { ten: 'Lâm A', tuoi: 16, canhGioi: 0, tieuCanhGioi: 0 },
  };
  const src = {
    'core/kernel/realms': { tenCanhGioi: (r, s) => `Cảnh ${r}.${s}` },
    'core/character/address': { npcSpeaker: (ctx, npc) => ({ bond: npc.danhPhan }), addressVars: (ctx, sp) => ({ goi: sp.bond === 'su_phu' ? 'đồ nhi' : 'ngươi' }) },
  };
  const g = makeFakeGame({ state: { run, meta: { kiep: 0 } }, src });
  setEnv(g.tt, g.mod);
  await recorderFeature.ready(g.tt, g.mod);
  const r = await whenRecorder();
  await r.idle();
  assert.equal(getCurrent().rec.people.m.address, 'đồ nhi');
  assert.ok(g.toasts.some((t) => t.includes('không lưu được')), 'Node has no IndexedDB: memory, with the warning');
  const next = structuredClone(run);
  next.nhanVat.canhGioi = 1;
  next.flags.mon_phai = 'slot.s';
  next.log.push({ nam: 1001, text: 'Đột phá.' });
  g.setState({ run: next, meta: { kiep: 0 } });
  await r.idle();
  assert.deepEqual(getCurrent().rec.milestones.map((m) => m.text), ['Đột phá Cảnh 1.0', 'Gia nhập Huyết Sát Tông']);
});
