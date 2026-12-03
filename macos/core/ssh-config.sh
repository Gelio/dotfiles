#!/usr/bin/env bash
set -euo pipefail

# ~/.ssh/config stays machine-local (hosts, Colima's Include). This only makes
# sure its first line includes the stowed ~/.ssh/config.d/dotfiles.conf. It has
# to come first: ssh_config keeps the first value it reads, and an Include after
# a Host or Match block would apply only to that block.

config="$HOME/.ssh/config"
include='Include ~/.ssh/config.d/dotfiles.conf'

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
