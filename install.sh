#!/bin/bash
#
# Installs the extensions in this repo into Raycast. Pass folder names to
# install only those.
set -euo pipefail

cd "$(dirname "$0")"

extensions=("$@")
if [[ ${#extensions[@]} -eq 0 ]]; then
  for manifest in */package.json; do
    extensions+=("${manifest%/package.json}")
  done
fi

for extension in "${extensions[@]}"; do
  echo "==> Installing $extension"
  (
    cd "$extension"
    pnpm install --frozen-lockfile

    # Only development mode adds a new extension to Raycast, so start it and
    # stop it after the first build
    log="$(mktemp)"
    ./node_modules/.bin/ray develop >"$log" 2>&1 &
    pid=$!
    for _ in {1..60}; do
      grep -q "built extension successfully" "$log" && break
      kill -0 "$pid" 2>/dev/null || break
      sleep 1
    done
    sleep 2
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
    if ! grep -q "built extension successfully" "$log"; then
      cat "$log" >&2
      exit 1
    fi
    rm -f "$log"

    ./node_modules/.bin/ray build
  )
done
