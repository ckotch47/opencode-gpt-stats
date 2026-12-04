#!/usr/bin/env bash
#
# Install or update opencode-gpt-stats for the current user.
#
#   ./install.sh                 install or update in ~/.config/opencode/plugins
#   ./install.sh --uninstall     remove it again
#   ./install.sh --dir <path>    use another plugins directory
#
# The script uses HTTPS, so it also works on a fresh machine without an SSH key.

set -euo pipefail

REPO_URL="${OPENCODE_GPT_STATS_REPO:-https://github.com/ckotch47/opencode-gpt-stats.git}"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
PLUGINS_DIR="$CONFIG_DIR/plugins"
TARGET="$PLUGINS_DIR/opencode-gpt-stats"
UNINSTALL=0
YES=0

while [ $# -gt 0 ]; do
  case "$1" in
    --uninstall) UNINSTALL=1; shift ;;
    --yes|-y) YES=1; shift ;;
    --dir)
      [ $# -ge 2 ] || { echo "install.sh: --dir needs a path" >&2; exit 2; }
      PLUGINS_DIR="$2"
      TARGET="$PLUGINS_DIR/opencode-gpt-stats"
      shift 2
      ;;
    --repo)
      [ $# -ge 2 ] || { echo "install.sh: --repo needs a URL" >&2; exit 2; }
      REPO_URL="$2"
      shift 2
      ;;
    -h|--help)
      sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "install.sh: unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

if [ "$UNINSTALL" = 1 ]; then
  if [ ! -e "$TARGET" ]; then
    echo "Nothing to remove: $TARGET"
    exit 0
  fi
  if [ "$YES" != 1 ]; then
    printf 'Remove %s? [y/N] ' "$TARGET"
    read -r answer
    case "$answer" in
      y|Y|yes|YES) ;;
      *) echo "Cancelled."; exit 0 ;;
    esac
  fi
  rm -rf "$TARGET"
  echo "Removed $TARGET"
  echo "Reload plugins in OpenCode Desktop (Settings > Extensions > Plugins)."
  exit 0
fi

command -v git >/dev/null 2>&1 || {
  echo "install.sh: git is required (https://git-scm.com/downloads)" >&2
  exit 1
}

if [ -d "$TARGET/.git" ]; then
  echo "Updating $TARGET"
  git -C "$TARGET" pull --ff-only
elif [ -e "$TARGET" ]; then
  echo "install.sh: $TARGET exists but is not a git checkout." >&2
  echo "Move it away first, then run this script again." >&2
  exit 1
else
  echo "Cloning into $TARGET"
  mkdir -p "$PLUGINS_DIR"
  git clone --depth 1 "$REPO_URL" "$TARGET"
fi

for file in gui-experimental.cjs package.json; do
  [ -f "$TARGET/$file" ] || {
    echo "install.sh: $TARGET/$file is missing, the checkout is incomplete" >&2
    exit 1
  }
done

cat <<EOF

Installed: $TARGET
Plugin id: opencode-gpt-stats (taken from package.json, the folder name does not matter)

Next:
  1. Open OpenCode Desktop.
  2. Settings > Extensions > Plugins > opencode-gpt-stats > Reload
     (or just restart Desktop).
  3. Make sure Codex is signed in on this machine: ~/.codex/auth.json
     (set CODEX_HOME if Codex uses another directory).

The limits pill appears above the composer. Use /quota for details and to
choose where the limits are shown.
EOF
