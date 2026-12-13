// =========================================================================
//  GIA PHẢ - FAMILY MODEL (pure). A family continues through "born into" links,
//  then by surname. The game's own lineages (meta.lineages → run.lineageSeeds) are
//  the source of truth for which clans exist; the mod only remembers who they were.
// =========================================================================
import { heirloomAtDeath, claimable } from './heirloom.js';

const isObj = (v) => v !== null && typeof v === 'object';
const isClan = (l) => isObj(l) && l.kind !== 'school' && typeof l.surname === 'string';
const families = (index) => (isObj(index) && isObj(index.families) ? index.families : {});
const nextId = (index) => 'f' + (Object.keys(families(index)).length + 1);
const addUnique = (list, values) => [...new Set([...(list || []), ...values])];

// A lineage belongs to a family when it was left by one of its lives, or by its founder (who may be a life
// from before the mod: an adopted family's founder is not among its recorded lives).
const holdsLineage = (fam, l) => fam.surname === l.surname && ((fam.lives || []).includes(l.kiep) || fam.founderKiep === l.kiep);

/** The family a lineage belongs to (an existing id, or a new one not yet created). */
export function familyIdFor(index, lineage, bornInto) {
  const fams = families(index);
  if (bornInto && fams[bornInto] && fams[bornInto].surname === lineage.surname) return bornInto;
  const same = Object.values(fams).find((f) => holdsLineage(f, lineage));
  return same ? same.id : nextId(index);
}

function ensureFamily(index, id, lineage, extra = {}) {
  index.families = families(index);
  if (!index.families[id]) {
    index.families[id] = {
      id,
      surname: lineage.surname,
      name: lineage.name || (lineage.surname + ' gia'),
      founderKiep: Number.isFinite(lineage.kiep) ? lineage.kiep : null,
      founderName: lineage.founder || '',
      lives: [],
      members: [],
      home: lineage.slot || null,
      ancestorUnknown: false,
      ...extra,
    };
  }
  return index.families[id];
}

/** At death: attach this life to its family, update the family, set the heirloom for the next life. */
export function onDeath(index, rec, metaLineages, nhanVat, content) {
  const lineages = Array.isArray(metaLineages) ? metaLineages : [];
  const lineage = lineages.find((l) => isClan(l) && l.kiep === rec.kiep) || (rec.end && isClan(rec.end.lineage) ? rec.end.lineage : null);
  const bornInto = rec.identity && rec.identity.bornInto;
  let fam = null;
  if (lineage) {
    fam = ensureFamily(index, familyIdFor(index, lineage, bornInto), lineage);
    fam.members = addUnique(fam.members, Array.isArray(lineage.names) ? lineage.names : []);
    if (lineage.slot) fam.home = lineage.slot;
  } else if (bornInto && families(index)[bornInto]) {
    fam = families(index)[bornInto];
  }
  if (fam) {
    fam.lives = addUnique(fam.lives, [rec.kiep]).sort((a, b) => a - b);
    rec.familyId = fam.id;
  } else {
    rec.familyId = null;
  }
  const heirloom = heirloomAtDeath(nhanVat, index.mark, content, rec.familyId, rec.kiep);
  index.pendingHeirloom = heirloom;
  index.mark = null;
  rec.heirloom = heirloom;
}

/** Families this run can be born into: clan seeds whose faction exists in this world. */
export function candidateFamilies(run, index) {
  if (!isObj(run) || !Array.isArray(run.lineageSeeds)) return [];
  const overlay = isObj(run.factionOverlay) ? Object.entries(run.factionOverlay) : [];
  const out = [];
  run.lineageSeeds.forEach((seed, i) => {
    if (!isClan(seed)) return;
    const hit = overlay.find(([, f]) => isObj(f) && f.origin === 'lineage' && f.lineage === i && f.kind === 'clan');
    if (!hit) return;
    const [factionKey, f] = hit;
    const known = Object.values(families(index)).find((fam) => holdsLineage(fam, seed));
    const familyId = known ? known.id : null;
    const pending = isObj(index) ? index.pendingHeirloom : null;
    // Each death of a family member leaves its own lineage (and the game spawns each): show the family once,
    // at its newest lineage.
    const same = familyId ? out.findIndex((c) => c.familyId === familyId) : -1;
    if (same >= 0 && out[same].lineageKiep >= seed.kiep) return;
    if (same >= 0) out.splice(same, 1);
    out.push({
      familyId,
      factionKey,
      name: f.name || seed.name || (seed.surname + ' gia'),
      surname: seed.surname,
      founderName: (known && known.founderName) || seed.founder || '',
      lineageKiep: seed.kiep,
      home: f.slot || seed.slot || '',
      size: Number(seed.size) || 0,
      bestRealm: Number(seed.bestRealm) || 0,
      members: Array.isArray(seed.names) ? [...seed.names] : [],
      heirloom: familyId && claimable(pending, run.kiep, familyId) ? pending : null,
    });
  });
  return out;
}

/** The family id for a chosen candidate; creates it (ancestorUnknown) when the mod has no record of it. */
export function adoptCandidate(index, cand) {
  if (cand.familyId && families(index)[cand.familyId]) return cand.familyId;
  const id = nextId(index);
  const fam = ensureFamily(index, id, { surname: cand.surname, name: cand.name, kiep: cand.lineageKiep, founder: cand.founderName, slot: cand.home }, { ancestorUnknown: true });
  fam.members = addUnique(fam.members, cand.members || []);
  return id;
}

/** Each family with its generations (recorded lives, plus unfinished lives born into it), oldest first. */
export function familyTree(index, lives) {
  const recs = isObj(lives) ? lives : {};
  return Object.values(families(index)).map((fam) => {
    const kieps = new Set(fam.lives || []);
    for (const r of Object.values(recs)) if (r && r.identity && r.identity.bornInto === fam.id) kieps.add(r.kiep);
    const generations = [...kieps].sort((a, b) => a - b).map((kiep) => {
      const r = recs[kiep];
      return {
        kiep,
        name: (r && r.identity && r.identity.name) || '?',
        status: (r && r.status) || 'unknown',
        bornInto: !!(r && r.identity && r.identity.bornInto === fam.id),
      };
    });
    return { familyId: fam.id, name: fam.name, generations, members: [...(fam.members || [])], ancestorUnknown: !!fam.ancestorUnknown };
  });
}
