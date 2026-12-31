#!/usr/bin/env bash
# Checks that every update manifest matches the installers next to it.
# Usage: verify-release.sh <directory> <version>. Requires yq 4.
set -euo pipefail

cd "$1"
readonly VERSION=$2

fail() {
  echo "$manifest: $1" >&2
  exit 1
}

verify_manifest() {
  local manifest=$1 installer=$2
  [[ -f "$manifest" ]] || fail 'missing'

  local version
  version=$(yq '.version' "$manifest")
  [[ "$version" == "$VERSION" ]] || fail "version is $version, expected $VERSION"

  local files file size sha512 found=
  files=$(yq '.files[] | [.url, .size, .sha512] | @tsv' "$manifest")
  while IFS=$'\t' read -r file size sha512; do
    [[ -f "$file" ]] || fail "$file is missing"
    [[ "$(stat --format=%s "$file")" == "$size" ]] || fail "$file has a wrong size"
    [[ "$(openssl dgst -sha512 -binary "$file" | base64 -w0)" == "$sha512" ]] ||
      fail "$file has a wrong checksum"
    if [[ "$file" == "$installer" ]]; then found=1; fi
  done <<< "$files"
  [[ -n "$found" ]] || fail "$installer is not listed"
  echo "$manifest: OK"
}

verify_manifest latest.yml "Murr-Setup-$VERSION-x64.exe"
verify_manifest latest-arm64.yml "Murr-Setup-$VERSION-arm64.exe"
verify_manifest latest-linux.yml "Murr-$VERSION.AppImage"
verify_manifest latest-linux-arm64.yml "Murr-$VERSION-arm64.AppImage"

for arch in x64 arm64; do
  manifest="Murr-Setup-$VERSION-$arch.exe.blockmap"
  [[ -f "$manifest" ]] || fail 'missing'
done
