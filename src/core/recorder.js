// =========================================================================
//  GIA PHẢ - LIFE RECORDER (pure). Builds a LifeRecord from plain run objects.
//  Every function tolerates missing or renamed fields: it records what it can read.
// =========================================================================

const TAIL = 3; // log entries remembered to find our place again after the game trims its log

const isObj = (v) => v !== null && typeof v === 'object';
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const str = (v) => (typeof v === 'string' ? v : '');
const nameOf = (map, id) => {
  try { const d = map && map.get && map.get(id); return (d && d.ten) || id || ''; } catch (e) { return id || ''; }
};
const npcsOf = (run) => (isObj(run && run.npc) ? run.npc : {});
const alive = (npc) => isObj(npc) && npc.song !== false;

/** A fresh LifeRecord for this run (see the data model in the plan). */
export function newLifeRecord(run, content, bornInto) {
  const r = isObj(run) ? run : {};
  const nv = isObj(r.nhanVat) ? r.nhanVat : {};
  const c = isObj(content) ? content : {};
  const lc = isObj(nv.linhCan) ? nv.linhCan : {};
  return {
    kiep: num(r.kiep),
    status: 'living',
    identity: {
      name: str(nv.ten),
      gender: str(nv.gioiTinh) || 'nam',
      origin: str(nv.xuatThan) ? nameOf(c.origins, 'origin.' + nv.xuatThan).replace(/^origin\./, '') : '',
      hometown: str(r.xuatPhat),
      birthYear: num(r.nam) - num(nv.tuoi),
      root: [str(lc.pham), ...(Array.isArray(lc.he) ? lc.he : [])].filter(Boolean).join(' '),
      talent: nameOf(c.theChat, str(nv.theChat)),
      bornInto: bornInto || null,
    },
    entries: [],
    cursor: { n: 0, lastNam: 0, lastText: '', tail: [] },
    milestones: [],
    people: {},
    end: null,
    familyId: bornInto || null,
    heirloom: null,
    received: null,
  };
}

const keyOf = (e) => e.nam + '\u0001' + e.text;

const LOG_CAP = 200; // the game keeps the newest 200 log entries

const matchesAt = (valid, i, tail) => {
  if (i < 0) return false;
  for (let j = 0; j < tail.length && i - j >= 0; j++) {
    if (keyOf(valid[i - j]) !== tail[tail.length - 1 - j]) return false;
  }
  return true;
};

/**
 * Append the log entries not seen yet. Returns how many were added.
 * The game only appends to its log (and drops the oldest past 200), so while the log is not full the
 * previous length says exactly where the new entries start. Past 200, the remembered tail finds the place.
 * If the place is lost: a log whose newest year is older than ours is a game save older than the record
 * (a rollback): the record drops what the game no longer has and re-reads the visible log. Otherwise only
 * years after our last entry are added.
 */
export function appendLog(rec, log) {
  if (!Array.isArray(log)) return 0;
  const valid = log.filter((e) => isObj(e) && typeof e.text === 'string');
  if (!valid.length) return 0;
  const cur = rec.cursor || {};
  const tail = cur.tail || [];
  let start = 0;
  if (tail.length) {
    start = -1;
    const prevLen = Number(cur.len) || 0;
    if (prevLen && valid.length < LOG_CAP && valid.length >= prevLen && matchesAt(valid, prevLen - 1, tail)) start = prevLen;
    for (let i = valid.length - 1; i >= 0 && start < 0; i--) if (matchesAt(valid, i, tail)) start = i + 1;
    if (start < 0) {
      const newest = Math.max(...valid.map((e) => num(e.nam)));
      if (newest < num(cur.lastNam)) {
        const from = num(valid[0].nam);
        rec.entries = rec.entries.filter((e) => e.nam < from);
        rec.milestones = (rec.milestones || []).filter((m) => m.nam <= newest);
        start = 0;
      } else {
        start = valid.findIndex((e) => num(e.nam) > num(cur.lastNam));
        if (start < 0) start = valid.length;
      }
    }
  }
  const added = valid.slice(start);
  for (const e of added) {
    const entry = { nam: num(e.nam), text: e.text };
    if (isObj(e.msg) && typeof e.msg.k === 'string') {
      entry.k = e.msg.k;
      if (e.msg.p !== undefined) {
        try { entry.p = structuredClone(e.msg.p); } catch (err) { /* not cloneable: keep the text only */ }
      }
    }
    rec.entries.push(entry);
  }
  const last = rec.entries[rec.entries.length - 1];
  rec.cursor = {
    n: rec.entries.length,
    lastNam: last ? last.nam : 0,
    lastText: last ? last.text : '',
    tail: valid.slice(-TAIL).map((e) => keyOf({ nam: num(e.nam), text: e.text })),
    len: valid.length,
  };
  return added.length;
}

const FAMILY = ['con', 'chau', 'chat'];
const KEEP_RELATIONS = new Set([
  ...FAMILY, 'dao_lu', 'su_phu', 'de_tu', 'tri_ky', 'ket_nghia', 'bang_huu',
  'doi_thu', 'ke_thu', 'tu_thu', 'hiem_khich', 'phan_boi',
]);
const HIGH = 90;
const LOW = -50;

/** Plain values for milestone detection. */
export function snapshotOf(run) {
  const r = isObj(run) ? run : {};
  const nv = isObj(r.nhanVat) ? r.nhanVat : {};
  const npcs = npcsOf(r);
  const members = Array.isArray(r.family && r.family.members) ? r.family.members.filter((id) => typeof id === 'string') : [];
  const byRelation = (rel) => Object.keys(npcs).filter((id) => isObj(npcs[id]) && npcs[id].danhPhan === rel && alive(npcs[id]));
  const crafts = {};
  if (isObj(nv.nghe)) for (const [k, v] of Object.entries(nv.nghe)) crafts[k] = num(isObj(v) ? v.bac : 0);
  const overlay = isObj(r.factionOverlay) ? Object.values(r.factionOverlay).filter(isObj) : [];
  const partnerIds = byRelation('dao_lu');
  const sect = typeof (r.flags && r.flags.mon_phai) === 'string' ? r.flags.mon_phai : null;
  return {
    realm: num(nv.canhGioi),
    stage: num(nv.tieuCanhGioi),
    sect,
    sectRank: sect && isObj(r.tongMon) ? num(r.tongMon.capBac) : null,
    masterId: byRelation('su_phu')[0] || null,
    partnerIds,
    childIds: members.filter((id) => isObj(npcs[id]) && (npcs[id].danhPhan === 'con' || npcs[id].danhPhan === 'chau')),
    crafts,
    aliveKin: [...members, ...partnerIds].filter((id, i, a) => a.indexOf(id) === i && alive(npcs[id])),
    foundedClan: overlay.some((f) => f.kind === 'clan' && (f.origin === 'player' || f.origin === 'family')),
    foundedSect: overlay.some((f) => f.kind === 'sect' && f.origin === 'player'),
    feuds: Array.isArray(r.grudges) ? r.grudges.length : 0,
  };
}

const CRAFTS = { luyen_dan: 'Luyện đan', luyen_khi: 'Luyện khí', che_phu: 'Chế phù', tran_phap: 'Trận pháp', luyen_bao: 'Luyện bảo', linh_thuc: 'Linh thực', ngu_thu: 'Ngự thú' };

/**
 * Milestones between two snapshots. names: { realmName?(realm, stage), sectName?(slot) }.
 * @returns {{ nam: number, age: number, kind: string, text: string }[]}
 */
export function diffMilestones(prev, next, run, names = {}) {
  if (!prev || !next) return [];
  const r = isObj(run) ? run : {};
  const nv = isObj(r.nhanVat) ? r.nhanVat : {};
  const npcs = npcsOf(r);
  const out = [];
  const add = (kind, text) => out.push({ nam: num(r.nam), age: num(nv.tuoi), kind, text });
  const realmName = (rl, st) => {
    try { if (names.realmName) return String(names.realmName(rl, st)); } catch (e) { /* fall back */ }
    return 'cảnh giới ' + rl + (st ? ' tầng ' + st : '');
  };
  const sectName = (slot) => {
    try { if (names.sectName) return String(names.sectName(slot) || 'tông môn'); } catch (e) { /* fall back */ }
    return 'tông môn';
  };
  const who = (id) => (isObj(npcs[id]) && str(npcs[id].ten)) || 'người thân';
  const fresh = (a, b) => b.filter((id) => !a.includes(id));

  if (next.realm > prev.realm) add('realm', 'Đột phá ' + realmName(next.realm, next.stage));
  else if (next.realm === prev.realm && next.stage > prev.stage) add('stage', 'Tiến lên ' + realmName(next.realm, next.stage));
  if (next.sect && next.sect !== prev.sect) add('sect_join', 'Gia nhập ' + sectName(next.sect));
  else if (!next.sect && prev.sect) add('sect_leave', 'Rời ' + sectName(prev.sect));
  else if (next.sect && next.sectRank !== null && prev.sectRank !== null && next.sectRank > prev.sectRank) add('sect_rank', 'Thăng chức trong ' + sectName(next.sect));
  if (next.masterId && next.masterId !== prev.masterId) add('master', 'Bái ' + who(next.masterId) + ' làm sư phụ');
  for (const id of fresh(prev.partnerIds, next.partnerIds)) add('partner', 'Kết đạo lữ với ' + who(id));
  for (const id of fresh(prev.childIds, next.childIds)) {
    add(npcs[id] && npcs[id].danhPhan === 'chau' ? 'grandchild' : 'child', (npcs[id] && npcs[id].danhPhan === 'chau' ? 'Cháu ' : 'Con ') + who(id) + ' chào đời');
  }
  for (const id of prev.aliveKin) {
    if (!next.aliveKin.includes(id) && isObj(npcs[id]) && npcs[id].song === false) add('kin_death', who(id) + ' qua đời');
  }
  if (next.foundedClan && !prev.foundedClan) add('clan_founded', 'Lập gia tộc');
  if (next.foundedSect && !prev.foundedSect) add('sect_founded', 'Khai sơn lập phái');
  for (const [k, bac] of Object.entries(next.crafts)) {
    if (bac > num(prev.crafts[k], 0)) add('craft', (CRAFTS[k] || k) + ' đạt bậc ' + bac);
  }
  if (next.feuds > prev.feuds) add('feud', 'Kết thù');
  return out;
}

/** Keep a short card for every NPC who mattered. addressOf(npc) → how they address the player. */
export function updatePeople(rec, run, addressOf) {
  const r = isObj(run) ? run : {};
  const npcs = npcsOf(r);
  const nam = num(r.nam);
  for (const [id, npc] of Object.entries(npcs)) {
    if (!isObj(npc) || npc.chuaGap) continue;
    const rel = str(npc.danhPhan);
    const aff = num(npc.haoCam, NaN);
    const known = rec.people[id];
    const matters = known || KEEP_RELATIONS.has(rel) || aff >= HIGH || aff <= LOW;
    if (!matters) continue;
    if (!known || known.relation !== rel) {
      let address = '';
      try { address = str(addressOf ? addressOf(npc, id) : ''); } catch (e) { address = ''; }
      rec.people[id] = {
        id,
        name: str(npc.ten),
        relation: rel,
        address: address || (known && known.address) || '',
        kinOfPast: !!npc.kinOfPast,
        affinity: known ? known.affinity : [],
        firstNam: known ? known.firstNam : nam,
        lastNam: nam,
        alive: alive(npc),
      };
    }
    const p = rec.people[id];
    p.name = str(npc.ten) || p.name;
    p.kinOfPast = p.kinOfPast || !!npc.kinOfPast;
    p.alive = alive(npc);
    p.lastNam = nam;
    const last = p.affinity[p.affinity.length - 1];
    if (Number.isFinite(aff) && (!last || last[1] !== aff)) p.affinity.push([nam, aff]);
  }
}

/** Seal the life: status 'ended' and the end card. metaLineages: meta.lineages (read only). */
export function finishLife(rec, run, metaLineages) {
  const r = isObj(run) ? run : {};
  const nv = isObj(r.nhanVat) ? r.nhanVat : {};
  const kt = isObj(r.ketThuc) ? r.ketThuc : {};
  const mine = Array.isArray(metaLineages) ? metaLineages.filter((l) => isObj(l) && l.kiep === rec.kiep) : [];
  const lineage = mine.find((l) => l.kind !== 'school') || mine[0] || null;
  rec.status = 'ended';
  rec.end = {
    cause: str(kt.lyDo),
    age: num(nv.tuoi),
    realm: num(nv.canhGioi),
    stage: num(nv.tieuCanhGioi),
    nam: num(kt.nam, num(r.nam)),
    lineage: lineage ? structuredClone(lineage) : null,
  };
}

/** What a state means for the recorder. prev: the life being recorded ({ kiep, ended }) or null. */
export function classify(prev, run) {
  if (!isObj(run) || !Number.isFinite(run.kiep)) return 'none';
  const same = prev && prev.kiep === run.kiep;
  if (run.ketThuc) return same && prev.ended ? 'none' : 'died';
  if (!same) return 'newLife';
  return 'continue'; // also when the record ended but the game no longer has the death (a rollback)
}
