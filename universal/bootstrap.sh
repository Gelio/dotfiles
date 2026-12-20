#!/usr/bin/env bash
set -euo pipefail

# Sets up mise-managed tools and their dotfiles on this machine.
# Extra arguments are passed to `mise bootstrap`, e.g. --dry-run or
# --only dotfiles. It runs from $HOME, so give any paths in them as absolute.
universal_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &>/dev/null && pwd)"
config_dir="$universal_dir/mise/config"
mise_link="$HOME/.config/mise"

# Run from outside the repo, so mise doesn't read its root mise.toml: that
# config isn't trusted on a new machine, and its lint tools aren't meant for
# every machine.
cd "$HOME"

dry_run=false
parts_chosen=false
only_given=false
only_dotfiles=false
skip_dotfiles=false
flag=""
for arg in "$@"; do
  value=""
  case "$arg" in
  --dry-run | -n) dry_run=true ;;
  --only | --skip)
    parts_chosen=true
    flag="$arg"
    continue
    ;;
  --only=* | --skip=*)
    parts_chosen=true
    flag="${arg%%=*}"
    value="${arg#*=}"
    ;;
  *) value="$arg" ;;
  esac
  case "$flag" in
  --only)
    only_given=true
    [[ ",$value," == *,dotfiles,* ]] && only_dotfiles=true
    ;;
  --skip)
    [[ ",$value," == *,dotfiles,* ]] && skip_dotfiles=true
    ;;
  esac
  flag=""
done

links_dotfiles=true
if $skip_dotfiles || { $only_given && ! $only_dotfiles; }; then
  links_dotfiles=false
fi

if $dry_run; then
  echo "> --dry-run only previews 'mise bootstrap'. This script still sets up what it needs:"
  echo ">   - installs mise to ~/.local/bin if it is missing"
  echo ">   - links ~/.config/mise to this repo"
  echo ">   - writes config.local.toml and miserc.toml if they are missing"
  echo ">   - installs jq through mise"
fi

# Pinned mise release, installed only when mise is missing. Afterwards
# `mise self-update` upgrades it, which this script also runs when mise is
# older than the pin. Hashes come from the release's SHASUMS256.txt:
# https://github.com/jdx/mise/releases/download/v<version>/SHASUMS256.txt
mise_version="2026.12.12"

function install_mise {
  local os arch platform expected_sha actual_sha download
  case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=macos ;;
  *)
    echo "> Unsupported OS: $(uname -s)" >&2
    return 1
    ;;
  esac
  case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  aarch64 | arm64) arch=arm64 ;;
  *)
    echo "> Unsupported CPU: $(uname -m)" >&2
    return 1
    ;;
  esac
  platform="$os-$arch"
  case "$platform" in
  linux-x64) expected_sha=cc98a038f7c1cc65842e94f2f6640c030f992482163f50cdb86f38232b6a7a7b ;;
  linux-arm64) expected_sha=5e5eaeefa5d7fcb82194ebda95259fc10829c945f734cf96b15b452f7f409266 ;;
  macos-x64) expected_sha=d986ca0ba4c3d0b3242b6b2eccd9ce7f88cef88f5a4264159c4b631d0f8096ab ;;
  macos-arm64) expected_sha=e8f3262fecfbb5ce5f02f22741aab81c9cfbd133c6664b653dd57a3b7d9feb25 ;;
  esac

  download="$(mktemp)"
  curl -fsSL -o "$download" \
    "https://github.com/jdx/mise/releases/download/v${mise_version}/mise-v${mise_version}-${platform}"
  if command -v sha256sum >/dev/null; then
    actual_sha="$(sha256sum "$download" | cut -d' ' -f1)"
  else
    actual_sha="$(shasum -a 256 "$download" | cut -d' ' -f1)"
  fi
  if [[ "$actual_sha" != "$expected_sha" ]]; then
    rm -f "$download"
    echo "> SHA-256 mismatch for mise $mise_version $platform" >&2
    echo ">   expected $expected_sha" >&2
    echo ">   got      $actual_sha" >&2
    return 1
  fi

  mkdir -p "$HOME/.local/bin"
  chmod +x "$download"
  mv "$download" "$HOME/.local/bin/mise"
  echo "> Installed mise $mise_version to ~/.local/bin/mise"
}

if ! command -v mise >/dev/null; then
  install_mise
  export PATH="$HOME/.local/bin:$PATH"
fi

# [dotfile_groups] and `merge` dotfile entries need at least the pinned version.
function mise_is_older {
  installed_version="$(mise --version | cut -d' ' -f1)"
  [[ "$(printf '%s\n' "$mise_version" "$installed_version" | sort -V | head -1)" != "$mise_version" ]]
}

if mise_is_older; then
  if $dry_run; then
    echo "> mise $installed_version is older than $mise_version. Run without --dry-run to update it, or run 'mise self-update'." >&2
    exit 1
  fi
  echo "> mise $installed_version is older than $mise_version. Updating it"
  # Fails when a package manager installed mise; the check below then says so
  mise self-update --yes || true
  if mise_is_older; then
    echo "> mise is still $installed_version. Update it the way it was installed and re-run." >&2
    exit 1
  fi
fi

mkdir -p "$HOME/.config"
if [[ -L "$mise_link" ]]; then
  ln -sfn "$config_dir" "$mise_link"
elif [[ -e "$mise_link" ]]; then
  echo "> $mise_link exists and is not a symlink. Move it away and re-run." >&2
  exit 1
else
  ln -s "$config_dir" "$mise_link"
fi
echo "> $mise_link -> $config_dir"

# dotfile group roots are relative to dotfiles.root, and the repo path differs
# between machines, so it lives in a gitignored per-machine file.
local_config="$config_dir/config.local.toml"
if [[ ! -f "$local_config" ]]; then
  printf '[settings]\ndotfiles.root = "%s"\n' "$universal_dir" >"$local_config"
  echo "> Created $local_config"
fi

# Optional tool groups and whether each is on by default.
# NOTE: macOS ships bash 3.2, so no associative arrays here
groups=(git fs sys lang ai work personal)
enabled=(on on on off on off off)

function pick_groups {
  local i mark input number numbers
  while :; do
    echo "> Optional tool groups for this machine:"
    for i in "${!groups[@]}"; do
      mark=" "
      [[ "${enabled[i]}" == on ]] && mark=x
      printf '  %d [%s] %s\n' "$((i + 1))" "$mark" "${groups[i]}"
    done
    read -rp "> Numbers to toggle, or Enter to accept: " input
    [[ -z "$input" ]] && return
    read -ra numbers <<<"$input"
    for number in "${numbers[@]}"; do
      if [[ "$number" =~ ^[1-9][0-9]*$ ]] && ((number <= ${#groups[@]})); then
        i=$((number - 1))
        if [[ "${enabled[i]}" == on ]]; then enabled[i]=off; else enabled[i]=on; fi
      else
        echo "> No group numbered $number" >&2
      fi
    done
  done
}

miserc="$config_dir/miserc.toml"
if [[ ! -f "$miserc" ]]; then
  # Without a terminal (scripts, CI), keep the defaults instead of waiting for input
  if [[ -t 0 && -t 1 ]]; then
    pick_groups
  fi
  env_list=""
  for i in "${!groups[@]}"; do
    [[ "${enabled[i]}" == on ]] && env_list+="${env_list:+, }\"${groups[i]}\""
  done
  {
    echo "# Optional tool groups for this machine. Each name loads config.<name>.toml."
    echo "# Available: ${groups[*]}"
    echo "env = [$env_list]"
  } >"$miserc"
  echo "> Created $miserc with env = [$env_list]. Edit it to change them, then re-run."
fi

# mise refuses to replace what is in the way of a directory it links as a whole:
# a real directory of per-file links from older setups, a stow link, or a
# default config the tool wrote itself (atuin's shell hook does that at every
# prompt). Move these aside right before linking, so nothing recreates them in
# between. `mise x` installs jq first on a new machine.
backup_suffix="pre-mise-$(date +%Y%m%d%H%M%S)"
if $links_dotfiles; then
  mise dot status --json |
    mise x jq -- jq -r '.files[] | select(.mode == "symlink" and .state == "differs") | .target' |
    while IFS= read -r target; do
      target="${target/#\~/$HOME}"
      if $dry_run; then
        echo "> Would move $target to $target.$backup_suffix"
      else
        mv "$target" "$target.$backup_suffix"
        echo "> Moved $target to $target.$backup_suffix. Delete it once you've checked it"
      fi
    done
fi

# --only is repeatable, so a default next to the caller's would still add its parts
if $parts_chosen; then
  mise bootstrap "$@"
else
  mise bootstrap --only dotfiles,tools "$@"
fi
