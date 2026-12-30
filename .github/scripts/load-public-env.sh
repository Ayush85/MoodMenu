#!/usr/bin/env bash
# Turns the MENUOR_PUBLIC_ENV secret (the NEXT_PUBLIC_* lines of the server's
# .env) into build settings for the next steps. These values are compiled into
# the browser code, so an image built without them loses push notifications
# without any error. That is why a missing one stops the build here.
#
# Pull requests use made-up values: their image is tested, never deployed.
set -euo pipefail

names=$(grep -oE '^ARG NEXT_PUBLIC_[A-Z0-9_]+' Dockerfile | cut -d' ' -f2)

if [ "$PUBLISH" != "true" ]; then
  for name in $names; do echo "$name=ci-$name" >> "$GITHUB_ENV"; done
  exit 0
fi

fail() { echo "::error::$1"; exit 1; }

[ -n "${MENUOR_PUBLIC_ENV:-}" ] || fail "Add the repository secret MENUOR_PUBLIC_ENV: the NEXT_PUBLIC_ lines from the server's .env."

declare -A values
while IFS= read -r line || [ -n "$line" ]; do
  line=${line%$'\r'}
  [[ $line =~ ^[[:space:]]*(#.*)?$ ]] && continue
  # Never print the line itself: it may be something pasted by mistake.
  [[ $line =~ ^(NEXT_PUBLIC_[A-Z0-9_]+)=(.*)$ ]] || fail "MENUOR_PUBLIC_ENV may only hold NEXT_PUBLIC_ lines. Remove everything else from it."
  name=${BASH_REMATCH[1]} value=${BASH_REMATCH[2]}
  [[ $value =~ ^\"(.*)\"[[:space:]]*$ || $value =~ ^\'(.*)\'[[:space:]]*$ ]] && value=${BASH_REMATCH[1]}
  [[ $value =~ ^[A-Za-z0-9._:/@+=~-]*$ ]] || fail "$name has unexpected characters."
  values[$name]=$value
done <<< "$MENUOR_PUBLIC_ENV"

for name in $names; do
  value=${values[$name]:-}
  if [ -n "$value" ]; then
    echo "::add-mask::$value"
  elif [ "$name" = NEXT_PUBLIC_SENTRY_DSN ]; then
    echo "::warning::$name is empty, so browser errors won't be reported to Sentry."
  else
    fail "$name is missing from MENUOR_PUBLIC_ENV. Push notifications would stop working."
  fi
  echo "$name=$value" >> "$GITHUB_ENV"
done
