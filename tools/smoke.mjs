// Dev tool: boots the mod in the shared fake game, mounts every panel (in and out of a run), clicks every
// button and reports failures. Usage: npm run smoke
import { makeFakeGame } from '../test/fake_game.mjs';

const failures = [];
const run = {
  kiep: 2, nam: 30, namBatDau: 1, ketThuc: false, log: [{ nam: 1, text: 'Sinh ra.' }], npc: {}, family: { members: [] }, flags: {},
  nhanVat: { ten: 'Lâm Ta', tuoi: 30, canhGioi: 1, tieuCanhGioi: 1, tuiDo: {}, chiSo: {} },
};
const g = makeFakeGame({ state: { run, meta: { kiep: 1 } } });
await import(new URL('../main.js', import.meta.url).href);
const entry = window.tuTienMods.find((m) => m.id === 'gia_pha');
entry.boot(g.tt, g.mod);
entry.ready(g.tt, g.mod);
await new Promise((r) => setTimeout(r, 20)); // async ready hooks (storage) settle
const { getCurrent } = await import(new URL('../src/features/recorder.js', import.meta.url).href);
const cur = getCurrent();
if (!cur || cur.rec.entries.length !== 1) failures.push('recorder did not record the run');
console.log('recorder:', cur ? `kiếp ${cur.rec.kiep}, ${cur.rec.entries.length} entries, save ${cur.saveId}` : '(none)');
console.log('actions:', Object.keys(g.actions).join(',') || '(none)');
console.log('panels:', g.panels.map((p) => p.id + '=' + p.title).join(' | ') || '(none)');

const mountAll = (label) => g.panels.map((p) => {
  try { return p.mount(g.el('panel'), g.tt); } catch (e) { failures.push(`${label} mount ${p.id}: ${e.message}`); return null; }
});
// An ended earlier life, so the chronicle has something to show.
const { getRecorder } = await import(new URL('../src/features/recorder.js', import.meta.url).href);
await getRecorder().store.put('life:s1:1', {
  kiep: 1, status: 'ended', identity: { name: 'Lâm Tổ', origin: 'Nông dân', birthYear: -80, bornInto: null },
  entries: [{ nam: -70, text: 'Học chữ.' }], cursor: {}, milestones: [{ nam: -30, age: 50, kind: 'realm', text: 'Đột phá' }],
  people: { n1: { id: 'n1', name: 'Lâm Nhi', relation: 'con', address: 'phụ thân', kinOfPast: false, affinity: [[-30, 80]], firstNam: -30, lastNam: 0, alive: true } },
  end: { cause: 'het_tho', age: 80, realm: 2, stage: 0, nam: 0, lineage: null }, familyId: null, heirloom: null, received: null,
});
const cleanups = mountAll('in-run');
let clicked = 0;
for (let round = 0; round < 4; round++) {
  await new Promise((r) => setTimeout(r, 10)); // panels read the store asynchronously
  for (const [text, fn] of g.clicks.splice(0)) {
    clicked++;
    try { fn(); } catch (e) { failures.push(`click ${text}: ${e.message}`); }
  }
}
await new Promise((r) => setTimeout(r, 10));
cleanups.forEach((c) => { try { if (c) c(); } catch (e) { failures.push('cleanup: ' + e.message); } });
g.setState({ run: undefined, meta: { kiep: 2 } });
mountAll('no-run').forEach((c) => c && c());

// Node has no IndexedDB: the storage fallback is expected here.
g.logs.filter((l) => /fail|Error|Duplicate/i.test(l) && !l.includes('storage unavailable')).forEach((l) => failures.push('mod log: ' + l));
if (g.toasts.filter((t) => t.includes('không lưu được')).length !== 1) failures.push('storage fallback toast not shown exactly once');
g.toasts.filter((t) => t.startsWith('Lỗi')).forEach((t) => failures.push('toast: ' + t));
if (failures.length) { console.error('FAIL (' + failures.length + '):\n  ' + failures.join('\n  ')); process.exit(1); }
console.log(`OK: smoke test passed (${clicked} buttons clicked)`);
process.exit(0);
