#!/usr/bin/env bash

# bash-completion loads these files on the first Tab after the command, which
# keeps rustup and rustc out of the shell's startup. Delete one to regenerate it.
_dotfiles_rust_completions() {
  local dir="${XDG_DATA_HOME:-$HOME/.local/share}/bash-completion/completions" tool
  command -v rustup >/dev/null || return 0
  for tool in rustup cargo; do
    [[ -s "$dir/$tool" ]] && continue
    mkdir -p "$dir"
    rustup completions bash "$tool" >"$dir/$tool.$$" && mv "$dir/$tool.$$" "$dir/$tool"
    rm -f "$dir/$tool.$$"
  done
}
_dotfiles_rust_completions
unset -f _dotfiles_rust_completions
