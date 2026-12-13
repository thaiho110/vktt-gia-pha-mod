// =========================================================================
//  GIA PHẢ - HEIRLOOM PANEL (🏺 Gia bảo). Marks one bag item as the family heirloom.
//  The mark lives in the mod's SaveIndex only; no game state changes here.
// =========================================================================
import { env, getRun, getMeta, toast, logRecord } from '../core/env.js';
import { panelMount } from '../ui/kit.js';
import { canMark, eligibleItems, modItemPrefixes } from '../core/heirloom.js';
import { loadSaveIndex, updateSaveIndex } from './recorder.js';

const content = () => (env.TT && env.TT.content) || {};
const prefixes = () => modItemPrefixes(getRun(), getMeta());
const itemName = (id) => {
  try { const d = content().items.get(id); return (d && d.ten) || id; } catch (e) { return id; }
};

/** Mark itemId as the heirloom. Returns '' or the reason it was refused (also toasted). */
export async function markItem(itemId) {
  const run = getRun();
  const err = run ? canMark(run.nhanVat, itemId, prefixes(), content()) : 'Chưa vào kiếp chơi.';
  if (err) { toast(err); return err; }
  const saved = await updateSaveIndex((index) => { index.mark = itemId; });
  if (!saved) { toast('Gia Phả chưa sẵn sàng.'); return 'Gia Phả chưa sẵn sàng.'; }
  toast('Gia bảo: ' + itemName(itemId) + '.');
  return '';
}

export async function clearMark() {
  await updateSaveIndex((index) => { index.mark = null; });
  toast('Đã bỏ gia bảo.');
}

function build(box, ui) {
  let mark = null;
  let pick = null;
  const body = ui.region((inner, u) => {
    const run = getRun();
    const nv = run && run.nhanVat;
    const list = eligibleItems(nv, prefixes(), content());
    if (mark) {
      const gone = canMark(nv, mark, prefixes(), content());
      inner.append(u.row({ label: 'Gia bảo', value: itemName(mark) + (gone ? ' (không còn trong túi)' : '') }));
    } else {
      inner.append(u.note('Chưa chọn gia bảo.'));
    }
    if (!list.length) {
      inner.append(u.empty({ text: 'Túi không có vật phẩm nào của game để làm gia bảo.' }));
    } else {
      if (!list.some((x) => x.id === pick)) pick = list[0].id;
      inner.append(u.select({
        options: list.map((x) => ({ value: x.id, label: x.name + (x.grade ? ' · phẩm ' + x.grade : '') })),
        value: pick,
        onChange: (v) => { pick = v; },
      }));
    }
    inner.append(u.line(
      u.button({ text: 'Đặt làm gia bảo', onClick: () => { if (pick) markItem(pick).then(reload); } }),
      mark ? u.button({ text: 'Bỏ gia bảo', kind: 'nho', onClick: () => { clearMark().then(reload); } }) : null,
    ));
    inner.append(u.note('Một món đồ của game (một cái). Chỉ kiếp ngay sau, sinh vào cùng dòng họ, mới nhận được; '
      + 'nếu lúc mất món đồ không còn trong túi hoặc kiếp sau không sinh vào họ này, gia bảo mất.'));
  });
  function reload() {
    loadSaveIndex()
      .then((index) => { mark = (index && index.mark) || null; body.refresh(); })
      .catch((e) => logRecord('heirloom load failed: ' + e));
  }
  box.append(body.el);
  // Bag changes (bought, sold, used) refresh the list.
  ui.watch(() => { const r = getRun(); return r && r.nhanVat && r.nhanVat.tuiDo; }, () => body.refresh());
  reload();
}

export const heirloomFeature = {
  id: 'gia_bao',
  title: '🏺 Gia bảo',
  mount: panelMount(build, { needsRun: true }),
};
