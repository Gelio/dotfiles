# shellcheck shell=bash
# Machine-local changes for tools that read a single config file and have no
# include directive (Starship, atuin). Sourced by their bash and zsh snippets.
#
# The shared config stays the only copy in the repo, and the live file stays a
# link to it. When an overlay exists at the target's path under
# ~/.config/dotfiles/local/, holding only the changes, this merges the two into
# a generated file under ~/.cache/dotfiles/ for the tool to read instead. The
# generated file is never edited by hand: it's rebuilt whenever the shared file
# or the overlay is newer. mise/merge_local.py does the merge, as for the agent
# settings: tables merge key by key, other overlay values replace the shared
# ones, and arrays get the overlay's new items appended.

# Usage: dotfiles_local_overlay <shared file> <overlay> <generated file>
# Returns 0 when the generated file is up to date, for the caller to point the
# tool at it, and 1 when there is no overlay or the merge failed, for the
# caller to leave the tool on the shared file. With nothing changed it runs
# only shell builtins, so it's cheap enough to run before every prompt.
dotfiles_local_overlay() {
  local shared=$1 overlay=$2 out=$3 merge err
  [[ -f "$overlay" ]] || return 1
  if [[ -f "$out" && ! "$overlay" -nt "$out" && ! "$shared" -nt "$out" ]]; then
    return 0
  fi
  # A failed merge isn't retried, or reported again, until a file changes.
  if [[ -f "$out.failed" && ! "$overlay" -nt "$out.failed" && ! "$shared" -nt "$out.failed" ]]; then
    return 1
  fi
  # ~/.config/mise links to universal/mise/config, so this is in the repo.
  merge=${XDG_CONFIG_HOME:-$HOME/.config}/mise/../merge_local.py
  mkdir -p "${out%/*}" || return 1
  if command -v uv >/dev/null; then
    err=$(uv run --quiet --script "$merge" "$shared" "$overlay" 2>&1 >"$out.tmp")
  else
    err=$(mise x uv -- uv run --quiet --script "$merge" "$shared" "$overlay" 2>&1 >"$out.tmp")
  fi
  # shellcheck disable=SC2181 # the status of the assignment above
  if (($? == 0)); then
    mv "$out.tmp" "$out"
    rm -f "$out.failed"
    return 0
  fi
  rm -f "$out.tmp" "$out"
  : >"$out.failed"
  printf 'dotfiles: not using %s, merging it failed:\n%s\n' "$overlay" "$err" >&2
  return 1
}

# vim: ft=sh
