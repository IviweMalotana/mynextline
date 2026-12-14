#!/bin/sh
# Production container start: apply the schema, seed the demo (idempotent), then
# run Next.js on the platform's PORT.
set -eu

PORT="${PORT:-3000}"

echo "[whatsmynextline] node=$(node -v) cwd=$(pwd)"
echo "[whatsmynextline] NODE_ENV=${NODE_ENV:-<unset>} PORT=${PORT} APP_URL=${APP_URL:-<unset>}"
echo "[whatsmynextline] DATABASE_URL set: $([ -n "${DATABASE_URL:-}" ] && echo yes || echo NO)"

echo "[whatsmynextline] applying database schema (prisma db push)..."
npx prisma db push

if [ "${SEED_DEMO:-true}" = "true" ]; then
  echo "[whatsmynextline] ensuring the demo workspace exists..."
  npx --no-install tsx prisma/seed.ts || echo "[whatsmynextline] demo seed skipped (non-fatal)"
fi

echo "[whatsmynextline] launching next start on 0.0.0.0:${PORT}..."
exec node_modules/.bin/next start -H 0.0.0.0 -p "${PORT}"
