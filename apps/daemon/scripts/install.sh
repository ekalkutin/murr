#!/bin/sh
# Installs or updates the Murr daemon. Asks for sudo only when the system needs a change:
#   curl -fsSL https://app.murr.run/install.sh | sh -s -- [<pairing code> [options of "murr pair"]]
# package.sh fills in the @PLACEHOLDERS@, so every release has its own installer.
set -eu

DAEMON_VERSION='@DAEMON_VERSION@'
DAEMON_URL='@DAEMON_URL@'
NODE_VERSION=26.15.1

fail() {
  printf '%s\n' "$*" >&2
  exit 1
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
  if [ "$(id -u)" -eq 0 ]; then "$@"; else sudo "$@"; fi
}

# Node.js needs libatomic, its archive needs xz. A clean Ubuntu may have neither.
install_packages() {
  ! dpkg -s libatomic1 xz-utils > /dev/null 2>&1 || return 0

  echo 'Installing libatomic1 and xz-utils'
  as_root apt-get update -qq
  as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq libatomic1 xz-utils > /dev/null
}

# Without it the service runs only while the user is logged in. That is still useful when sudo is
# not available: "murr service install" warns about it.
enable_linger() {
  user=$(id -un)
  [ "$(loginctl show-user "$user" --property=Linger --value 2> /dev/null)" != yes ] || return 0

  echo 'Letting Murr run without login'
  as_root loginctl enable-linger "$user" || true
}

download() {
  url=$1 file=$2

  curl -fL --retry 3 --progress-bar -o "$file" "$url" || fail "Could not download $url"
}

# Files get their final names only when complete, so an existing one can be trusted.
install_node() {
  [ ! -x "$node" ] || return 0

  echo "Downloading Node.js $NODE_VERSION"
  name="node-v$NODE_VERSION-linux-$arch"
  download "https://nodejs.org/dist/v$NODE_VERSION/$name.tar.xz" "$tmp/node.tar.xz"
  tar -xf "$tmp/node.tar.xz" -C "$tmp" "$name/bin/node"
  mkdir -p "$(dirname "$node")"
  mv "$tmp/$name/bin/node" "$node"
}

install_daemon() {
  [ ! -f "$daemon" ] || return 0

  echo "Downloading Murr $DAEMON_VERSION"
  download "$DAEMON_URL" "$tmp/murr.mjs"
  mkdir -p "$(dirname "$daemon")"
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
  node=$root/node/$NODE_VERSION/node
  daemon=$root/daemon/$DAEMON_VERSION/murr.mjs

  mkdir -p "$root"
  tmp=$(mktemp -d "$root/.install.XXXXXX")
  trap 'rm -rf "$tmp"' EXIT
  trap 'exit 1' HUP INT TERM

  install_packages
  enable_linger
  install_node
  install_daemon
  install_command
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
