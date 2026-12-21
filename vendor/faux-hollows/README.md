# Vendored upstream: JoshuaEN/ffxiv-faux-hollows

This directory contains the corresponding source for `site/faux-solver.js`,
as required by the GNU Affero General Public License v3 (AGPL-3.0).

- Upstream: https://github.com/JoshuaEN/ffxiv-faux-hollows
  (live site: https://faux.joshuaen.com/)
- Upstream commit: `ff0918de32043dd623f8f4f919507235d92eac52`
  (2025-01-25, "Fix footer about link (#11)")
- Copyright (C) JoshuaEN and contributors. Community placement data
  (`src/game/generated-community-data.ts`) comes from u/Ylandah's
  Community Data Spreadsheet, as credited upstream.
- License: AGPL-3.0; full text in `/LICENSE` at the repository root.
  This program is distributed WITHOUT ANY WARRANTY.

## Contents and modifications

- `src/game/` and `src/helpers.ts`: copied unmodified from the upstream
  commit above (including upstream `*.spec.ts` test files).
- `src/components/icons/` (all icon `.vue` files),
  `src/components/game-board.utils.ts`, `src/components/base-tile.vue`
  and `src/components/game-tile.vue`: copied unmodified from the same
  upstream commit. The tile icons in `site/faux.js` are inline-SVG copies
  of these icons, and its tile-picker popover options port
  `getPickerOptions` from `game-board.utils.ts` (modified 2026-12-21:
  translated to Traditional Chinese, adapted from Vue to vanilla JS).
- `entry.ts`: added 2026-12-21 for this site; re-exports the solver API
  (`Board`, `TileState`, `SmartFillTileState`, `SuggestTileState`,
  `SolveStep`, `communityDataByIdentifier`) used by `site/faux.js`.
- No other modifications to upstream source. The rest of the Traditional Chinese
  interface in `site/faux.js` is this project's own code, also AGPL-3.0.

## Rebuilding the bundle

Run from the repository root:

```sh
scripts/build_faux_solver.sh
```

This bundles `entry.ts` with esbuild (IIFE, global `FauxSolver`,
`community-data-recursive-fast` solver selected via `import.meta.env`
defines) and writes `site/faux-solver.js` with its license header.
