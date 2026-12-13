// =========================================================================
//  GIA PHẢ - HEIRLOOM RULES (pure). One game-own item, one unit, for the very next life
//  only, and only if that life is born into the heirloom's family. No grade cap.
// =========================================================================

const isObj = (v) => v !== null && typeof v === 'object';
const itemDef = (content, id) => {
  try { return (content && content.items && content.items.get(id)) || null; } catch (e) { return null; }
};
const countIn = (nhanVat, id) => {
  const bag = isObj(nhanVat) && isObj(nhanVat.tuiDo) ? nhanVat.tuiDo : {};
  const n = bag[id];
  return typeof n === 'number' && n > 0 ? n : 0;
};

export const MSG_MOD_ITEM = 'Vật phẩm của mod khác không làm gia bảo được.';
export const MSG_NOT_IN_BAG = 'Vật phẩm không còn trong túi.';

/** 'item.<modId>_' for each mod listed in run.mods / meta.mods ([{ id, version, hash }]). */
export function modItemPrefixes(run, meta) {
  const ids = new Set();
  for (const src of [run, meta]) {
    const mods = isObj(src) && Array.isArray(src.mods) ? src.mods : [];
    for (const m of mods) if (isObj(m) && typeof m.id === 'string' && m.id) ids.add(m.id);
  }
  return [...ids].map((id) => 'item.' + id + '_');
}

const isModItem = (id, prefixes, content) => !itemDef(content, id) || prefixes.some((p) => id.startsWith(p));

/** An error text, or '' when the item can be the heirloom. */
export function canMark(nhanVat, itemId, prefixes, content) {
  if (typeof itemId !== 'string' || isModItem(itemId, prefixes || [], content)) return MSG_MOD_ITEM;
  if (!countIn(nhanVat, itemId)) return MSG_NOT_IN_BAG;
  return '';
}

/** Game items in the bag that can be marked: [{ id, name, grade }], best grade first. */
export function eligibleItems(nhanVat, prefixes, content) {
  const bag = isObj(nhanVat) && isObj(nhanVat.tuiDo) ? nhanVat.tuiDo : {};
  return Object.keys(bag)
    .filter((id) => canMark(nhanVat, id, prefixes, content) === '')
    .map((id) => {
      const d = itemDef(content, id);
      return { id, name: (d && d.ten) || id, grade: Number(d && d.pham_cap) || 0 };
    })
    .sort((a, b) => b.grade - a.grade || a.name.localeCompare(b.name));
}

/** The heirloom a dying life leaves, or null (no mark, item gone, no family). */
export function heirloomAtDeath(nhanVat, mark, content, familyId, kiep) {
  if (!mark || !familyId || !countIn(nhanVat, mark)) return null;
  const d = itemDef(content, mark);
  return { itemId: mark, name: (d && d.ten) || mark, grade: Number(d && d.pham_cap) || 0, familyId, fromKiep: kiep };
}

/** Only the very next life, born into the same family, may claim it. */
export function claimable(pending, kiep, familyId) {
  return !!pending && !!familyId && pending.familyId === familyId && pending.fromKiep + 1 === kiep;
}
