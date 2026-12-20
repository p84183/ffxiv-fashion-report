/* Entry point for the browser bundle site/faux-solver.js.
 * Added 2026-12-21 for p84183/ffxiv-fashion-report; re-exports the
 * upstream solver API used by site/faux.js. Upstream code is from
 * JoshuaEN/ffxiv-faux-hollows commit ff0918de32043dd623f8f4f919507235d92eac52,
 * licensed under GNU AGPL-3.0. Build with scripts/build_faux_solver.sh.
 */
export { Board } from './src/game/board';
export { TileState, SmartFillTileState, SuggestTileState } from './src/game/types/tile-states';
export { SolveStep } from './src/game/types/solve-state';
export { communityDataByIdentifier } from './src/game/generated-community-data';
