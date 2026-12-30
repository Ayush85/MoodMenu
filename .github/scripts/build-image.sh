#!/usr/bin/env bash
# Builds the production image as menuor-app:ci, reusing the layers of the last
# published build, so unchanged ones stay identical and the server skips them.
set -euo pipefail

cache="ghcr.io/${GITHUB_REPOSITORY,,}:buildcache"

args=(--load --tag menuor-app:ci --provenance=false
  --cache-from "type=registry,ref=$cache"
  --label "org.opencontainers.image.source=$GITHUB_SERVER_URL/$GITHUB_REPOSITORY"
  --label "org.opencontainers.image.revision=$GITHUB_SHA")

if [ "$PUBLISH" = "true" ]; then
  args+=(--cache-to "type=registry,ref=$cache,mode=max,image-manifest=true,oci-mediatypes=true")
fi

# Without "=value", buildx reads each value from the environment, so none of
# them shows up in this command.
for name in $(grep -oE '^ARG NEXT_PUBLIC_[A-Z0-9_]+' Dockerfile | cut -d' ' -f2); do
  args+=(--build-arg "$name")
done

docker buildx create --use --driver docker-container
docker buildx build "${args[@]}" .
docker image ls menuor-app:ci
