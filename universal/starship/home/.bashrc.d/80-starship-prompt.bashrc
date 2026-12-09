#!/usr/bin/env bash

eval "$(starship init bash)"

# Machine-local changes from ~/.config/dotfiles/local/.config/starship.toml,
# merged with the shared config before each prompt when either changed. See
# ~/.config/dotfiles/local-overlay.sh.
if [[ -r ~/.config/dotfiles/local-overlay.sh ]]; then
  # shellcheck source=/dev/null # linked from universal/mise/home
  source ~/.config/dotfiles/local-overlay.sh
  _dotfiles_starship_config() {
    local merged=${XDG_CACHE_HOME:-$HOME/.cache}/dotfiles/starship.toml
    if dotfiles_local_overlay ~/.config/starship.toml \
      "${XDG_CONFIG_HOME:-$HOME/.config}/dotfiles/local/.config/starship.toml" "$merged"; then
      export STARSHIP_CONFIG=$merged
    elif [[ "${STARSHIP_CONFIG:-}" == "$merged" ]]; then
      unset STARSHIP_CONFIG
    fi
  }
  # Before starship's own hook, which renders the prompt
  PROMPT_COMMAND="_dotfiles_starship_config;${PROMPT_COMMAND:-}"
fi
