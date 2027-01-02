#!/usr/bin/env bash
# Puts the release files of the daemon into build/release.
# Usage: package.sh <version> [URL of the directory the files will be served from]
set -euo pipefail

cd "$(dirname "$0")/.."
readonly VERSION=$1
readonly BASE_URL=${2:-https://github.com/ekalkutin/murr/releases/download/v$VERSION}
readonly DAEMON=murr-daemon-$VERSION.mjs
readonly WEBRTC=murr-webrtc-$VERSION-linux
readonly OUTPUT=build/release

MURR_VERSION=$VERSION pnpm build

mkdir -p "$OUTPUT"
cp build/murr.js "$OUTPUT/$DAEMON"

# WebRTC is native code, so it cannot be a part of the program file.
temporary=$(mktemp -d)
trap 'rm -rf "$temporary"' EXIT
node scripts/download-webrtc.ts "$temporary"
for arch in x64 arm64; do
  contents=$temporary/$arch
  mkdir "$contents"
  tar -xzf "$temporary/linux-$arch.tgz" -C "$contents" --strip-components=1 package/node_datachannel.node
  cp node_modules/node-datachannel/LICENSE "$contents/LICENSE"
  cp scripts/webrtc-notices.txt "$contents/NOTICES.txt"
  tar -czf "$OUTPUT/$WEBRTC-$arch.tar.gz" -C "$contents" node_datachannel.node LICENSE NOTICES.txt
done

sed \
  -e "s|@DAEMON_VERSION@|$VERSION|" \
  -e "s|@DAEMON_URL@|$BASE_URL/$DAEMON|" \
  -e "s|@WEBRTC_URL@|$BASE_URL/$WEBRTC|" \
  scripts/install.sh > "$OUTPUT/install.sh"
