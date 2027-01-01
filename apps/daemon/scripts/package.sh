#!/usr/bin/env bash
# Puts the release files of the daemon into build/release.
# Usage: package.sh <version> [URL of the directory the files will be served from]
set -euo pipefail

cd "$(dirname "$0")/.."
readonly VERSION=$1
readonly BASE_URL=${2:-https://github.com/ekalkutin/murr/releases/download/v$VERSION}
readonly DAEMON=murr-daemon-$VERSION.mjs
readonly OUTPUT=build/release

MURR_VERSION=$VERSION pnpm build

mkdir -p "$OUTPUT"
cp build/murr.js "$OUTPUT/$DAEMON"
sed \
  -e "s|@DAEMON_VERSION@|$VERSION|" \
  -e "s|@DAEMON_URL@|$BASE_URL/$DAEMON|" \
  scripts/install.sh > "$OUTPUT/install.sh"
