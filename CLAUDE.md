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
  functions 90 % (`test/`, `tools/` excluded). Writes `lcov.info` (git-ignored). `npm run unit` runs the tests without it.
- New code comes with tests; raise the thresholds when coverage goes up, never lower them to make a change pass.
- `npm run build` — `gia_pha.zip` to import in the game.
- `DEV_PORT=<port> npm run dev` — push the mod into a game tab opened with remote debugging.

## Rules

- Mod id `gia_pha`; every action name starts with `gp`; storage keys, DOM classes and log prefix use `gia_pha` / `[Gia Phả]`.
- Never call `__tuTienPatch`, never replace a game function, never write `state.meta`. Read `meta.lineages`,
  `meta.lifeCards`, `meta.chuyenKiepTruoc` only.
- State changes only inside `gp*` action handlers (mutate `env.run`, return `'khong_tick'` via `safeHandler`).
- Never touch other mods' code or the game's save. The mod's own data lives in IndexedDB `gia_pha`. One exception
  outside it: `src/core/link.js` sets `source`/`url` of this mod's own record in the game's mod store
  (`tu-tien-mods`) when it has no link, so a copy installed from a file gets the game's update button.
- No inheritance of stats, cultivation, money, techniques or recipes. The heirloom is the only carried item: one
  unit, game-own items only, only for the very next life and only if born into its family.
- A life's chronicle is shown only after it ended (or is marked unfinished).
- Watching cost: O(1) per state change unless the log, kiếp, death or milestone fields changed; persist at most
  every 5 s and on death.
- UI text in Vietnamese, built with the game kit.
- Conventional Commits, with a `Vi: …` line in the body.

## Branches and releases

- `beta` is the default branch and takes every PR. `main` is the release branch: it only takes the
  `beta → main` PR, merged with a merge commit. Neither accepts direct pushes.
- PR titles and commit subjects follow Conventional Commits: `feat:` → minor, `fix:`/other → patch,
  `type!:` or `BREAKING CHANGE` → major. A `Release-As: X.Y.Z` body line pins the version. The `Vi: …` line is
  the Vietnamese changelog text.
- Release flow (same as the Trainer): pushes to beta keep a `chore(release): vX` PR (release/next → beta) open
  (`.github/workflows/release-pr.yml`: `tools/bump_version.mjs auto`, `tools/changelog.mjs` writes `CHANGELOG.md`,
  `CHANGELOG.vi.md`, `docs/releases/vX.md`); once merged, a `Release vX` PR (beta → main) opens; merging it tags vX
  and publishes the GitHub release with `gia_pha.zip` (`publish.yml`). Never bump versions or edit the changelogs
  by hand.
- `publish.yml` also rewrites the `dist` branch (orphan, force-push) with the highest release's `gia_pha.zip`, for
  "Cài từ link" in the game's Mods menu; the game's own "Kiểm bản mới" button then finds updates. The mod has no
  updater of its own.
