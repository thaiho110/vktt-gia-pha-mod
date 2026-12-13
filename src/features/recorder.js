// =========================================================================
//  GIA PHẢ - RECORDER (wiring). Watches the game state and keeps one LifeRecord per life
//  in the mod's own store. Invisible: other features read it through getCurrent().
//  Cheap on every state change: a short key decides whether anything needs doing.
// =========================================================================
import { logRecord, toast, gameModule } from '../core/env.js';
import { createStore } from '../core/store.js';
import { resolveSaveId } from '../core/profile.js';
import { newLifeRecord, appendLog, snapshotOf, diffMilestones, updatePeople, finishLife, classify } from '../core/recorder.js';
import { onDeath } from '../core/family.js';

const PERSIST_MS = 5000;

export const lifeKey = (saveId, kiep) => `life:${saveId}:${kiep}`;
export const saveKey = (saveId) => `save:${saveId}`;

export function emptySaveIndex(saveId) {
  return { saveId, lastKiep: 0, families: {}, pendingHeirloom: null, mark: null, births: {} };
}

// Changes only when something the recorder cares about changed.
function cheapKey(state) {
  const run = state && state.run;
  if (!run || typeof run !== 'object') return 'none';
  const log = Array.isArray(run.log) ? run.log : [];
  const last = log[log.length - 1] || {};
  const nv = run.nhanVat || {};
  let crafts = 0;
  if (nv.nghe && typeof nv.nghe === 'object') for (const v of Object.values(nv.nghe)) crafts += (v && v.bac) || 0;
  return [
    run.kiep, run.ketThuc ? 1 : 0, log.length, last.nam, last.text, nv.canhGioi, nv.tieuCanhGioi,
    run.flags && run.flags.mon_phai, run.tongMon && run.tongMon.capBac,
    run.family && Array.isArray(run.family.members) ? run.family.members.length : 0,
    Array.isArray(run.grudges) ? run.grudges.length : 0, crafts,
  ].join('|');
}

/**
 * The recorder with its dependencies passed in (tests use a memory store and a manual timer).
 * @param {{ store, content?, names?, addressOf?, schedule?, cancel? }} deps
 */
export function createRecorder({ store, content, names, addressOf, schedule = setTimeout, cancel = clearTimeout }) {
  let current = null; // { saveId, rec, snap }
  let lastKey = null;
  let queue = Promise.resolve();
  let timer = null;

  const enqueue = (fn) => {
    queue = queue.then(fn).catch((e) => logRecord('recorder failed: ' + (e && e.stack ? e.stack : e)));
    return queue;
  };

  async function persistNow() {
    if (timer !== null) { cancel(timer); timer = null; }
    if (current) await store.put(lifeKey(current.saveId, current.rec.kiep), current.rec);
  }

  function persistSoon() {
    if (timer !== null) return;
    timer = schedule(() => { timer = null; enqueue(persistNow); }, PERSIST_MS);
  }

  async function startLife(state) {
    const run = state.run;
    if (current) await persistNow();
    const meta = state.meta || {};
    const got = resolveSaveId(await store.get('profile'), Number(meta.kiep) || 0, run.kiep);
    await store.put('profile', got.profile);
    const saveId = got.saveId;
    // Earlier lives still marked living ended without the recorder seeing it.
    for (const key of await store.keys(`life:${saveId}:`)) {
      const k = Number(key.split(':')[2]);
      if (!(k < run.kiep)) continue;
      const old = await store.get(key);
      if (old && old.status === 'living') { old.status = 'unfinished'; await store.put(key, old); }
    }
    const index = (await store.get(saveKey(saveId))) || emptySaveIndex(saveId);
    index.lastKiep = Math.max(Number(index.lastKiep) || 0, run.kiep);
    await store.put(saveKey(saveId), index);
    const stored = await store.get(lifeKey(saveId, run.kiep));
    const rec = stored || newLifeRecord(run, content, (index.births && index.births[run.kiep]) || null);
    current = { saveId, rec, snap: null };
    if (!stored) await persistNow();
  }

  async function handle(state) {
    const run = state && state.run;
    const kind = classify(current && current.rec ? { kiep: current.rec.kiep, ended: current.rec.status === 'ended' } : null, run);
    if (kind === 'none' && !(current && run && current.rec.kiep !== run.kiep)) return;
    if (!current || current.rec.kiep !== run.kiep) await startLife(state);
    const rec = current.rec;
    if (rec.status === 'ended' && !run.ketThuc) {
      // The game went back to a save from before this death (reload): the life goes on.
      const index = (await store.get(saveKey(current.saveId))) || emptySaveIndex(current.saveId);
      if (rec.heirloom) index.mark = rec.heirloom.itemId;
      if (index.pendingHeirloom && index.pendingHeirloom.fromKiep === rec.kiep) index.pendingHeirloom = null;
      await store.put(saveKey(current.saveId), index);
      rec.status = 'living';
      rec.end = null;
      rec.heirloom = null;
      current.snap = null;
    }
    if (rec.status === 'ended') return;
    appendLog(rec, run.log);
    const snap = snapshotOf(run);
    rec.milestones.push(...diffMilestones(current.snap, snap, run, names));
    current.snap = snap;
    updatePeople(rec, run, addressOf);
    if (run.ketThuc) {
      const lineages = state.meta && state.meta.lineages;
      finishLife(rec, run, lineages);
      const index = (await store.get(saveKey(current.saveId))) || emptySaveIndex(current.saveId);
      onDeath(index, rec, lineages, run.nhanVat, content);
      await store.put(saveKey(current.saveId), index);
      await persistNow();
    } else {
      persistSoon();
    }
  }

  return {
    /** Feed a state; returns a promise when work was queued, null when nothing changed. */
    onState(state) {
      let key;
      try { key = cheapKey(state); } catch (e) { return null; }
      if (key === lastKey) return null;
      lastKey = key;
      return enqueue(() => handle(state));
    },
    getCurrent: () => current,
    store,
    /** Change the life being recorded (in queue order) and write it. edit(rec) mutates it. */
    editCurrent: (edit) => enqueue(async () => { if (current) { edit(current.rec); await persistNow(); } }),
    /** Write now (death, page hide); resolves when every queued step is done. */
    flush: () => enqueue(persistNow),
    idle: () => queue,
  };
}

// ---- in the game -----------------------------------------------------------------------
let active = null;
let markReady;
const readyPromise = new Promise((res) => { markReady = res; });

/** Resolves with the recorder once ready() has made it (or a test set one). */
export function whenRecorder() {
  return active ? Promise.resolve(active) : readyPromise;
}

/** The life being recorded: { saveId, rec, snap } or null. */
export function getCurrent() {
  return active ? active.getCurrent() : null;
}

/** The running recorder (store access for other features), or null before ready. */
export function getRecorder() {
  return active;
}

/** Tests only: use this recorder instead of the one ready() makes. */
export function setRecorder(r) {
  active = r;
  markReady(r);
}

/** The SaveIndex of the save being recorded, or null. */
export async function loadSaveIndex() {
  const cur = getCurrent();
  if (!cur) return null;
  return (await active.store.get(saveKey(cur.saveId))) || emptySaveIndex(cur.saveId);
}

/** Change the SaveIndex of the save being recorded: edit(index) mutates it; returns the saved index. */
export async function updateSaveIndex(edit) {
  const cur = getCurrent();
  if (!cur) return null;
  const index = (await active.store.get(saveKey(cur.saveId))) || emptySaveIndex(cur.saveId);
  edit(index);
  await active.store.put(saveKey(cur.saveId), index);
  return index;
}

function gameNames(tt) {
  return {
    realmName: (realm, stage) => {
      const m = gameModule('core/kernel/realms');
      return m && m.tenCanhGioi ? m.tenCanhGioi(realm, stage) : 'cảnh giới ' + realm;
    },
    sectName: (slot) => {
      try {
        const run = tt.state().run;
        const o = run && run.factionOverlay && Object.values(run.factionOverlay).find((f) => f && f.slot === slot);
        return (o && o.name) || 'tông môn';
      } catch (e) { return 'tông môn'; }
    },
  };
}

function gameAddress(tt) {
  return (npc) => {
    const m = gameModule('core/character/address');
    if (!m || !m.addressVars || !m.npcSpeaker) return '';
    const ctx = { run: tt.state().run, content: tt.content };
    return m.addressVars(ctx, m.npcSpeaker(ctx, npc)).goi || '';
  };
}

export const recorderFeature = {
  id: 'recorder',
  title: 'Ghi chép',
  async ready(tt) {
    let warned = false;
    const store = await createStore('idb', {
      onFallback: (err) => {
        logRecord('storage unavailable: ' + err);
        if (!warned) { warned = true; toast('Gia Phả: không lưu được, dữ liệu chỉ giữ tới khi tải lại trang.'); }
      },
    });
    active = createRecorder({ store, content: tt.content, names: gameNames(tt), addressOf: gameAddress(tt) });
    markReady(active);
    tt.subscribe((s) => { try { active.onState(s); } catch (e) { logRecord('recorder watch failed: ' + e); } });
    try { active.onState(tt.state()); } catch (e) { logRecord('recorder start failed: ' + e); }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pagehide', () => { if (active) active.flush(); });
    }
  },
};
