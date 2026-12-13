# Game state fields used by Gia Phả (game 0.3.3)

Found by reading the game bundle and checking a live game through the mod API (headless Chrome, a test
profile). Re-check after a game update.

## Birthplace and hometown

- A new run is created with `xuatPhat: <slot>`, `viTri: <slot>` and `daKhamPha: [<slot>]` (the same slot) and
  `vungDaMo: []`. There is no separate hometown field on `nhanVat`; `run.xuatPhat` is the hometown.
- The first life-log entry is the birth line: `msg.k = "Kiếp thứ {kiep}: {ten}, {xuat}, quê ở {que}."`, with
  `msg.p.ten = { npc: <name>, g: <gender> }` and `msg.p.que = { noi: <slot> }`. Its `text` is the rendered line.
- Moving the start = setting `viTri` and `xuatPhat` to the new slot, adding it to `daKhamPha`, and opening the fog
  there: `run.vungDaMo` holds revealed circles `[x, y, r]`, and `tuTien.src['core/world/suong'].moSuongQuanh(ctx)`
  adds the circle around `run.viTri` at the game's own sight radius. No travel and no time cost; `noiChon` starts
  empty and is not tied to the position. Without the fog step the new home shows as a blank map.
- A mod action handler receives the game's full context (`{ run, content, world, … }`), so world helpers work there.
- Slot coordinates: `tuTien.game.env.world.slot(slot)` → `{ x, y, … }`.
- Place names: `tuTien.game.env.world.info(slot).ten` (e.g. `slot.0201` → "Tiểu Thị").
- Clan homes (`factionOverlay[key].slot`) use the same `slot.NNNN` ids as `viTri`.

## Names

- `nhanVat.ten` is "Họ Tên". Surnames: `tuTien.content.bangTen.get('bang_ten.nhan').ho` (117 entries, some of two
  words, e.g. "Tây Môn", "Công Tôn").
- `nhanVat.gioiTinh` is `'nam'` or `'nu'`; `nhanVat.xuatThan` is the origin id without the `origin.` prefix
  (`content.origins.get('origin.' + xuatThan).ten` is its name).
- Some origins already rename the character to a country's royal surname at creation.

## Lineages and timing

- At death the game writes `meta.lineages` (`{ surname, kiep, founder, slot, size, bestRealm, names[≤3], kind?,
  name?, tier?, titles? }`, newest first, capped).
- A new run copies them to `run.lineageSeeds` during creation, and the creation step also runs the faction
  set-up (`factionLive` and the awaken hooks), which spawns each clan seed as
  `factionOverlay[key] = { kind: 'clan', name, surname, origin: 'lineage', lineage: <seed index>, slot, year }`.
  So both exist in the very first state of a new life, and that state has `nam === namBatDau` exactly (checked
  live: kiếp 2 started at `nam 1000`, `namBatDau 1000`).
- `run.mods` and `meta.mods` list the active mods as `[{ id, version, hash }]`.

## Mod API

- `mod.ui.openPanel(id)` opens one of the mod's own panels (it throws if the panel was not added).
- `tuTien.src['core/kernel/realms'].tenCanhGioi(realm, stage)` names a realm and stage.
- `tuTien.src['core/character/address'].addressVars(ctx, npcSpeaker(ctx, npc)).goi` is how an NPC addresses the
  player (`ctx = { run, content }`).
