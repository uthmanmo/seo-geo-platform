#!/bin/sh
# Picks the process for the container. Unknown commands are refused rather than run.
set -eu
cd "${APP_DIR:-/app}"
case "${1:-web}" in
  web) exec pnpm --filter @seo-geo/web exec next start -H "${HOSTNAME:-0.0.0.0}" -p "${PORT:-3000}" ;;
  worker) exec pnpm --filter @seo-geo/worker start ;;
  release) exec pnpm deploy:prepare ;;
  *) echo "unknown command: $1 (use web, worker or release)" >&2; exit 64 ;;
esac
