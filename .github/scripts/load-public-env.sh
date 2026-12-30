#!/usr/bin/env bash
# Reads .github/public.env into build settings for the next steps. The values
# are compiled into the browser code, so an image built without them loses push
# notifications without any error. That is why a missing one stops the build.
set -euo pipefail

file=${1:-.github/public.env}
names=$(grep -oE '^ARG NEXT_PUBLIC_[A-Z0-9_]+' Dockerfile | cut -d' ' -f2)

fail() { echo "::error file=$file::$1"; exit 1; }

declare -A values
while IFS= read -r line || [ -n "$line" ]; do
  line=${line%$'\r'}
  [[ $line =~ ^[[:space:]]*(#.*)?$ ]] && continue
  # Never print the line itself: it may be something added by mistake.
  [[ $line =~ ^(NEXT_PUBLIC_[A-Z0-9_]+)=(.*)$ ]] || fail "This file is public and may only hold NEXT_PUBLIC_ lines. Remove everything else from it."
  name=${BASH_REMATCH[1]} value=${BASH_REMATCH[2]}
  [[ $value =~ ^\"(.*)\"[[:space:]]*$ || $value =~ ^\'(.*)\'[[:space:]]*$ ]] && value=${BASH_REMATCH[1]}
  [[ $value =~ ^[A-Za-z0-9._:/@+=~-]*$ ]] || fail "$name has unexpected characters."
  grep -qx "$name" <<< "$names" || fail "$name is not a build setting in the Dockerfile."
  values[$name]=$value
done < "$file"

for name in $names; do
  value=${values[$name]:-}
  if [ -z "$value" ]; then
    [ "$name" = NEXT_PUBLIC_SENTRY_DSN ] || fail "$name is missing. Push notifications would stop working."
    echo "::warning file=$file::$name is empty, so browser errors won't be reported to Sentry."
  fi
  echo "$name=$value" >> "$GITHUB_ENV"
done
