#!/usr/bin/env bash
set -euo pipefail

# ~/.ssh/config stays machine-local (hosts, Colima's Include). This only makes
# sure its first line includes the stowed ~/.ssh/config.d/dotfiles.conf. It has
# to come first: ssh_config keeps the first value it reads, and an Include after
# a Host or Match block would apply only to that block.

config="$HOME/.ssh/config"
include='Include ~/.ssh/config.d/dotfiles.conf'

# ssh rejects a KexAlgorithms line naming an algorithm it doesn't know and then
# refuses to connect anywhere. mlkem768x25519-sha256 needs OpenSSH 9.9 (macOS
# 15.4), so skip the Include while any ssh on PATH (/usr/bin/ssh, Homebrew's)
# lacks it.
while IFS= read -r ssh_bin; do
  if ! grep -qx mlkem768x25519-sha256 < <("$ssh_bin" -Q kex); then
    echo "Skipping the SSH Include: $ssh_bin ($("$ssh_bin" -V 2>&1)) lacks mlkem768x25519-sha256. Update macOS to 15.4 or later and re-run this script." >&2
    exit 0
  fi
done < <(type -ap ssh)

mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"

if [[ -f $config ]] && [[ $(head -n 1 "$config") == "$include" ]]; then
  exit 0
fi

tmp="$(mktemp "$HOME/.ssh/config.XXXXXX")"
{
  echo "$include"
  if [[ -f $config ]]; then
    echo
    cat "$config"
  fi
} >"$tmp"
chmod 600 "$tmp"
mv "$tmp" "$config"
echo "Added '$include' to the top of $config"
