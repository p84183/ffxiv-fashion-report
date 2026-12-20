#!/bin/sh
# Rebuild site/faux-solver.js from the vendored upstream source in
# vendor/faux-hollows/ (JoshuaEN/ffxiv-faux-hollows commit
# ff0918de32043dd623f8f4f919507235d92eac52, AGPL-3.0).
# Modified 2026-12-21: added for p84183/ffxiv-fashion-report.
# Requires esbuild (npx will fetch it if not installed).
set -eu
cd "$(dirname "$0")/../vendor/faux-hollows"
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
npx -y esbuild entry.ts --bundle --format=iife --global-name=FauxSolver \
  --alias:~=. \
  --tsconfig-raw='{"compilerOptions":{"useDefineForClassFields":false}}' \
  --define:import.meta.env.DEV=undefined \
  --define:import.meta.env.SOLVER='"community-data-recursive-fast"' \
  --define:import.meta.env.MODE='"production"' \
  --outfile="$tmp"
{
  cat <<'HEADER'
/* Faux Hollows solver core — adapted from JoshuaEN/ffxiv-faux-hollows
 * (https://github.com/JoshuaEN/ffxiv-faux-hollows, https://faux.joshuaen.com/),
 * upstream commit ff0918de32043dd623f8f4f919507235d92eac52,
 * community placement data from u/Ylandah's Community Data Spreadsheet.
 * Copyright (C) JoshuaEN and contributors. Licensed under GNU AGPL-3.0;
 * see LICENSE in https://github.com/p84183/ffxiv-fashion-report .
 * Modified 2026-12-21: bundled from the vendored upstream source in
 * vendor/faux-hollows/ (src/game/ + src/helpers.ts, community-data-
 * recursive-fast solver) with esbuild via scripts/build_faux_solver.sh;
 * interface in site/faux.js. This program is distributed WITHOUT ANY
 * WARRANTY; see the GNU Affero General Public License for details.
 */
HEADER
  cat "$tmp"
} > ../../site/faux-solver.js
echo "Wrote site/faux-solver.js"
