#!/usr/bin/env bash
set -euo pipefail

readonly NODE_VERSION=26.15.1
readonly PNPM_VERSION=12.31.0
readonly OUTPUT_DIR=apps/desktop/build

cd "$(git rev-parse --show-toplevel)"
# cmd.exe can read TEMP without starting a PowerShell session.
windows_temp=$(cmd.exe /d /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')
build_root="$(wslpath -u "${windows_temp:?Missing Windows TEMP}")/MurrBuild"
readonly build_root
readonly workspace="$build_root/workspace"
readonly tools_dir="$build_root/tools"

# Windows handles long paths and the junctions pnpm creates in node_modules.
remove_build_dir() {
  [[ -d "$build_root/$1" ]] || return 0
  (cd "$build_root" && cmd.exe /d /c rmdir /s /q "$1")
}

prepare_workspace() {
  mkdir -p "$tools_dir"
  exec 9>"$build_root/build.lock"
  if ! flock -n 9; then
    echo 'A Windows build is already running.' >&2
    exit 1
  fi

  # Discard any workspace left by an interrupted build.
  remove_build_dir workspace
  trap 'remove_build_dir workspace' EXIT

  local cached_lockfile="$build_root/pnpm-lock.yaml"
  if [[ -f "$cached_lockfile" ]] && ! cmp -s pnpm-lock.yaml "$cached_lockfile"; then
    remove_build_dir cache
    remove_build_dir pnpm-store
  fi

  mkdir -p "$workspace/tmp" "$build_root/cache"
  cp pnpm-lock.yaml "$cached_lockfile"
}

ensure_tool() {
  local name=$1 package=$2 version=$3 member=$4
  local exe="$tools_dir/$name.exe"
  local version_file="$tools_dir/$name.version"

  if [[ -s "$exe" && -f "$version_file" && $(<"$version_file") == "$version" ]]; then
    return
  fi

  local url="https://registry.npmjs.org/$package/-/${package##*/}-$version.tgz"
  echo "Downloading $name $version for Windows x64"
  curl -fsSL --retry 3 "$url" | tar -xzC "$workspace/tmp" "$member"
  mv -f "$workspace/tmp/$member" "$exe"
  echo "$version" > "$version_file"
}

copy_sources() {
  # Include untracked sources, skipping ignored files and local deletions.
  git ls-files -z --cached --others --exclude-standard -- \
    apps libs package.json nx.json pnpm-lock.yaml pnpm-workspace.yaml |
    while IFS= read -r -d '' file; do
      if [[ -f "$file" ]]; then printf '%s\0' "$file"; fi
    done |
    tar --null -T - -cf - |
    tar -C "$workspace" -xf -
}

build_installer() (
  cd "$workspace"
  # PowerShell creates policy test files before running the command.
  export TEMP="$workspace/tmp" TMP="$workspace/tmp"
  export WSLENV="TEMP/pw:TMP/pw${WSLENV:+:$WSLENV}"

  # shellcheck disable=SC2016 # PowerShell expands these variables.
  powershell.exe -NoProfile -NonInteractive -Command '
    $ErrorActionPreference = "Stop"
    $root = Split-Path $PWD.Path

    # Redirect tool state only for this process and its children.
    $env:Path = "$root\tools;$env:Path"
    $env:USERPROFILE = $env:HOME = "$root\cache"
    $env:LOCALAPPDATA = $env:APPDATA = "$root\cache"
    $env:PNPM_HOME = "$root\cache\pnpm"
    $env:ELECTRON_BUILDER_CACHE = "$root\cache\electron-builder"
    $env:NODE_REPL_HISTORY = "$PWD\tmp\.node_repl_history"
    $env:NX_DAEMON = "false"
    $env:HUSKY = "0"

    pnpm install --frozen-lockfile --store-dir "$root\pnpm-store"
    if ($LASTEXITCODE) { exit $LASTEXITCODE }

    pnpm nx make "@murr/desktop" --output-style=stream
    exit $LASTEXITCODE
  '
)

prepare_workspace
ensure_tool node node-win-x64 "$NODE_VERSION" package/bin/node.exe
ensure_tool pnpm @pnpm/exe.win32-x64 "$PNPM_VERSION" package/pnpm.exe
copy_sources
build_installer

mkdir -p "$OUTPUT_DIR"
cp -v "$workspace/$OUTPUT_DIR"/Murr-Setup-*-x64.exe "$OUTPUT_DIR/"
