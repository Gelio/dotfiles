eval "$(starship init zsh)"

# Machine-local changes from ~/.config/dotfiles/local/.config/starship.toml,
# merged with the shared config before each prompt when either changed. See
# ~/.config/dotfiles/local-overlay.sh.
if [[ -r ~/.config/dotfiles/local-overlay.sh ]]; then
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
  autoload -Uz add-zsh-hook
  add-zsh-hook precmd _dotfiles_starship_config
fi
