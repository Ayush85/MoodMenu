#!/usr/bin/env bash
# Starts an image the way the server does (migrations, seed step, app) against
# an empty Postgres, and checks that it answers.
set -euo pipefail

image=$1
net=menuor-smoke

cleanup() {
  docker rm -f menuor-smoke-app menuor-smoke-db >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup
fail() { echo "::error::$1"; docker logs --tail 60 menuor-smoke-app 2>&1 || true; exit 1; }

docker network create "$net" >/dev/null
docker run -d --name menuor-smoke-db --network "$net" \
  -e POSTGRES_USER=menuor -e POSTGRES_PASSWORD=smoke -e POSTGRES_DB=menuor \
  postgres:16-alpine >/dev/null
for _ in $(seq 30); do
  docker exec menuor-smoke-db pg_isready -q -h 127.0.0.1 -U menuor && break
  sleep 1
done

docker run -d --name menuor-smoke-app --network "$net" -p 127.0.0.1:3930:3030 \
  -e DATABASE_URL=postgresql://menuor:smoke@menuor-smoke-db:5432/menuor \
  -e NEXTAUTH_SECRET=smoke-test-only-secret-smoke-test-only \
  -e NEXTAUTH_URL=http://localhost:3930 \
  "$image" >/dev/null

for _ in $(seq 60); do
  curl -fs http://127.0.0.1:3930/api/health && break
  [ "$(docker inspect -f '{{.State.Running}}' menuor-smoke-app)" = true ] || fail "The app stopped while starting."
  sleep 1
done
echo
curl -fs http://127.0.0.1:3930/api/health >/dev/null || fail "The health check never answered."

expected=$(find prisma/migrations -mindepth 1 -maxdepth 1 -type d | wc -l)
applied=$(docker exec menuor-smoke-db psql -U menuor -d menuor -tAc \
  'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL')
[ "$applied" -eq "$expected" ] || fail "$applied of $expected migrations were applied."

for path in / /login; do
  curl -fsL -o /dev/null "http://127.0.0.1:3930$path" || fail "$path did not open."
done

# The browser settings must really be inside the browser code.
for name in $(grep -oE '^ARG NEXT_PUBLIC_[A-Z0-9_]+' Dockerfile | cut -d' ' -f2); do
  value=${!name:-}
  [ -z "$value" ] || docker exec menuor-smoke-app grep -rqF -- "$value" .next/static ||
    fail "$name is not in the browser code."
done

if docker exec menuor-smoke-app sh -c 'ls -A /app | grep -E "^\.env"'; then
  fail "An .env file ended up in the image."
fi

docker logs menuor-smoke-app 2>&1 | tail -20
echo "Image works: $applied migrations applied, health check and pages answer."
