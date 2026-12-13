# Gia Phả (family saga) — mod for Vạn Kiếp Tu Tiên

A non-cheat mod: the player can be born into the family of a past life, carry one heirloom to the next life,
and read a chronicle of each ended life. Design: `docs/superpowers/specs/2026-12-13-family-saga-design.md`.
Plan: `docs/superpowers/plans/2026-12-13-family-saga.md`.

## Layout

- `main.js` — entry: registers every feature's actions (`boot`) and panels (`ready`).
- `src/core/` — `env.js` (tuTien/mod handles, log, toast), `actions.js` (`safeHandler`, `runAction`), `version.js`.
- `src/ui/kit.js` — scope-tracked wrappers over the game kit; `panelMount(build, { needsRun })`.
- `src/features/` — one module per feature; `index.js` lists them.
- `test/` — `node --test` unit tests; `fake_game.mjs` is the shared fake game (also used by `tools/smoke.mjs`).
- `tools/` — `check.mjs` (syntax, imports, manifest, coexistence), `smoke.mjs`, `build_zip.mjs`, `dev_reload.mjs`.

## Commands

- `npm test` — check + unit tests with coverage + smoke. Must pass before every commit.
- `npm run coverage` — unit tests with Node's built-in coverage; fails under lines 95 %, branches 75 %,
  functions 90 % (`test/` excluded). Writes `lcov.info` (git-ignored). `npm run unit` runs the tests without it.
- New code comes with tests; raise the thresholds when coverage goes up, never lower them to make a change pass.
- `npm run build` — `gia_pha.zip` to import in the game.
- `DEV_PORT=<port> npm run dev` — push the mod into a game tab opened with remote debugging.

## Rules

- Mod id `gia_pha`; every action name starts with `gp`; storage keys, DOM classes and log prefix use `gia_pha` / `[Gia Phả]`.
- Never call `__tuTienPatch`, never replace a game function, never write `state.meta`. Read `meta.lineages`,
  `meta.lifeCards`, `meta.chuyenKiepTruoc` only.
- State changes only inside `gp*` action handlers (mutate `env.run`, return `'khong_tick'` via `safeHandler`).
- Never touch other mods' code or the game's save. The mod's own data lives in IndexedDB `gia_pha`.
- No inheritance of stats, cultivation, money, techniques or recipes. The heirloom is the only carried item: one
  unit, game-own items only, only for the very next life and only if born into its family.
- A life's chronicle is shown only after it ended (or is marked unfinished).
- Watching cost: O(1) per state change unless the log, kiếp, death or milestone fields changed; persist at most
  every 5 s and on death.
- UI text in Vietnamese, built with the game kit.
- Conventional Commits, with a `Vi: …` line in the body.
