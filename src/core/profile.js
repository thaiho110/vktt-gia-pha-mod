// =========================================================================
//  GIA PHẢ - SAVE IDENTITY. The game has one save; a reset starts meta.kiep again from 0.
//  The mod keeps one record set per game save it has seen: a save counts as new when
//  meta.kiep went down compared with the current save's last sighting.
// =========================================================================

/**
 * @param {{ current: string, seen: { saveId: string, maxKiep: number, metaKiep: number }[] }|null} profile
 * @param {number} metaKiep  meta.kiep (lives ended in this save)
 * @param {number} runKiep   the current run's kiếp number
 * @returns {{ profile: object, saveId: string, isNewSave: boolean }}
 */
export function resolveSaveId(profile, metaKiep, runKiep) {
  const seen = profile && Array.isArray(profile.seen) ? profile.seen.map((s) => ({ ...s })) : [];
  const meta = Number(metaKiep) || 0;
  const kiep = Number(runKiep) || 0;
  const cur = profile ? seen.find((s) => s.saveId === profile.current) : null;
  if (cur && meta >= cur.metaKiep) {
    cur.metaKiep = meta;
    cur.maxKiep = Math.max(cur.maxKiep, kiep);
    return { profile: { current: cur.saveId, seen }, saveId: cur.saveId, isNewSave: false };
  }
  const saveId = 's' + (seen.length + 1);
  seen.push({ saveId, maxKiep: kiep, metaKiep: meta });
  return { profile: { current: saveId, seen }, saveId, isNewSave: true };
}
