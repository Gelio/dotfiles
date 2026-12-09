#!/usr/bin/env bash
# Machine-local changes from ~/.config/dotfiles/local/.config/atuin/config.toml,
# merged with the shared config when either changed. atuin reads a folder, so
# ATUIN_CONFIG_DIR points at a generated one, with links to the shared
# folder's other files (themes). Checked at startup, so atuin init sees it,
# and before each prompt, since each atuin call reads it. See
# ~/.config/dotfiles/local-overlay.sh.
if [[ -r ~/.config/dotfiles/local-overlay.sh ]]; then
  # shellcheck source=/dev/null # linked from universal/mise/home
  source ~/.config/dotfiles/local-overlay.sh
  _dotfiles_atuin_config() {
    local shared=~/.config/atuin merged=${XDG_CACHE_HOME:-$HOME/.cache}/dotfiles/atuin entry
    if dotfiles_local_overlay "$shared/config.toml" \
      "${XDG_CONFIG_HOME:-$HOME/.config}/dotfiles/local/.config/atuin/config.toml" "$merged/config.toml"; then
      for entry in "$shared"/*; do
        [[ -e "$entry" && ! -e "$merged/${entry##*/}" ]] && ln -s "$entry" "$merged/"
      done
      export ATUIN_CONFIG_DIR=$merged
    elif [[ "${ATUIN_CONFIG_DIR:-}" == "$merged" ]]; then
      unset ATUIN_CONFIG_DIR
    fi
  }
  _dotfiles_atuin_config
  PROMPT_COMMAND="_dotfiles_atuin_config;${PROMPT_COMMAND:-}"
fi

eval "$(atuin init bash)"
# vim: ft=sh
