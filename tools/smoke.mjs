// Dev tool: boots the mod in the shared fake game, mounts every panel (in and out of a run), clicks every
// button and reports failures. Usage: npm run smoke
import { makeFakeGame } from '../test/fake_game.mjs';

const failures = [];
const run = {
  nam: 30, ketThuc: false, log: [{ nam: 1, text: 'Sinh ra.' }], npc: {}, family: { members: [] }, flags: {},
  nhanVat: { ten: 'Lâm Ta', tuoi: 30, canhGioi: 1, tieuCanhGioi: 1, tuiDo: {}, chiSo: {} },
};
const g = makeFakeGame({ state: { run, meta: { kiep: 1 } } });
await import(new URL('../main.js', import.meta.url).href);
const entry = window.tuTienMods.find((m) => m.id === 'gia_pha');
entry.boot(g.tt, g.mod);
entry.ready(g.tt, g.mod);
console.log('actions:', Object.keys(g.actions).join(',') || '(none)');
console.log('panels:', g.panels.map((p) => p.id + '=' + p.title).join(' | ') || '(none)');

const mountAll = (label) => g.panels.map((p) => {
  try { return p.mount(g.el('panel'), g.tt); } catch (e) { failures.push(`${label} mount ${p.id}: ${e.message}`); return null; }
});
const cleanups = mountAll('in-run');
for (const [text, fn] of g.clicks.slice()) {
  try { fn(); } catch (e) { failures.push(`click ${text}: ${e.message}`); }
}
cleanups.forEach((c) => { try { if (c) c(); } catch (e) { failures.push('cleanup: ' + e.message); } });
g.setState({ run: undefined, meta: { kiep: 2 } });
mountAll('no-run').forEach((c) => c && c());

g.logs.filter((l) => /fail|Error|Duplicate/i.test(l)).forEach((l) => failures.push('mod log: ' + l));
g.toasts.filter((t) => t.startsWith('Lỗi')).forEach((t) => failures.push('toast: ' + t));
if (failures.length) { console.error('FAIL (' + failures.length + '):\n  ' + failures.join('\n  ')); process.exit(1); }
console.log(`OK: smoke test passed (${g.clicks.length} buttons clicked)`);
process.exit(0);
