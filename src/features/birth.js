// =========================================================================
//  GIA PHẢ - BIRTH PANEL (👶 Sinh vào gia tộc). At the first moment of a new life, offer the
//  families a past life left in this world. Accepting runs gpBirth; declining changes nothing
//  in the game. Opens by itself once per life when there is something to offer.
// =========================================================================
import { env, getRun, toast, logRecord, gameModule } from '../core/env.js';
import { callAction } from '../core/actions.js';
import { panelMount } from '../ui/kit.js';
import { applyBirth, atBirth, shouldOffer, MSG_TOO_LATE } from '../core/birth.js';
import { candidateFamilies, adoptCandidate } from '../core/family.js';
import { claimable } from '../core/heirloom.js';
import { getCurrent, getRecorder, whenRecorder, loadSaveIndex, updateSaveIndex } from './recorder.js';

const PANEL_ID = 'sinh_vao';
let lastBirth = null; // { error, line } of the latest gpBirth run
// gpBirth runs only when acceptBirth asked for it, once per life: { kiep, heirloomId } set just before the
// call and used up by it (with the in-flight guard and births[kiep], once per life). A direct modAction (console, another mod) changes nothing, and never grants an item.
let authorized = null;
let inFlight = false;
export const MSG_NOT_ASKED = 'Gia Phả: không có lệnh sinh vào gia tộc.';

function placeName(slot) {
  try { return env.TT.game.env.world.info(slot).ten || slot; } catch (e) { return slot || ''; }
}

function realmName(realm) {
  try {
    const m = env.TT.src['core/kernel/realms'];
    return m.canhGioi(realm).ten;
  } catch (e) { return 'cảnh giới ' + realm; }
}

/** The families this life can be born into (empty outside the birth moment's save). */
export async function currentCandidates() {
  const index = await loadSaveIndex();
  return index ? candidateFamilies(getRun(), index) : [];
}

/** Be born into cand. Returns '' or the reason it did not happen (also toasted). */
export async function acceptBirth(cand) {
  // A second click while the first is still working is ignored (checked before any await).
  if (inFlight) return 'Đang xử lý.';
  inFlight = true;
  try { return await acceptOnce(cand); } finally { inFlight = false; }
}

async function acceptOnce(cand) {
  const run = getRun();
  const index = await loadSaveIndex();
  if (!run || !index) { toast('Gia Phả chưa sẵn sàng.'); return 'Gia Phả chưa sẵn sàng.'; }
  const kiep = run.kiep;
  if (index.births[kiep]) { toast('Kiếp này đã chọn rồi.'); return 'Kiếp này đã chọn rồi.'; }
  if (!atBirth(run)) { toast(MSG_TOO_LATE); return MSG_TOO_LATE; }
  const familyId = adoptCandidate(index, cand);
  const pending = index.pendingHeirloom;
  const heirloomId = claimable(pending, kiep, familyId) ? pending.itemId : null;
  const recorder = getRecorder();
  // The birth line is rewritten: the recorder re-reads this short log from the start.
  await recorder.editCurrent((rec) => { rec.entries = []; rec.cursor = { n: 0, lastNam: 0, lastText: '', tail: [] }; });
  lastBirth = null;
  authorized = { kiep, heirloomId };
  const r = callAction('gpBirth', {
    familyId, surname: cand.surname, name: cand.name, home: cand.home, homeName: placeName(cand.home),
    heirloomId, founderName: cand.founderName,
  });
  const err = !r.ok ? r.loi : (lastBirth ? lastBirth.error : 'Gia Phả: không đổi được.');
  if (err) { toast(err); return err; }
  const after = getRun();
  await updateSaveIndex((saved) => {
    saved.families = index.families;
    saved.births = { ...saved.births, [kiep]: familyId };
    const fam = saved.families[familyId];
    if (fam && !fam.lives.includes(kiep)) fam.lives = [...fam.lives, kiep].sort((a, b) => a - b);
    saved.pendingHeirloom = null;
  });
  await recorder.editCurrent((rec) => {
    rec.identity.bornInto = familyId;
    rec.familyId = familyId;
    rec.identity.name = after.nhanVat.ten;
    rec.identity.hometown = after.xuatPhat;
    rec.received = heirloomId ? { itemId: heirloomId, name: pending.name } : null;
  });
  toast('Đã sinh vào ' + cand.name + '.');
  return '';
}

/** Decline: nothing changes in the game; a waiting heirloom is lost. */
export async function declineBirth() {
  const run = getRun();
  if (!run) return;
  await updateSaveIndex((index) => {
    index.births = { ...index.births, [run.kiep]: 'none' };
    index.pendingHeirloom = null;
  });
  toast('Kiếp này sinh ngẫu nhiên.');
}

function candidateBlock(u, cand, onPick) {
  return u.div('margin:6px 0;',
    u.row({ label: cand.name, value: 'Tổ: ' + (cand.founderName || '?') }),
    u.note(`Quê: ${placeName(cand.home)} · ${cand.size} người · cao nhất ${realmName(cand.bestRealm)}`),
    cand.heirloom ? u.note('Gia bảo đang chờ: ' + cand.heirloom.name) : null,
    u.button({ text: 'Sinh vào ' + cand.name, onClick: onPick }),
  );
}

function build(box, ui) {
  let index = null;
  const body = ui.region((inner, u) => {
    const run = getRun();
    if (!index) { inner.append(u.note('Đang đọc gia phả…')); return; }
    const chosen = index.births && index.births[run.kiep];
    if (chosen) {
      const fam = index.families[chosen];
      inner.append(u.note(chosen === 'none' ? 'Kiếp này sinh ngẫu nhiên.' : 'Kiếp này sinh vào ' + ((fam && fam.name) || 'gia tộc') + '.'));
      return;
    }
    if (!atBirth(run)) { inner.append(u.empty({ text: 'Đã quá lúc chào đời.' })); return; }
    const list = candidateFamilies(run, index);
    if (!list.length) { inner.append(u.empty({ text: 'Không có dòng họ nào của kiếp trước trong thế giới này.' })); return; }
    inner.append(u.note('Kiếp trước để lại dòng họ. Sinh vào họ nào?'));
    for (const cand of list) inner.append(candidateBlock(u, cand, () => { acceptBirth(cand).then(reload); }));
    const waiting = list.find((c) => c.heirloom);
    if (waiting) inner.append(u.note('Từ chối thì gia bảo ' + waiting.heirloom.name + ' mất luôn.'));
    inner.append(u.button({ text: 'Không, sinh ngẫu nhiên', kind: 'nho', onClick: () => { declineBirth().then(reload); } }));
  });
  function reload() {
    whenRecorder()
      .then((r) => r.idle())
      .then(loadSaveIndex)
      .then((i) => { index = i; body.refresh(); })
      .catch((e) => logRecord('birth panel load failed: ' + e));
  }
  box.append(body.el);
  ui.watch(() => { const r = getRun(); return r ? r.kiep + '|' + atBirth(r) : ''; }, reload);
  reload();
}

// Open the panel by itself once per life, when the first moment of a life has families to offer.
function autoOpen(tt, mod) {
  const opened = new Set();
  const check = () => {
    const run = getRun();
    if (!run || !atBirth(run) || opened.has(run.kiep)) return;
    opened.add(run.kiep);
    whenRecorder()
      .then((r) => r.idle())
      .then(async () => {
        const cur = getCurrent();
        if (!cur || cur.rec.kiep !== run.kiep) return;
        if (shouldOffer(getRun(), await loadSaveIndex())) mod.ui.openPanel(PANEL_ID);
      })
      .catch((e) => logRecord('birth prompt failed: ' + e));
  };
  tt.subscribe(check);
  check();
}

export const birthFeature = {
  id: PANEL_ID,
  title: '👶 Sinh vào gia tộc',
  actions: {
    gpBirth(actEnv, arg) {
      const auth = authorized;
      authorized = null;
      const kiep = actEnv.run && actEnv.run.kiep;
      if (!auth || auth.kiep !== kiep) {
        lastBirth = { error: MSG_NOT_ASKED, line: '' };
        logRecord(MSG_NOT_ASKED);
        return '';
      }
      lastBirth = applyBirth(actEnv.run, { ...arg, heirloomId: auth.heirloomId }, actEnv.content);
      if (lastBirth.error) { logRecord(lastBirth.error); return ''; }
      // The handler gets the game's own context: open the fog around the new home as a new life does.
      try {
        const fog = gameModule('core/world/suong');
        if (arg.home && fog && fog.moSuongQuanh) fog.moSuongQuanh(actEnv);
      } catch (e) { logRecord('fog reveal failed: ' + e); }
      return lastBirth.line;
    },
  },
  ready: autoOpen,
  mount: panelMount(build, { needsRun: true }),
};
