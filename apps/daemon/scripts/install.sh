#!/bin/sh
# Installs or updates the Murr daemon. Asks for sudo only when the system needs a change:
#   curl -fsSL https://app.murr.run/install.sh | sh -s -- [<pairing code> [options of "murr pair"]]
# package.sh fills in the @PLACEHOLDERS@, so every release has its own installer.
# "murr update" runs this script too and reads DAEMON_VERSION from it.
set -eu

DAEMON_VERSION='@DAEMON_VERSION@'
DAEMON_URL='@DAEMON_URL@'
WEBRTC_URL='@WEBRTC_URL@'
NODE_VERSION=26.15.1

fail() {
  clear_progress
  printf '%s\n' "$*" >&2
  exit 1
}

draw_progress() {
  [ -t 2 ] || return 0

  filled=$(($1 * 30 / 100))
  bar=$(printf "%${filled}s" '' | tr ' ' '#')
  printf '\rInstalling Murr [%-30s] %3d%%' "$bar" "$1" >&2
}

clear_progress() {
  [ ! -t 2 ] || printf '\r\033[K' >&2
}

detect_platform() {
  command -v apt-get > /dev/null || fail 'Murr can be installed only on Ubuntu and WSL for now.'

  case $(uname -m) in
    x86_64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) fail "Murr does not support $(uname -m) processors. It needs x64 or arm64." ;;
  esac
}

require_systemd() {
  if [ ! -d /run/systemd/system ]; then
    grep -qi microsoft /proc/sys/kernel/osrelease ||
      fail 'Murr needs systemd to keep this machine online, but it is not running here.'

    fail 'Murr needs systemd, and it is turned off in this WSL distribution. To turn it on:

  1. Add these lines to /etc/wsl.conf, for example with "sudo nano /etc/wsl.conf":

       [boot]
       systemd=true

  2. Run "wsl --shutdown" in PowerShell. It stops everything that runs in WSL.
  3. Open WSL and run the installer again. Get a new code if 10 minutes have passed.'
  fi

  systemctl --user show-environment > /dev/null 2>&1 ||
    fail 'Could not reach systemd of this user. Log in as the user who will run the agents and try again without sudo.'
}

as_root() {
  if [ "$(id -u)" -eq 0 ]; then
    "$@"
  else
    sudo -p 'Murr needs the password of %p to set up the system: ' "$@"
  fi
}

# Shows the output only if the command fails.
quietly() {
  "$@" > "$tmp/output" 2>&1 || fail "$(cat "$tmp/output")"
}

# Node.js needs libatomic, its archive needs xz. A clean Ubuntu may have neither.
install_packages() {
  ! dpkg -s libatomic1 xz-utils > /dev/null 2>&1 || return 0

  quietly as_root apt-get update -qq
  quietly as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libatomic1 xz-utils
}

# Without it the service runs only while the user is logged in. That is still useful when sudo is
# not available: "murr service install" warns about it.
enable_linger() {
  user=$(id -un)
  [ "$(loginctl show-user "$user" --property=Linger --value 2> /dev/null)" != yes ] || return 0

  as_root loginctl enable-linger "$user" || true
}

# Moves the bar from one percent to another while curl fills the file.
watch_download() {
  file=$1 from=$2 to=$3

  while sleep 0.1 && [ -d "$tmp" ]; do
    total=$(tr -d '\r' 2> /dev/null < "$file.headers" |
      awk 'tolower($1) == "content-length:" { total = $2 } END { print total + 0 }')
    size=$(stat -c %s "$file" 2> /dev/null) || continue
    [ "$total" -ge "$size" ] && [ "$total" -gt 0 ] || continue

    draw_progress $((from + (to - from) * size / total))
  done
}

download() {
  url=$1 file=$2 from=$3 to=$4

  draw_progress "$from"
  watch_download "$file" "$from" "$to" &
  watcher=$!
  curl -fsSL --retry 3 -D "$file.headers" -o "$file" "$url" 2> "$tmp/output" && downloaded=yes || downloaded=no
  kill "$watcher" 2> /dev/null || true
  wait "$watcher" 2> /dev/null || true

  [ "$downloaded" = yes ] || fail "Could not download $url
$(cat "$tmp/output")"
  draw_progress "$to"
}

# Prints the path of the installed Node.js if Murr can use it.
find_installed_node() {
  node -p 'parseInt(process.versions.node) >= parseInt(process.argv[1]) ? process.execPath : ""' \
    "$NODE_VERSION" 2> /dev/null || true
}

# Files get their final names only when complete, so an existing one can be trusted.
install_node() {
  [ ! -x "$node" ] || return 0

  echo "Murr needs Node.js ${NODE_VERSION%%.*} or newer. Downloading it."
  install_packages
  name="node-v$NODE_VERSION-linux-$arch"
  download "https://nodejs.org/dist/v$NODE_VERSION/$name.tar.xz" "$tmp/node.tar.xz" 0 80
  percent=80
  tar -xf "$tmp/node.tar.xz" -C "$tmp" "$name/bin/node"
  mkdir -p "$(dirname "$node")"
  mv "$tmp/$name/bin/node" "$node"
}

install_daemon() {
  [ ! -f "$daemon" ] || return 0

  download "$WEBRTC_URL-$arch.tar.gz" "$tmp/webrtc.tar.gz" "$percent" $(((percent + 100) / 2))
  download "$DAEMON_URL" "$tmp/murr.mjs" $(((percent + 100) / 2)) 100
  mkdir -p "$tmp/webrtc" "$(dirname "$daemon")/webrtc"
  tar -xzf "$tmp/webrtc.tar.gz" -C "$tmp/webrtc"
  mv -f "$tmp"/webrtc/* "$(dirname "$daemon")/webrtc"
  # The last one: its presence means that the whole version is here.
  mv "$tmp/murr.mjs" "$daemon"
}

install_command() {
  cat > "$tmp/murr" << EOF
#!/bin/sh
exec "$node" "$daemon" "\$@"
EOF
  chmod +x "$tmp/murr"
  mkdir -p "$bin"
  mv -f "$tmp/murr" "$bin/murr"
}

is_paired() {
  [ -f "${MURR_HOME:-$HOME/.murr}/machine.json" ]
}

has_service() {
  systemctl --user cat murr.service > /dev/null 2>&1
}

remove_old_versions() {
  for directory in "$root"/node/* "$root"/daemon/*; do
    case $directory in
      "$(dirname "$node")" | "$(dirname "$daemon")") ;;
      *) rm -rf "$directory" ;;
    esac
  done
}

main() {
  detect_platform
  require_systemd

  root=${XDG_DATA_HOME:-$HOME/.local/share}/murr
  bin=$HOME/.local/bin
  percent=0
  node=$(find_installed_node)
  # An update from the daemon finds the one downloaded here before, which may be outdated.
  case $node in "$root"/*) node= ;; esac
  if [ -n "$node" ]; then
    echo "Found Node.js $("$node" --version)."
  else
    node=$root/node/$NODE_VERSION/node
  fi
  daemon=$root/daemon/$DAEMON_VERSION/murr.mjs

  mkdir -p "$root"
  tmp=$(mktemp -d "$root/.install.XXXXXX")
  trap 'rm -rf "$tmp"' EXIT
  trap 'exit 1' HUP INT TERM

  enable_linger
  install_node
  install_daemon
  install_command
  clear_progress
  echo "Murr $DAEMON_VERSION is installed."

  # An already paired machine still needs its service installed or updated.
  if [ $# -gt 0 ]; then "$bin/murr" pair "$@" > /dev/null || is_paired || exit 1; fi

  # The service runs the exact version it was installed with.
  if is_paired && { [ $# -gt 0 ] || has_service; }; then
    "$bin/murr" service install
    remove_old_versions
  else
    echo 'To connect this machine, run "murr pair <code>" and then "murr service install".'
    # The service of an unpaired machine still refers to the old version.
    has_service || remove_old_versions
  fi

  case ":$PATH:" in
    *":$bin:"*) ;;
    *) echo "The murr command is in $bin. If your shell does not find it, log in again or add this directory to PATH." ;;
  esac
}

# On the last line, so that a partly downloaded script does nothing.
main "$@"
