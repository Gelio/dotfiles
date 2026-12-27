#!/usr/bin/env zsh

# compinit loads these files on the first Tab after the command, which keeps
# rustup out of the shell's startup. Delete one to regenerate it.
for _tool in rustup cargo; do
  if [[ ! -s ~/.zfunc/_$_tool ]] && command -v rustup >/dev/null; then
    mkdir -p ~/.zfunc
    rustup completions zsh $_tool >~/.zfunc/_$_tool
  fi
done
unset _tool
