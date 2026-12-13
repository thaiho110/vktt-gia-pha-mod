# Gia Phả (family saga mod): design

Date: 2026-12-13 · Game: Vạn Kiếp Tu Tiên 0.3.3 (mod API v1) · Status: draft for approval

## Intent

In the game, each reincarnation (kiếp) is a stranger. Nothing ties one life to the next except meta
progress. The player wants their lives to tell one family story:

1. **Born into the family**: if a past life left a family behind, the next life can be born into it.
2. **Life chronicle**: once a life is over, a detailed record of it. What happened, who mattered, and how
   NPCs knew and remembered that person.
3. **Family tree (gia phả)**: the lives born into one family, linked across generations.

It must feel like a story feature, not a cheat. Its counterpart is the Trainer mod, which is a cheat.

## Goals

- Offer a new life the chance to be born into a family that a past life founded or left behind.
- Carry exactly **one heirloom** item from the previous life to a life born into its family.
- Record each life while it is played, and show its chronicle **only after that life has ended**.
- Show a family tree that links the lives of one family.

## Non-goals

- No inheritance of stats, cultivation, money, techniques or recipes: story, relationships and one heirloom
  only.
- Not a replacement for the game's Phù Sinh Lục (life cards). The chronicle goes deeper; it doesn't copy
  that feature.
- No co-op or online features. No editing of past lives.
- No chronicle for lives played without the mod (they weren't recorded).

## Anti-goals (failures even if it "works")

- **Interfering with other mods.** It must run alongside the Trainer (`tien_trainer`) and Hỗ Trợ Tân Thủ
  (`ho_tro_tan_thu_hd`), and on its own.
- Turning into a cheat (see Non-goals).
- Showing the chronicle of the **current** life before death.
- Damaging saves, or leaving data in them that breaks when the mod is removed.
- Slowing the game down: watching the state must cost almost nothing per tick.

## Constraints

- Separate mod: its own id (proposed `gia_pha`), its own repo, the same tooling and release flow as the
  Trainer (plain ES modules, no runtime deps, `npm test` with a fake-game smoke test, release PRs, dist
  branch updater optional).
- **No engine patching.** Never use `__tuTienPatch` setters or replace any game function. Read game state
  and modules; change state only through the mod's own `mod.addAction` handlers (like the Trainer).
- **The mod's own storage only.** Never write `state.meta` or add keys to the game's save. Read
  `meta.lineages`, `meta.lifeCards` and `meta.chuyenKiepTruoc` as read-only inputs. Use storage keys prefixed
  with the mod id.
- **Vietnamese UI**, matching the game's kit (`tt.ui.kit`). Panels open in the game's mod menu.
- Game facts this design relies on (verified in 0.3.3):
  - `run.log` keeps the last **200** entries (`{nam, text, msg?, kind?, group?, key?}`); older ones are
    deleted. So the mod must record during the life.
  - When a life ends, the game records **lineages** (module `core/world/faction_lineage`): a clan
    (`{surname, founder, kiep, slot, size, bestRealm, names[≤3], name?, tier, titles?}`) built from enough
    living family (or a high-realm relative) or a clan the player founded; and a school (`kind:'school'`)
    from a founded sect or successful disciples. They go into `meta.lineages` (newest first, capped).
  - The next life receives them as `run.lineageSeeds`. Each clan seed appears in the new world as a faction
    `factionOverlay[key] = {kind:'clan', name:'{Họ} gia', surname, origin:'lineage', lineage:index, slot,
    year}`. NPCs of that faction start friendlier and get `kinOfPast = true`.
  - Family bonds only point **down** from the player: `danhPhan` `con` (child), `chau` (grandchild),
    `chat` (great-grandchild), plus `dao_lu` (spouse), via `run.family.members`. There is **no parent bond**.
  - The game ends a life with `run.ketThuc` (`{lyDo, …}`) and then writes `meta.lifeCards` and
    `meta.chuyenKiepTruoc`.
  - Names are "Họ Tên"; the game extracts the surname with its name table (`bang_ten.nhan` surnames).

## Approaches

**Born into the family** (the user picked 1):

1. **Adjust right after birth.** When a new life starts, the mod asks "Sinh vào {Họ} gia?". On yes, its own
   action rewrites the newborn: surname, birthplace and hometown set to the family's home, kin links in the
   mod's family record, heirloom added. The game's rolled talents, spirit root and origin perks stay. This is
   safe and changes no shared code.
2. *Custom origin in content*: rejected. Origins are drawn at random and can't depend on a lineage existing,
   so it might not be offered when needed, or be offered with no family.
3. *Patch the game's "create run"*: rejected. It replaces shared engine code that other mods may touch, and
   it breaks with game updates, which goes against the anti-goals.

**Recording the chronicle** (the user picked 1):

1. **Watch state.** Poll or subscribe to `tuTien.state()`, copy new log entries and detect milestones.
   Read-only and safe.
2. *Patch the game's log function*: rejected for the same reason as birth approach 3.

## Design

### 1. Recorder (runs all life, invisible)

- Starts in `ready()`. Watches the state cheaply: compare `run.log.length` and the last entry; diff only
  what changed.
- Keeps a **life record** per life, keyed by a save identity plus `run.kiep`:
  - **Identity:** name, gender, origin (`xuatPhat`), hometown, birth year, spirit root and talent at birth,
    and whether the life was born into a family (and which).
  - **Timeline:** every new log entry (year, text, `msg` key if present), deduplicated across the 200-entry
    trim. Store the `msg` template key and params where possible: it's compact and can be rendered later.
  - **Milestones:** detected from state changes, not only from text. These are realm and stage changes,
    sect join/leave/rank, master (bái sư), đạo lữ, each child or grandchild born, deaths of relatives,
    founding a clan or sect, crafts reaching a new rank, feuds and big fights. Each milestone is tagged so
    the chronicle can group them.
  - **People:** for each NPC who mattered (family, master, disciples, đạo lữ, friends, rivals, and anyone
    with very high or very low affinity), a short card. It has their name, their relation (`danhPhan`), how
    they addressed the player (the game's address terms), affinity over time, and whether they knew the
    player from a past life (`kinOfPast`).
  - **End:** cause of death (`ketThuc.lyDo`), age, final realm, the heirloom chosen, and the lineage the
    game recorded for this life (matched from `meta.lineages` after death).
- The record is **sealed** while the life is ongoing: the UI shows that recording is on, but none of its
  content.
- Storage: the mod's own browser storage (IndexedDB preferred, since a long life can exceed localStorage
  comfortably). Export and import as a JSON file, so the user can back it up or move it.

### 2. Heirloom (one item)

- During a life, a small panel lets the player mark **one** bag item as the family heirloom (gia bảo), and
  change or clear it at any time. Only its id is stored, never a copy, so nothing is duplicated. (Bag items
  are a type and a count, `tuiDo[id] = n`, so passing on "one unit" loses no per-copy state.)
- **Which items (user decision):** only the game's own items. Items added by any mod are refused, including
  the Trainer's `item.tien_trainer_*` items. A mod item's id carries its mod's prefix (`item.<modId>_…`), so
  check against the ids of the installed mods (`run.mods` / `meta.mods`). There's no grade cap.
- At death, the record keeps the heirloom if it was still in the bag at that moment (id, name, grade).
- **Use it or lose it (user decision):** only the **very next life** (the next `kiep` in that save) can
  claim it, and only by being born into the family the heirloom belongs to. If that next life is born
  elsewhere or declines, the heirloom is gone for good: it doesn't wait for a later life. So at most one
  heirloom is waiting at any time.
- It is given as **one** unit, once, through the birth action. It can't be stacked or multiplied.
- The heirloom belongs to the family the dying life belonged to: the family it was born into, or else the
  lineage the game recorded for it at death. If the dying life leaves no family lineage, nothing is
  waiting.

### 3. Family rebirth (at the start of a new life)

- **Detect a new life.** A run whose `kiep` the mod hasn't seen before, still at its starting year
  (`nam === namBatDau`), before the player has advanced time.
- **Find candidate families.** Clan lineages in `run.lineageSeeds` (not `kind:'school'`) whose faction exists
  in this world (`factionOverlay` with `origin:'lineage'`).
- **Ask.** Show a prompt in the mod's UI: "Sinh vào {Họ} gia?". It shows the family's name, founder, home,
  size and best realm, plus the heirloom waiting, if any, with a warning that declining loses it. With several families, the player picks one or
  declines. If they decline, nothing changes. The prompt goes away once time advances (no late rewrites).
- **On yes, the birth action:**
  - Rename the character to the family surname, keeping the given name.
  - Set the birthplace and hometown to the family's home slot, and move the starting position there.
  - Record the kin links in the mod's family tree: this life is born into the family founded by life N;
    the clan's NPC members are its elders. In game terms, they already know the player from a past life
    (`kinOfPast` plus affinity, which the game applies by itself).
  - Add the heirloom (one unit) if the previous life of this family left one.
  - Write one life-log line, e.g. "Sinh ra trong {Họ} gia, con cháu {founder}."
- Don't invent game bonds the game doesn't have (no parent bond exists): kinship beyond what the game
  models lives in the mod's tree and chronicle.

### 4. Chronicle viewer (only for ended lives)

- Panel "📜 Gia Phả" in the mod menu.
- **Lives:** every recorded life that has ended, newest first, with name, kiếp, realm, years lived and
  cause of death.
- **One life's chronicle:**
  - Summary: who they were and how they died.
  - Timeline: by age, milestones highlighted, full log on demand.
  - People: how each NPC knew them, what they called them, and how affinity changed.
  - Heirloom: received and passed on.
  - Family: who came before and after.
- **Family tree:** each family as generations of the player's lives (founder → lives born into it), with
  the notable NPC members the game recorded (`names`), and the founded clan or sect.
- **Export:** a life or a family as text (readable story) and as JSON (backup). Image export is optional,
  later.

### 5. Families, unfinished lives, older families (designer's calls)

- **One family across generations.** The game records a new lineage each time a life dies with enough
  family, naming that life as founder. If life N founds Trần gia and life N+1 is born into it, then N+1's
  lineage is the **same family continuing**, not a new branch. Identity: the mod's own "born into" link
  first, then the surname. A clan with the same surname founded by a life **not** born into it is a
  **new** family.
- **Families from before the mod.** `run.lineageSeeds` may hold clans from lives the mod never recorded.
  They are offered in the birth prompt too (the game's data is enough). In the tree, their founder appears as
  an ancestor with no chronicle and no heirloom.
- **Lives that never end normally.** If a save moves on to a later `kiep` with no recorded death for the
  previous one, that record is marked **unfinished**, unsealed, and shown with that label. It takes part in
  the tree but leaves no heirloom. A record whose save is simply abandoned stays sealed.
- **Separate window.** Not in v1. The mod uses its own panels in the game's mod menu and doesn't integrate
  with the Trainer's "Cửa sổ riêng", to keep the two mods independent.

## Coexistence rules

- Own id, own storage prefix, own panels and actions (all action names prefixed).
- No engine patching, no meta writes, no CSS outside its own panels.
- The birth action only touches the new character's name, birthplace, position and one bag item, once, at
  birth, with the player's consent.
- If another mod changes the same values at birth, the last writer wins. The mod doesn't fight it: it
  applies once and never re-applies.

## Left to the builder

- **How to watch state:** subscribe API or a light poll, and the exact milestone detectors.
- **Storage:** the engine (IndexedDB vs localStorage) and the save identity (how to tell two save files
  apart).
- **Where the hometown and birthplace live in state** (`run.viTri`, the character's hometown field, origin
  log line) and how to move the start safely.
- **How the prompt is shown:** a mod panel opened automatically, or a game-UI notice. It must not block the
  game's own birth screens.
- **Formats:** the exact text and JSON export layout, and the chronicle's visual layout within the game's kit.
