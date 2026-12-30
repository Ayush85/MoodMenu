#!/bin/sh
set -eu

# Puts a version of Menuor live on the server without building anything there.
# GitHub builds the image for every commit on main (.github/workflows/ci.yml);
# this downloads the one for the commit that is checked out here, backs up the
# database, and restarts the app on it. If the new version doesn't become
# healthy, the one that was running before is started again.
#
#   git pull --ff-only && ./scripts/deploy-vps.sh   # newest version
#   ./scripts/deploy-vps.sh --back                  # version before this one
#
# Going back changes the app only. Migrations that already ran stay in place.

cd "$(dirname "$0")/.."

REGISTRY="${MENUOR_REGISTRY:-ghcr.io/ayush85/moodmenu}"
CURRENT=menuor-app:current   # the name docker-compose.yml runs
PREVIOUS=menuor-app:previous # the version before it, kept for --back
MIN_FREE_MB=2500

stop() { echo "$1" >&2; exit 1; }
image_id() { docker image inspect -f '{{.Id}}' "$1" 2>/dev/null || true; }
start_app() { docker compose up -d --no-build --no-deps --pull never --wait --wait-timeout 180 app; }

docker compose config -q
RUNNING=$(docker inspect -f '{{.Image}}' menuor-app 2>/dev/null || true)

if [ "${1:-}" = "--back" ]; then
  TARGET=$(image_id "$PREVIOUS")
  [ -n "$TARGET" ] || stop "There is no earlier version stored on this server."
  [ "$TARGET" != "$RUNNING" ] || stop "The earlier version is already running."
  REF=
elif [ $# -gt 0 ]; then
  stop "Usage: $0 [--back]"
else
  COMMIT=$(git rev-parse HEAD)
  REF="$REGISTRY:$COMMIT"
  FREE_MB=$(df -Pm "$(docker info -f '{{.DockerRootDir}}')" | awk 'NR==2 {print $4}')
  [ "$FREE_MB" -ge "$MIN_FREE_MB" ] || stop "Only $FREE_MB MB of disk is free, and the download needs up to $MIN_FREE_MB MB. Nothing was changed."

  echo "Downloading $REF ..."
  docker pull "$REF" || stop "That version isn't available. Check that the CI run for commit $COMMIT is on main and finished: https://github.com/Ayush85/MoodMenu/actions. Nothing was changed."
  TARGET=$(image_id "$REF")
  ./scripts/backup-db-vps.sh
fi

OLD_PREVIOUS=$(image_id "$PREVIOUS")
if [ -n "$RUNNING" ] && [ "$RUNNING" != "$TARGET" ]; then
  docker tag "$RUNNING" "$PREVIOUS"
fi
docker tag "$TARGET" "$CURRENT"
# $CURRENT now holds the image; the long registry name isn't needed any more.
[ -z "$REF" ] || docker rmi "$REF" >/dev/null

echo "Starting the app ..."
if ! start_app; then
  echo "The new version did not become healthy. Its last lines:" >&2
  docker logs --tail 40 menuor-app >&2 || true
  [ -n "$RUNNING" ] && [ "$RUNNING" != "$TARGET" ] || stop "There is no other version to go back to."
  echo "Starting the version from before again ..." >&2
  docker tag "$RUNNING" "$CURRENT"
  start_app || stop "The version from before did not start either. Check: docker compose logs app"
  # Keep --back pointing at the version before this one, as it did before.
  [ -z "$OLD_PREVIOUS" ] || docker tag "$OLD_PREVIOUS" "$PREVIOUS"
  [ "$OLD_PREVIOUS" = "$TARGET" ] || docker rmi "$TARGET" >/dev/null 2>&1 || true
  stop "The version from before is running again. The new one is not live."
fi

# Free the space of the version that is now two steps back.
if [ -n "$OLD_PREVIOUS" ] && [ "$OLD_PREVIOUS" != "$(image_id "$PREVIOUS")" ] && [ "$OLD_PREVIOUS" != "$TARGET" ]; then
  docker rmi "$OLD_PREVIOUS" >/dev/null 2>&1 || true
fi

echo "Live: $(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$CURRENT")"
