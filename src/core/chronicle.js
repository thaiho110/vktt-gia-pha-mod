// =========================================================================
//  GIA PHẢ - CHRONICLE (pure). Turns sealed life records into what the panel and the
//  exports show. A living life is never shown here.
// =========================================================================

const isObj = (v) => v !== null && typeof v === 'object';

// The game's own words for how a life ends (cause ids from run.ketThuc.lyDo).
const CAUSES = {
  het_tho: 'hết thọ mà mất',
  tu_nan: 'tử nạn ngoài đường',
  dot_pha: 'xung kích đại cảnh giới thất bại, thân tử đạo tiêu',
  tu_tran: 'tử trận',
  di_hoa: 'dị hóa mà mất',
};
export const causeText = (cause) => CAUSES[cause] || cause || 'không rõ vì sao';

const FAMILY = ['con', 'chau', 'chat'];
const RELATIONS = {
  con: 'con', chau: 'cháu', chat: 'chắt', dao_lu: 'đạo lữ', su_phu: 'sư phụ', de_tu: 'đệ tử', tri_ky: 'tri kỷ',
  ket_nghia: 'kết nghĩa', bang_huu: 'bằng hữu', quen_biet: 'quen biết', doi_thu: 'đối thủ', ke_thu: 'kẻ thù',
  tu_thu: 'tử thù', hiem_khich: 'hiềm khích', phan_boi: 'phản bội',
};
export const relationText = (rel) => RELATIONS[rel] || '';

const realmText = (rec, names) => {
  const e = rec.end;
  try { if (names && names.realmName) return String(names.realmName(e.realm, e.stage)); } catch (err) { /* fall back */ }
  return 'cảnh giới ' + e.realm;
};

/** Ended and unfinished lives, newest first. */
export function visibleLives(lives) {
  return (Array.isArray(lives) ? lives : [])
    .filter((r) => isObj(r) && (r.status === 'ended' || r.status === 'unfinished'))
    .sort((a, b) => b.kiep - a.kiep);
}

/** Who they were and how they died, in one or two sentences. */
export function summaryOf(rec, names = {}) {
  const id = rec.identity || {};
  const who = `Kiếp ${rec.kiep}: ${id.name || '?'}${id.origin ? ', ' + id.origin : ''}, sinh năm ${Math.floor(id.birthYear || 0)}.`;
  if (rec.status !== 'ended' || !rec.end) return who + ' Kiếp này dừng giữa chừng, không ghi được lúc kết thúc.';
  return `${who} Mất năm ${Math.floor(rec.end.age)} tuổi, ở ${realmText(rec, names)}, ${causeText(rec.end.cause)}.`;
}

/** The life by age: milestones only, or every log line with the milestones marked. */
export function timelineOf(rec, { full = false } = {}) {
  const birth = (rec.identity && rec.identity.birthYear) || 0;
  const ms = (rec.milestones || []).map((m) => ({ age: Math.floor(m.age), text: m.text, milestone: true }));
  if (!full) return ms;
  const lines = (rec.entries || []).map((e) => ({ age: Math.floor(e.nam - birth), text: e.text, milestone: false }));
  return [...ms, ...lines]
    .map((x, i) => ({ x, i }))
    .sort((a, b) => a.x.age - b.x.age || Number(b.x.milestone) - Number(a.x.milestone) || a.i - b.i)
    .map(({ x }) => x);
}

const rank = (p) => (FAMILY.includes(p.relation) ? 0 : p.relation === 'su_phu' ? 1 : p.relation === 'dao_lu' ? 2 : 3);
const lastAffinity = (p) => {
  const a = p.affinity || [];
  return a.length ? a[a.length - 1][1] : 50;
};

/** People who mattered: family, master, partner, then by how far their affinity is from neutral. */
export function peopleOf(rec) {
  return Object.values(rec.people || {})
    .filter(isObj)
    .sort((a, b) => rank(a) - rank(b) || Math.abs(lastAffinity(b) - 50) - Math.abs(lastAffinity(a) - 50) || String(a.name).localeCompare(String(b.name)));
}

function personLine(p) {
  const bits = [p.name];
  if (relationText(p.relation)) bits.push(relationText(p.relation));
  if (p.address) bits.push(`gọi là "${p.address}"`);
  const a = p.affinity || [];
  if (a.length) bits.push('hảo cảm ' + (a.length > 1 ? `${a[0][1]} → ${a[a.length - 1][1]}` : a[0][1]));
  if (p.kinOfPast) bits.push('biết ta từ kiếp trước');
  if (!p.alive) bits.push('đã mất');
  return bits.join(' · ');
}

/** A life as a readable story. */
export function toText(rec, names = {}) {
  const id = rec.identity || {};
  const out = [`${id.name || '?'} — Kiếp ${rec.kiep}`, summaryOf(rec, names)];
  if (id.root || id.talent) out.push(`Linh căn ${id.root || '?'} · ${id.talent || '?'}.`);
  if (rec.received) out.push(`Gia bảo nhận được: ${rec.received.name}.`);
  if (rec.heirloom) out.push(`Gia bảo để lại: ${rec.heirloom.name}.`);
  const ms = timelineOf(rec, { full: false });
  if (ms.length) out.push('', 'Mốc đời:', ...ms.map((m) => `- ${m.age} tuổi: ${m.text}`));
  const people = peopleOf(rec);
  if (people.length) out.push('', 'Người quen:', ...people.map((p) => '- ' + personLine(p)));
  return out.join('\n');
}

const STATUS = { ended: '', unfinished: ' (dừng giữa chừng)', living: ' (đang sống)', unknown: ' (không có ghi chép)' };

/** A family tree as text. */
export function familyToText(tree) {
  const out = [tree.name + (tree.ancestorUnknown ? ' (tổ tiên không rõ, trước khi có Gia Phả)' : '')];
  tree.generations.forEach((g, i) => {
    out.push(`${i + 1}. Kiếp ${g.kiep}: ${g.name}${g.bornInto ? ', sinh vào họ' : ', người lập họ'}${STATUS[g.status] ?? ''}`);
  });
  if ((tree.members || []).length) out.push('Người trong họ: ' + tree.members.join(', '));
  return out.join('\n');
}

/** Everything as JSON (backup). */
export function toJson(lives, index) {
  return JSON.stringify({ mod: 'gia_pha', version: 1, index, lives }, null, 1);
}

export { personLine };
