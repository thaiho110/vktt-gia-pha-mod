// =========================================================================
//  GIA PHẢ - CHRONICLE PANEL (📜 Gia Phả). Ended lives, the family tree and export.
//  The life being played stays sealed: only a count of what has been recorded.
// =========================================================================
import { env, toast, logRecord } from '../core/env.js';
import { panelMount } from '../ui/kit.js';
import { visibleLives, summaryOf, timelineOf, peopleOf, toText, familyToText, toJson, causeText, personLine } from '../core/chronicle.js';
import { familyTree } from '../core/family.js';
import { getCurrent, whenRecorder, saveKey, emptySaveIndex } from './recorder.js';

const names = {
  realmName: (realm, stage) => {
    const m = env.TT && env.TT.src && env.TT.src['core/kernel/realms'];
    return m && m.tenCanhGioi ? m.tenCanhGioi(realm, stage) : 'cảnh giới ' + realm;
  },
};

/** Every life and the index of the save being played (or the last one seen between lives). */
export async function loadLives() {
  const r = await whenRecorder();
  await r.idle();
  const cur = getCurrent();
  const saveId = cur ? cur.saveId : ((await r.store.get('profile')) || {}).current;
  if (!saveId) return { lives: [], index: null };
  const keys = await r.store.keys(`life:${saveId}:`);
  const lives = (await Promise.all(keys.map((k) => r.store.get(k)))).filter(Boolean);
  // The record in memory is fresher than the stored one.
  if (cur) {
    const i = lives.findIndex((x) => x.kiep === cur.rec.kiep);
    if (i >= 0) lives[i] = cur.rec; else lives.push(cur.rec);
  }
  const index = (await r.store.get(saveKey(saveId))) || emptySaveIndex(saveId);
  return { lives, index };
}

function copyText(text) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => toast('Đã chép vào bộ nhớ tạm.'), () => toast('Không chép được.'));
      return;
    }
  } catch (e) { /* fall through */ }
  toast('Không chép được.');
}

function download(name, text) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Đã tải ' + name + '.');
  } catch (e) {
    logRecord('download failed: ' + e);
    toast('Không tải được.');
  }
}

function shortLine(rec) {
  const id = rec.identity || {};
  if (rec.status !== 'ended' || !rec.end) return `Kiếp ${rec.kiep} · ${id.name || '?'} · dừng giữa chừng`;
  return `Kiếp ${rec.kiep} · ${id.name || '?'} · ${names.realmName(rec.end.realm, rec.end.stage)} · ${Math.floor(rec.end.age)} tuổi · ${causeText(rec.end.cause)}`;
}

function build(box, ui) {
  let data = null; // { lives, index }
  let view = { tab: 'lives', kiep: null, full: false };
  const go = (next) => { view = { ...view, ...next }; body.refresh(); };

  const sealedNote = (u) => {
    const cur = getCurrent();
    if (cur && cur.rec.status === 'living') {
      return u.note(`Đang ghi chép kiếp này (${cur.rec.entries.length} sự kiện). Mở được sau khi kiếp kết thúc.`);
    }
    return null;
  };

  function livesView(inner, u) {
    const list = visibleLives(data.lives);
    if (!list.length) { inner.append(u.empty({ text: 'Chưa có kiếp nào kết thúc.' })); return; }
    inner.append(u.scrollBox(360, ...list.map((rec) => u.listRow(shortLine(rec), u.button({ text: 'Xem', kind: 'nho', onClick: () => go({ kiep: rec.kiep, full: false }) })))));
  }

  function lifeView(inner, u, rec) {
    const trees = familyTree(data.index, Object.fromEntries(data.lives.map((x) => [x.kiep, x])));
    const tree = trees.find((t) => t.familyId === rec.familyId);
    inner.append(u.line(u.button({ text: '← Các kiếp', kind: 'nho', onClick: () => go({ kiep: null }) })));
    inner.append(u.note(summaryOf(rec, names)));
    if (rec.received) inner.append(u.row({ label: 'Gia bảo nhận', value: rec.received.name }));
    if (rec.heirloom) inner.append(u.row({ label: 'Gia bảo để lại', value: rec.heirloom.name }));
    if (tree) {
      const gens = tree.generations;
      const at = gens.findIndex((g) => g.kiep === rec.kiep);
      const before = at > 0 ? gens[at - 1] : null;
      const after = at >= 0 && at < gens.length - 1 ? gens[at + 1] : null;
      inner.append(u.row({ label: 'Dòng họ', value: tree.name }));
      if (before) inner.append(u.note(`Đời trước: kiếp ${before.kiep}, ${before.name}`));
      if (after) inner.append(u.note(`Đời sau: kiếp ${after.kiep}, ${after.name}`));
    }
    const timeline = timelineOf(rec, { full: view.full });
    inner.append(u.line(
      u.text(view.full ? 'Toàn bộ nhật ký' : 'Mốc đời', 'font-weight:bold;'),
      u.button({ text: view.full ? 'Chỉ mốc đời' : 'Xem toàn bộ nhật ký', kind: 'nho', onClick: () => go({ full: !view.full }) }),
    ));
    inner.append(timeline.length
      ? u.scrollBox(260, ...timeline.map((x) => u.div(x.milestone ? 'font-weight:bold;margin:2px 0;' : 'margin:2px 0;', u.text(`${x.age} tuổi · ${x.text}`))))
      : u.note('Không có mốc đời nào được ghi.'));
    const people = peopleOf(rec);
    if (people.length) {
      inner.append(u.text('Người quen', 'font-weight:bold;'));
      inner.append(u.scrollBox(200, ...people.map((p) => u.note(personLine(p)))));
    }
    inner.append(u.line(u.button({ text: 'Chép đời này', kind: 'nho', onClick: () => copyText(toText(rec, names)) })));
  }

  function treeView(inner, u) {
    const trees = familyTree(data.index, Object.fromEntries(visibleLives(data.lives).map((x) => [x.kiep, x])));
    if (!trees.length) { inner.append(u.empty({ text: 'Chưa có dòng họ nào.' })); return; }
    for (const t of trees) {
      inner.append(u.div('margin:6px 0;', ...familyToText(t).split('\n').map((line, i) => (i === 0 ? u.text(line, 'font-weight:bold;display:block;') : u.note(line)))));
      inner.append(u.line(u.button({ text: 'Chép ' + t.name, kind: 'nho', onClick: () => copyText(familyToText(t)) })));
    }
  }

  function exportView(inner, u) {
    const shown = visibleLives(data.lives);
    const story = () => [
      ...familyTree(data.index, Object.fromEntries(shown.map((x) => [x.kiep, x]))).map(familyToText),
      ...shown.map((rec) => toText(rec, names)),
    ].join('\n\n');
    inner.append(u.note('Văn bản: các kiếp đã kết thúc và cây gia tộc. JSON: bản sao lưu những kiếp đã kết thúc.'));
    inner.append(u.line(
      u.button({ text: 'Chép văn bản', onClick: () => copyText(story()) }),
      u.button({ text: 'Tải JSON', kind: 'nho', onClick: () => download(`gia_pha_${data.index.saveId}.json`, toJson(shown, data.index)) }),
    ));
  }

  const body = ui.region((inner, u) => {
    const sealed = sealedNote(u);
    if (sealed) inner.append(sealed);
    if (!data) { inner.append(u.note('Đang đọc gia phả…')); return; }
    inner.append(u.line(
      u.button({ text: 'Các kiếp', kind: view.tab === 'lives' ? undefined : 'nho', onClick: () => go({ tab: 'lives', kiep: null }) }),
      u.button({ text: 'Gia phả', kind: view.tab === 'tree' ? undefined : 'nho', onClick: () => go({ tab: 'tree' }) }),
      u.button({ text: 'Xuất', kind: view.tab === 'export' ? undefined : 'nho', onClick: () => go({ tab: 'export' }) }),
    ));
    const rec = view.kiep !== null ? visibleLives(data.lives).find((x) => x.kiep === view.kiep) : null;
    if (view.tab === 'lives' && rec) lifeView(inner, u, rec);
    else if (view.tab === 'lives') livesView(inner, u);
    else if (view.tab === 'tree') treeView(inner, u);
    else exportView(inner, u);
  });

  function reload() {
    loadLives().then((d) => { data = d; body.refresh(); }).catch((e) => logRecord('chronicle load failed: ' + e));
  }
  box.append(body.el);
  // A life ends or a new one starts: read again.
  ui.watch(() => { const c = getCurrent(); return c ? c.rec.kiep + '|' + c.rec.status : ''; }, reload);
  reload();
}

export const chronicleFeature = {
  id: 'gia_pha',
  title: '📜 Gia Phả',
  mount: panelMount(build, { needsRun: false }),
};
