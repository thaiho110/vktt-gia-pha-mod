# Gia Phả (family saga mod) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A separate mod for Vạn Kiếp Tu Tiên. It lets a new life be born into a family a past life left behind, carrying one heirloom. It records each life while it's played, and shows a detailed chronicle and family tree only after death.

**Architecture:** Plain ES modules loaded by the game's mod API v1, the same way as the sibling Trainer mod. Logic lives in pure modules (`src/core/*`) that take plain state objects, so `node:test` covers them. A thin wiring layer (`src/features/*`) watches the game with `tuTien.subscribe` and changes state only through the mod's own `mod.addAction` handlers. Data is stored in the mod's own IndexedDB database, never in the game's save.

**Tech Stack:** JavaScript ES modules, no runtime dependencies. Node ≥ 22 for tools (`node --test`, `js-yaml` as a dev dependency for the smoke test only).

**Spec:** `docs/superpowers/specs/2026-12-13-family-saga-design.md`. Read it first: every task argues from it.

**Conventions to copy from the sibling mod** (`d:\Personal\van-kiep-tu-tien\mod\trainer-rework`, read-only): `main.js` (boot/ready + `window.tuTienMods`), `src/core/env.js` (`env.TT`, `env.MOD`, `logRecord`, `toast`), `src/core/actions.js` (`safeHandler`, `callAction`/`runAction`), `src/ui/kit.js` (`panelMount`, `ui.region`, `ui.watch`), `tools/check.mjs`, `tools/smoke.mjs`, `tools/build_zip.mjs`, `tools/dev_reload.mjs`. Copy and trim them; don't import across repos.

## Global Constraints

- Mod id `gia_pha`; display name `Gia Phả`; `api_version: 1`; `game_version: 0.3.3`.
- Every action name is prefixed `gp` (e.g. `gpBirth`). Every storage key, DOM class and log prefix starts with `gia_pha`/`[Gia Phả]`.
- Never call `__tuTienPatch` setters or replace a game function. Never write `state.meta`. Read `meta.lineages`, `meta.lifeCards` and `meta.chuyenKiepTruoc` only.
- State changes only inside `gp*` action handlers. Each mutates `env.run` and returns `'khong_tick'` (wrapped by `safeHandler`).
- UI text in Vietnamese, built with the game kit (`tt.ui.kit` / `mod.ui.kit`).
- No inheritance of stats, cultivation, money, techniques or recipes. The heirloom is the only carried item: one unit, game-own items only, claimable only by the very next life, and only if that life is born into the heirloom's family.
- The chronicle of a life is shown only once that life has ended, or is marked unfinished (spec §5).
- Watching cost: the subscribe callback does O(1) work unless `run.log.length`/last entry, `run.kiep`, `run.ketThuc` or the milestone snapshot fields changed. Persist at most once every 5 s and on death.
- Conventional Commits with a `Vi: …` body line. `npm test` passes before every commit.

## Data model (shared by all tasks)

```js
// Storage keys (IndexedDB database 'gia_pha', object store 'kv'):
//   'profile'                → Profile
//   'save:<saveId>'          → SaveIndex
//   'life:<saveId>:<kiep>'   → LifeRecord
/** @typedef {{ current: string, seen: { saveId: string, maxKiep: number, metaKiep: number }[] }} Profile */
/** @typedef {{ saveId: string, lastKiep: number, families: Record<string, Family>,
 *   pendingHeirloom: Heirloom|null, mark: string|null, births: Record<number, string> }} SaveIndex */
/** @typedef {{ id: string, surname: string, name: string, founderKiep: number|null, founderName: string,
 *   lives: number[], members: string[], home: string|null, ancestorUnknown: boolean }} Family */
/** @typedef {{ itemId: string, name: string, grade: number, familyId: string, fromKiep: number }} Heirloom */
/** @typedef {{ kiep: number, status: 'living'|'ended'|'unfinished', identity: Identity, entries: Entry[],
 *   cursor: { n: number, lastNam: number, lastText: string }, milestones: Milestone[],
 *   people: Record<string, Person>, end: End|null, familyId: string|null, heirloom: Heirloom|null }} LifeRecord */
/** @typedef {{ name: string, gender: string, origin: string, hometown: string, birthYear: number,
 *   root: string, talent: string, bornInto: string|null }} Identity */
/** @typedef {{ nam: number, text: string, k?: string, p?: object }} Entry */
/** @typedef {{ nam: number, age: number, kind: string, text: string }} Milestone */
/** @typedef {{ id: string, name: string, relation: string, address: string, kinOfPast: boolean,
 *   affinity: [number, number][], firstNam: number, lastNam: number, alive: boolean }} Person */
/** @typedef {{ cause: string, age: number, realm: number, stage: number, nam: number, lineage: object|null }} End */
```

## Review Focus

1. **Installed partway through a save.** `meta.kiep > 0`, `run.lineageSeeds` holds clans, and there are no records. The families must be offered (ancestorUnknown), nothing may crash, and earlier `kiep`s must not be invented as unfinished. → test in Task 5 (`candidateFamilies offers unrecorded lineage`) and Task 3 (`first sight does not create past records`).
2. **The page reloads mid-life.** Recording must resume with no duplicate entries and no lost prompt eligibility, and the prompt is never re-offered after a birth was applied. → tests in Task 3 (`resume after reload dedupes`) and Task 6 (`prompt not offered when births[kiep] set`).
3. **A game update renames or removes a field** (`lineageSeeds`, `log` shape, `ketThuc`). Each feature must quietly stop (no prompt, the recorder keeps the text it can read), and nothing may throw into the game. → test in Task 3 (`tolerates missing fields`).
4. **Storage is unavailable or full** (private mode, quota). The mod keeps running in memory, warns once with a toast, and never breaks the game. → test in Task 2 (`falls back to memory when IndexedDB throws`).
5. **The heirloom left the bag before death** (sold, used), or a mod item was marked. Nothing is recorded or carried, and marking a mod item is refused with a reason. → tests in Task 4.

---

### Task 1: Repository scaffold, boot and smoke test

**Files:**

- Create: `family-saga/mod.yaml`, `main.js`, `package.json`, `.gitignore`, `CLAUDE.md`, `README.md`
- Create: `src/core/env.js`, `src/core/version.js`, `src/core/actions.js`, `src/ui/kit.js`, `src/features/index.js`
- Create: `tools/check.mjs`, `tools/smoke.mjs`, `tools/build_zip.mjs`, `tools/dev_reload.mjs`
- Test: `test/boot.test.mjs`, `test/fake_game.mjs` (shared fake game, also used by `tools/smoke.mjs`)

**Interfaces:**

- Produces: `makeFakeGame({ state, content }) → { tt, mod, actions, panels, toasts, setState(s) }` (`test/fake_game.mjs`). `MOD_ID = 'gia_pha'`, `VERSION = '0.1.0'` (`src/core/version.js`). `env`, `setEnv(tt, mod)`, `logRecord(msg)`, `toast(text)` (`src/core/env.js`). `safeHandler(name, fn)`, `runAction(name, arg, msgFn)` (`src/core/actions.js`). `panelMount(build, opts)` (`src/ui/kit.js`). `FEATURES: Feature[]` where `Feature = { id, title, actions?, boot?(tt,mod), ready?(tt,mod), mount? }` (`src/features/index.js`).

- [ ] **Step 1:** `git init` in `family-saga/`, add `.gitignore` (`node_modules/`, `*.zip`), and copy the trimmed tools and core files from the Trainer, renaming the ids and log prefix to `gia_pha` / `[Gia Phả]`. `package.json` scripts: `check`, `smoke`, `unit` (`node --test test/`), `test` (`npm run check && npm run unit && npm run smoke`), `build`, `dev`.
- [ ] **Step 2: Write the failing test** `test/boot.test.mjs`. Import `tools/smoke.mjs`'s fake game as a helper (export `makeFakeGame()` from a new `test/fake_game.mjs` that the smoke tool also uses). Assert that after `boot` + `ready`, `window.tuTienMods[0].id === 'gia_pha'`, every registered action name starts with `gp`, and no panel mount throws.
- [ ] **Step 3:** Run `npm run unit`. Expected: FAIL (no features yet / module missing).
- [ ] **Step 4:** Implement `main.js` exactly like the Trainer's (boot registers actions through `safeHandler`, ready mounts panels), with `FEATURES = []` for now.
- [ ] **Step 5:** Run `npm test`. Expected: check OK, unit PASS, smoke prints `actions:` and `panels:` with no failures.
- [ ] **Step 6:** Write `CLAUDE.md` (layout, commands, the Global Constraints above, and "never touch other mods' code or the game's save") and a short `README.md` (Vietnamese, with an English section). Commit: `chore: scaffold the Gia Phả mod`, with `Vi: Khởi tạo mod Gia Phả.`
- [ ] **Step 7:** Ask the user before creating the GitHub repository (it's outward-facing). Once they agree, create it with `beta` as default and `main` as release, the same flow as the Trainer.

### Task 2: Storage and save identity

**Files:**

- Create: `src/core/store.js`, `src/core/profile.js`
- Test: `test/store.test.mjs`, `test/profile.test.mjs`

**Interfaces:**

- Produces: `createStore(backend?: 'idb'|'memory') → Promise<Store>`, where `Store = { get(key), put(key, value), keys(prefix) → Promise<string[]>, kind: 'idb'|'memory' }`. `resolveSaveId(profile: Profile|null, metaKiep: number, runKiep: number) → { profile: Profile, saveId: string, isNewSave: boolean }`.

- [ ] **Step 1: Write failing tests:**
  - `memory store round-trips`: put/get/keys with the prefix `life:`.
  - `falls back to memory when IndexedDB throws`: stub `globalThis.indexedDB.open` to throw. Expect `kind === 'memory'`, and that the `onFallback` callback fired once.
  - `resolveSaveId first sight`: `(null, 3, 4)` → a new profile with one save, `isNewSave: true`.
  - `resolveSaveId same save`: the profile has `maxKiep: 4`; `(profile, 4, 5)` → same saveId.
  - `resolveSaveId new save after reset`: the profile has `metaKiep: 7`; `(profile, 0, 1)` → a new saveId (meta.kiep went down, so it's a new game), and the old one is kept in `seen`.
- [ ] **Step 2:** Run `npm run unit`. Expected: FAIL.
- [ ] **Step 3:** Implement. IndexedDB: database `gia_pha`, version 1, one object store `kv`. Wrap every request in a promise, and route any open or transaction error to the memory fallback with `onFallback(err)`. The caller toasts "Gia Phả: không lưu được, dữ liệu chỉ giữ tới khi tải lại trang." once. The save id is `'s' + (seen.length + 1)`. A save counts as new when `metaKiep < profile entry's metaKiep`.
- [ ] **Step 4:** Run `npm run unit`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: storage and save identity`.

### Task 3: Life recorder (lifecycle, timeline, milestones, people)

**Files:**

- Create: `src/core/recorder.js`, `src/features/recorder.js`
- Test: `test/recorder.test.mjs`

**Interfaces:**

- Consumes: `Store`, `resolveSaveId` (Task 2).
- Produces (pure, in `src/core/recorder.js`):
  - `newLifeRecord(run, content, bornInto: string|null) → LifeRecord`
  - `appendLog(rec: LifeRecord, log: object[]) → number` (count added; updates `rec.cursor`)
  - `snapshotOf(run) → Snap` with `{ realm, stage, sect, sectRank, masterId, partnerIds, childIds, crafts: Record<string,number>, aliveKin: string[], foundedClan: boolean, foundedSect: boolean }`
  - `diffMilestones(prev: Snap|null, next: Snap, run) → Milestone[]`
  - `updatePeople(rec, run, addressOf: (npc) => string)`
  - `finishLife(rec, run, metaLineages) → void` (sets status `'ended'` and `end`)
  - `classify(prev: { kiep, ended }|null, run) → 'none'|'newLife'|'died'|'continue'`
- Produces (wiring): feature `recorder` with `ready(tt, mod)`. It subscribes and keeps `current: { saveId, rec, snap }`, and exposes `getCurrent()` for the other features.

- [ ] **Step 1: Write failing tests:**
  - `appendLog adds only new entries across the 200 trim`: a log of 200 entries, then a log where the first 50 were dropped and 50 new ones added. Expect 50 added, `entries.length === 250`, and no duplicates (match on `cursor.lastNam` + `cursor.lastText` and scan back).
  - `resume after reload dedupes`: a record restored with a cursor, then the same log again → 0 added.
  - `diffMilestones realm up`: realm 1 → 2 gives one `{kind:'realm'}`. Sect join gives `'sect_join'`. A new child id gives `'child'`. A craft rank up gives `'craft'`. A kin id that disappears gives `'kin_death'`.
  - `updatePeople keeps family, master, partner and extreme affinity`: an NPC with `danhPhan:'con'` is kept, an NPC with `haoCam: 95` is kept, a stranger with `haoCam: 50` isn't. `kinOfPast` is copied. The affinity series appends only on change.
  - `classify`: an unseen kiep at `nam === namBatDau` → `'newLife'`. `run.ketThuc` set → `'died'`. Otherwise `'continue'`.
  - `first sight does not create past records`: the first subscribe call with `run.kiep === 5` creates only the record for kiep 5.
  - `tolerates missing fields`: run without `log`, `npc` or `ketThuc` → no throw, 0 added.
  - `unfinished when a later kiep appears`: a saved record for kiep 3 with status `living`, then a run with kiep 4 → the kiep 3 record becomes `'unfinished'`.
- [ ] **Step 2:** Run `npm run unit`. Expected: FAIL.
- [ ] **Step 3:** Implement the pure functions. Entries store `{nam, text}` plus `k`/`p` from `msg` when present. Milestone `text` is Vietnamese (e.g. `"Đột phá {cảnh giới}"`). Realm names come from `tt.content` when available, else the index. `addressOf` uses the game module `core/character/address` export `addressVars(ctx, npcSpeaker(ctx, npc)).goi` inside a try/catch, falling back to `danhPhan`.
- [ ] **Step 4:** Implement the wiring. On subscribe, read `tt.state()`, and skip unless `run.log.length`/last entry, `kiep`, `ketThuc` or `snapshotOf` fields changed (compare a cheap key string). On `'died'`, call `finishLife` and persist immediately. Otherwise persist with a 5 s trailing debounce. Wrap everything in try/catch and `logRecord` errors. Never throw.
- [ ] **Step 5:** Run `npm run unit`. Expected: PASS. Run `npm test`. Expected: all green.
- [ ] **Step 6:** Commit `feat: record each life while it's played`.

### Task 4: Heirloom rules and marking panel

**Files:**

- Create: `src/core/heirloom.js`, `src/features/heirloom.js`
- Test: `test/heirloom.test.mjs`

**Interfaces:**

- Consumes: `getCurrent()` (Task 3), `Store` (Task 2).
- Produces: `modItemPrefixes(run, meta) → string[]` (`'item.' + modId + '_'` for each entry of `run.mods`/`meta.mods`). `canMark(nhanVat, itemId, prefixes, content) → string|''` (an error text, or empty). `heirloomAtDeath(nhanVat, mark, content, familyId, kiep) → Heirloom|null`. `claimable(pending: Heirloom|null, kiep: number, familyId: string) → boolean`.
- Panel `gia_bao` ("🏺 Gia bảo"): shows the current mark, a select of eligible bag items, and buttons "Đặt làm gia bảo" and "Bỏ gia bảo". Stores `SaveIndex.mark`. No game state is changed, so it needs no action.

- [ ] **Step 1: Write failing tests:**
  - `canMark refuses mod items`: `item.tien_trainer_x` with prefixes `['item.tien_trainer_']` → `'Vật phẩm của mod khác không làm gia bảo được.'`.
  - `canMark refuses items not in bag`: → `'Vật phẩm không còn trong túi.'`.
  - `canMark accepts a game item in bag` → `''`. A top-grade game item is accepted too (no grade cap).
  - `heirloomAtDeath null when the item left the bag`: mark set, `tuiDo[mark]` 0 or missing → `null`.
  - `heirloomAtDeath null when no family`: `familyId` null → `null`.
  - `claimable only for the very next kiep and same family`: pending `fromKiep 4` → true for `(5, fam)`, false for `(6, fam)` and for `(5, otherFam)`.
- [ ] **Step 2:** Run `npm run unit`. Expected: FAIL.
- [ ] **Step 3:** Implement. Read the grade from `content.items.get(id).pham_cap ?? 0`.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: mark one item as the family heirloom`.

### Task 5: Family model (identity, death, candidates)

**Files:**

- Create: `src/core/family.js`
- Test: `test/family.test.mjs`

**Interfaces:**

- Consumes: `LifeRecord`, `SaveIndex`, `Heirloom`, `heirloomAtDeath`, `claimable`.
- Produces:
  - `familyIdFor(index: SaveIndex, lineage: { surname, founder, kiep, kind? }, bornInto: string|null) → string`: the family this lineage belongs to. Use `bornInto` when the life was born into a family whose surname matches; else match an existing family with the same surname whose `lives` includes `lineage.kiep`; else a new id `'f' + (count + 1)`.
  - `onDeath(index, rec, metaLineages, nhanVat, content) → void`: finds this life's clan lineage (`kind !== 'school'`, `kiep === rec.kiep`), attaches `rec.familyId`, updates `families`, and sets `index.pendingHeirloom` (or null).
  - `candidateFamilies(run, index) → Candidate[]`, where `Candidate = { familyId, factionKey, name, surname, founderName, home: string, size, bestRealm, heirloom: Heirloom|null }`. It reads `run.lineageSeeds` (clans only) and their `run.factionOverlay` entries (`origin:'lineage'`, `lineage === index of seed`), and skips seeds whose faction is missing.
  - `familyTree(index, lives: Record<number, LifeRecord>) → { familyId, name, generations: { kiep, name, status, bornInto: boolean }[], members: string[], ancestorUnknown }[]`.

- [ ] **Step 1: Write failing tests:**
  - `continuing family keeps its id`: life 1 founds Trần (new `f1`). Life 2 is born into `f1` and dies with a Trần lineage (`founder` = life 2) → still `f1`, `lives [1,2]`.
  - `same surname not born into is a new family`: life 3 born elsewhere founds Trần → `f2`.
  - `candidateFamilies offers unrecorded lineage`: a seed with no matching family → a candidate with `heirloom: null`. Once chosen, it creates a family with `ancestorUnknown: true`.
  - `candidateFamilies skips schools and missing factions`.
  - `onDeath sets pendingHeirloom only with a family and an item in bag`.
  - `familyTree orders generations by kiep and marks unfinished lives`.
- [ ] **Step 2:** Run `npm run unit`. Expected: FAIL.
- [ ] **Step 3:** Implement. Hook `onDeath` into the recorder's `'died'` branch (Task 3 wiring), after `finishLife`, and persist the index.
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat: families across lives`.

### Task 6: Family birth (prompt and action)

**Files:**

- Create: `src/core/birth.js`, `src/features/birth.js`
- Create: `docs/state-fields.md` (findings from Step 1)
- Test: `test/birth.test.mjs`

**Interfaces:**

- Consumes: `candidateFamilies`, `claimable` (Tasks 4–5), `getCurrent()` (Task 3).
- Produces:
  - Action `gpBirth(actEnv, arg)`, with `arg = { familyId, surname, home, heirloomId: string|null, founderName }`. It renames the character, moves the start, adds at most one heirloom, and writes one log line.
  - `renameWithSurname(name, newSurname, surnames: string[]) → string`.
  - `shouldOffer(run, index) → boolean` (unseen kiep, `nam === namBatDau`, `!index.births[kiep]`, ≥ 1 candidate).

- [ ] **Step 1 (spike, real game):** Using the Trainer's headless-Chrome dev setup (`npm run dev` / CDP eval), confirm and write down in `docs/state-fields.md`:
  - **Fields:** where the birthplace and hometown live for the player (candidates: `run.viTri`, a `nhanVat` hometown field, the origin log line `"…quê ở {que}"`), and what must change to start at a slot (does the game expect `noiChon` or discovered-region updates when `viTri` changes?).
  - **Surnames:** where the surname list is (`content.bangTen.get('bang_ten.nhan').ho`).
  - **Timing:** whether `run.lineageSeeds` and the lineage `factionOverlay` already exist on the first subscribe of a new life.

  If moving `viTri` needs more than setting it, use the game's travel helper only if it has no time cost; else drop "move the start" and keep the hometown text, then note this in the doc.
- [ ] **Step 2: Write failing tests:**
  - `renameWithSurname replaces a one-word surname`: `('Bạch Minh','Trần',['Bạch','Trần'])` → `'Trần Minh'`.
  - `renameWithSurname replaces a two-word surname`: `('Âu Dương Phong','Trần',['Âu Dương','Trần'])` → `'Trần Phong'`.
  - `gpBirth adds exactly one heirloom`: `tuiDo` without the item → 1. With 3 already → 4. With `heirloomId` null → unchanged.
  - `gpBirth refuses after time moved`: `nam > namBatDau` → returns `'Gia Phả: đã qua lúc chào đời, không đổi được.'` and changes nothing.
  - `prompt not offered when births[kiep] set`.
- [ ] **Step 3:** Run `npm run unit`. Expected: FAIL.
- [ ] **Step 4:** Implement the action, using the fields from `docs/state-fields.md`. Log line: `Sinh ra trong {name}, hậu duệ của {founderName}.` (plus `Mang theo gia bảo {item}.` when one is given). The UI checks `claimable` before passing `heirloomId`, and the action checks again.
- [ ] **Step 5:** Implement the prompt feature. When `shouldOffer` is true, open the mod's panel `sinh_vao` with `mod.ui` (auto-open once per kiep). It shows each candidate (name, founder, home, size, best realm, heirloom), the buttons "Sinh vào {name}" and "Không, sinh ngẫu nhiên", and the warning `Từ chối thì gia bảo {item} mất luôn.` when an heirloom is waiting. Accepting runs `gpBirth`, then records `births[kiep] = familyId`, sets `rec.identity.bornInto`, and adds the kiep to the family's `lives`. Declining records `births[kiep] = 'none'` and clears `pendingHeirloom`. The panel says "Đã quá lúc chào đời" once `nam > namBatDau`.
- [ ] **Step 6:** In-game check with the dev setup: die with a family and an heirloom marked, start a new life, accept. Then check the name, the start, one heirloom unit and the log line. Repeat and decline: the heirloom is gone.
- [ ] **Step 7:** Run `npm test`. Expected: PASS. Commit `feat: be born into your family`.

### Task 7: Chronicle and family tree viewer, export

**Files:**

- Create: `src/core/chronicle.js`, `src/features/chronicle.js`
- Test: `test/chronicle.test.mjs`

**Interfaces:**

- Consumes: `LifeRecord`, `familyTree` (Task 5), `Store`.
- Produces:
  - `visibleLives(lives: LifeRecord[]) → LifeRecord[]` (status `ended`/`unfinished` only, newest first).
  - `summaryOf(rec) → string`.
  - `timelineOf(rec, { full: boolean }) → { age, text, milestone: boolean }[]`.
  - `peopleOf(rec) → Person[]` (sorted: family, master, partner, then by affinity distance from 50).
  - `toText(rec) → string`, `familyToText(tree) → string`, `toJson(lives, index) → string`.
- Panel `gia_pha` ("📜 Gia Phả"), with tabs Các kiếp (lives), Gia phả (tree) and Xuất (export: text to clipboard, JSON download).

- [ ] **Step 1: Write failing tests:**
  - `visibleLives hides living`: a living record is never returned.
  - `timelineOf collapses to milestones unless full`.
  - `peopleOf order`.
  - `toText contains name, kiếp, cause and heirloom`.
  - `toJson round-trips through JSON.parse with the same keys`.
- [ ] **Step 2:** Run `npm run unit`. Expected: FAIL.
- [ ] **Step 3:** Implement. While the current life is living, the panel shows only `Đang ghi chép kiếp này ({n} sự kiện). Mở được sau khi kiếp kết thúc.`
- [ ] **Step 4:** Run `npm test` (the smoke test mounts the panel with a fake ended life). Expected: PASS.
- [ ] **Step 5:** Commit `feat: life chronicle and family tree`.

### Task 8: Docs, packaging and release flow

**Files:**

- Modify: `README.md`
- Create: `CHANGELOG.md`, `.github/workflows/ci.yml` (copied and trimmed from the Trainer: Node 22/24 `npm test`), optionally the release workflows once the repo exists.

- [ ] **Step 1:** In the README (Vietnamese plus English):
  - What it does, and what it does not (no stats carried).
  - The heirloom rules.
  - That it records only lives played with the mod.
  - That it is compatible with Trainer and Hỗ Trợ Tân Thủ.
  - How to back up (export JSON).
- [ ] **Step 2:** Run `npm run build`. Expected: `gia_pha.zip` contains `mod.yaml`, `main.js` and `src/`, and no tests or tools.
- [ ] **Step 3:** Install the zip in the dev game alongside the Trainer. Check that both load, that no action names collide, and that the Trainer's panels still work.
- [ ] **Step 4:** Commit `docs: README and packaging`. Push only after the user approves the repo (Task 1 Step 7).
