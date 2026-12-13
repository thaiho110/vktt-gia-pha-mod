// =========================================================================
//  GIA PHẢ - BIRTH INTO A FAMILY (pure). Only at the very start of a life:
//  rename to the family surname, start at the family home, add at most one heirloom.
// =========================================================================
import { candidateFamilies } from './family.js';
import { modItemPrefixes } from './heirloom.js';

export const MSG_TOO_LATE = 'Gia Phả: đã qua lúc chào đời, không đổi được.';
const MSG_BAD_ARG = 'Gia Phả: thiếu thông tin dòng họ.';

const isObj = (v) => v !== null && typeof v === 'object';

/** The run is still at its first moment: no time has passed. */
export const atBirth = (run) => isObj(run) && typeof run.nam === 'number' && run.nam === run.namBatDau;

/** "Họ Tên" with the surname replaced; the longest known surname wins, else the first word. */
export function renameWithSurname(name, newSurname, surnames) {
  const full = String(name || '').trim();
  const known = (Array.isArray(surnames) ? surnames : [])
    .filter((s) => typeof s === 'string' && s && full.startsWith(s + ' '))
    .sort((a, b) => b.length - a.length)[0];
  let given;
  if (known) given = full.slice(known.length + 1);
  else {
    const parts = full.split(/\s+/);
    given = parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
  }
  return (newSurname + ' ' + given).trim();
}

export function surnamesOf(content) {
  try {
    const t = content && content.bangTen && content.bangTen.get('bang_ten.nhan');
    return t && Array.isArray(t.ho) ? t.ho : [];
  } catch (e) { return []; }
}

/** Show the prompt: a recorded-as-unseen birth moment with at least one family to be born into. */
export function shouldOffer(run, index) {
  if (!atBirth(run) || !Number.isFinite(run.kiep)) return false;
  const births = isObj(index) && isObj(index.births) ? index.births : {};
  if (births[run.kiep]) return false;
  return candidateFamilies(run, index).length > 0;
}

function render(template, p) {
  return template.replace(/\{(\w+)\}/g, (m, k) => {
    const v = p[k];
    if (isObj(v)) return v.npc || v.noi || m;
    return v === undefined ? m : String(v);
  });
}

// The game's birth line ("Kiếp thứ …: {ten}, …, quê ở {que}.") follows the new name and home.
function fixBirthLine(run, oldName, newName, home, homeName) {
  const first = Array.isArray(run.log) ? run.log[0] : null;
  if (!isObj(first) || !isObj(first.msg) || !isObj(first.msg.p) || !String(first.msg.k || '').includes('{que}')) return;
  const p = first.msg.p;
  if (isObj(p.ten)) p.ten = { ...p.ten, npc: newName };
  if (home) p.que = { noi: home };
  if (homeName) first.text = render(first.msg.k, { ...p, que: homeName });
  else if (typeof first.text === 'string') first.text = first.text.split(oldName).join(newName);
}

/**
 * Apply a family birth to the run (inside the gpBirth action).
 * arg: { familyId, surname, name, home, homeName?, heirloomId, founderName }.
 * @returns {{ error: string, line: string }} error '' on success; line is the life-log line to write.
 */
export function applyBirth(run, arg, content) {
  if (!isObj(run) || !isObj(run.nhanVat)) return { error: MSG_BAD_ARG, line: '' };
  if (!isObj(arg) || typeof arg.surname !== 'string' || !arg.surname.trim()) return { error: MSG_BAD_ARG, line: '' };
  if (!atBirth(run)) return { error: MSG_TOO_LATE, line: '' };
  const nv = run.nhanVat;
  const oldName = String(nv.ten || '');
  nv.ten = renameWithSurname(oldName, arg.surname.trim(), surnamesOf(content));
  if (typeof arg.home === 'string' && arg.home) {
    run.viTri = arg.home;
    run.xuatPhat = arg.home;
    if (Array.isArray(run.daKhamPha) && !run.daKhamPha.includes(arg.home)) run.daKhamPha.push(arg.home);
  }
  fixBirthLine(run, oldName, nv.ten, arg.home, arg.homeName);
  let line = `Sinh ra trong ${arg.name || arg.surname + ' gia'}, hậu duệ của ${arg.founderName || 'tổ tiên'}.`;
  const id = arg.heirloomId;
  let def = null;
  try { def = typeof id === 'string' && content && content.items ? content.items.get(id) : null; } catch (e) { def = null; }
  const modItem = typeof id === 'string' && modItemPrefixes(run, null).some((p) => id.startsWith(p));
  if (def && !modItem) {
    if (!isObj(nv.tuiDo)) nv.tuiDo = {};
    nv.tuiDo[id] = (Number(nv.tuiDo[id]) || 0) + 1;
    line += ` Mang theo gia bảo ${def.ten || id}.`;
  }
  return { error: '', line };
}
