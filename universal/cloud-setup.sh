#!/usr/bin/env bash
# Setup script for Claude Code cloud environments. Installs mise, then the tools
# that each cloned repo of mine pins in its own mise config. The README says how
# an environment runs it.
#
# `mise trust` lets a repo's config run commands, so other people's repos are
# skipped. A repo that needs more than mise tools (`bun install`, `uv sync`) runs
# it from a `postinstall` hook in its mise config.
#
# It runs in the directory that holds the clones. A failing setup script stops
# the session from starting, so problems are only reported.
set -uo pipefail

owner="Gelio"
bin="$HOME/.local/bin"
shims="$HOME/.local/share/mise/shims"
mkdir -p "$bin"
export PATH="$bin:$PATH"

# The release and hash that bootstrap.sh pins
function install_mise {
  local bootstrap version sha download
  bootstrap="$(curl -fsSL --retry 3 "https://raw.githubusercontent.com/$owner/dotfiles/main/universal/bootstrap.sh")" || return 1
  version="$(sed -nE 's/^mise_version="([^"]+)"$/\1/p' <<<"$bootstrap")"
  sha="$(sed -nE 's/^ *linux-x64\) expected_sha=([0-9a-f]{64}) ;;$/\1/p' <<<"$bootstrap")"
  [[ -n "$version" && -n "$sha" ]] || return 1

  download="$(mktemp)"
  curl -fsSL --retry 3 -o "$download" \
    "https://github.com/jdx/mise/releases/download/v$version/mise-v$version-linux-x64" &&
    sha256sum --check --status <<<"$sha  $download" &&
    install -m 755 "$download" "$bin/mise"
  local status=$?
  rm -f "$download"
  return "$status"
}

function is_mine {
  local url
  url="$(git -C "$1" remote get-url origin 2>/dev/null)" || return 1
  [[ "$url" == "https://github.com/$owner/"* || "$url" == "git@github.com:$owner/"* ]]
}

if ! command -v mise >/dev/null && ! install_mise; then
  echo "> Could not install mise, so no repo's tools were installed" >&2
  exit 0
fi

for repo in */; do
  repo="${repo%/}"
  [[ -e "$repo/.git" ]] || continue
  if ! is_mine "$repo"; then
    echo "> $repo: not a $owner repo, skipped"
    continue
  fi
  configs=()
  for config in "$repo"/{mise,.mise}.toml; do
    [[ -f "$config" ]] && configs+=("$config")
  done
  ((${#configs[@]})) || continue
  echo "> $repo: installing its mise tools"
  for config in "${configs[@]}"; do
    mise trust --quiet "$config"
  done
  (cd "$repo" && mise install --yes) || echo "> $repo: mise install failed" >&2
done

# Sessions don't activate mise, but ~/.local/bin is on their PATH. A shim there
# runs the version that the current repo pins. Commands the image already has
# (python3, ruff) stay as they are: a shim fails in a repo whose mise config
# isn't trusted. `mise run` and `mise exec` use the pinned version of those too.
mise reshim
for shim in "$shims"/*; do
  [[ -e "$shim" ]] || continue
  name="$(basename "$shim")"
  command -v "$name" >/dev/null || ln -s "$(readlink -f "$shim")" "$bin/$name"
done
exit 0
