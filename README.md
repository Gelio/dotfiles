# Personal dotfiles and configuration files

A list of my personal dotfiles, configuration files, and scripts that install
various applications.

## Universal tools (mise)

CLI tools and their config files are managed by [mise](https://mise.jdx.dev).

```bash
universal/bootstrap.sh            # installs mise, tools and their dotfiles
universal/bootstrap.sh --dry-run  # preview what mise would change
```

`--dry-run` only previews `mise bootstrap`. The script still installs mise if
it's missing, links `~/.config/mise`, writes `config.local.toml` and
`miserc.toml` if they're missing, and installs `jq`. It prints this list when it
starts.

Other arguments go to `mise bootstrap`. Passing `--only` or `--skip` replaces
the default `--only dotfiles,tools`, so `universal/bootstrap.sh --only dotfiles`
links dotfiles without installing tools.

If mise is missing, `bootstrap.sh` downloads a pinned release binary from GitHub
and installs it only if its SHA-256 matches the hash in the script. To bump the
pin, update `mise_version` and the four hashes from that release's
`SHASUMS256.txt`.

`universal/mise/config/` is linked to `~/.config/mise`:

- `config.toml`: tools and dotfiles every machine gets.
- `config.<group>.toml`: optional groups (`git`, `fs`, `sys`, `lang`, `ai`,
  `personal`). Enable them per machine in the gitignored `miserc.toml`.
  If it's missing, `bootstrap.sh` asks which groups to enable, with `git`, `fs`,
  `sys` and `ai` preselected, and uses those without asking when there's no
  terminal. To change them later, edit the file and re-run `bootstrap.sh`.
- `config.local.toml`: gitignored, holds this machine's `dotfiles.root`. Add
  tools that only this machine needs, such as work CLIs, under `[tools]` here.

Each tool keeps its config files in `universal/<tool>/home/`, which mirrors `~`,
and is linked by a `[dotfile_groups.<tool>]` entry. Files are linked one by one,
so directories like `~/.local/bin` can hold other files too. A directory that
only the tool uses, like `~/.config/lazygit`, is linked as a whole through the
group's `entries`, so files the tool creates there land in the repo. Turning a
group off later does not remove its links; run
`mise bootstrap dotfiles unapply <target>` for that.

Upgrade tools with `mise upgrade` and mise itself with `mise self-update`.

### Machine-local changes

Changes for one machine go in files outside the repo, so they stay out of
`git status` and survive upstream changes to the shared config. Most live under
`~/.config/dotfiles/local/` (or `$XDG_CONFIG_HOME/dotfiles/local/`), at the
target's path below `~`:

| Config        | Local file                                                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| WezTerm       | `~/.config/dotfiles/local/.config/wezterm/wezterm.lua`, returning `function(config, wezterm)` that changes `config`                     |
| Neovim        | `~/.config/dotfiles/local/.config/nvim/`: `init.lua` runs last, `plugin/` and `after/` load, `lua/plugins-local/` holds lazy.nvim specs |
| Starship      | `~/.config/dotfiles/local/.config/starship.toml`, merged with the shared file into `~/.cache/dotfiles/` before each prompt              |
| atuin         | `~/.config/dotfiles/local/.config/atuin/config.toml`, merged the same way                                                               |
| Claude, Codex | Overlays under `~/.config/dotfiles/local/`, see [Coding agents](universal/agents/README.md)                                             |
| tmux          | `~/.tmux.local.conf`                                                                                                                    |
| SSH (macOS)   | `~/.ssh/config`, which includes the shared drop-in                                                                                      |
| git           | `~/.gitconfig`, which includes the shared config                                                                                        |
| zsh           | `~/.zshrc` and `~/.zshrc.d/`                                                                                                            |

WezTerm reloads when its local file changes, but can't watch one that doesn't
exist yet: reload once with `Ctrl+Shift+R` after creating it.

With local Neovim specs, lazy.nvim uses a lockfile generated under
`~/.local/state/nvim/dotfiles/` from the repo's `lazy-lock.json` and a
`lazy-lock.json` next to the local specs. Each time lazy.nvim writes it, a
plugin that only local specs add goes back to the local one, so the repo's
lockfile only ever pins shared plugins.

Starship and atuin read a single file and can't include another, so for them
the shell merges the shared config and the local one into a generated copy and
points the tool at it (`STARSHIP_CONFIG`, `ATUIN_CONFIG_DIR`). The local file
holds only the changes: tables merge key by key and other values replace the
shared ones. The copy is rebuilt only when either file changes, and with a
broken local file the shell warns once and uses the shared config. The atuin
daemon, if used, reads its config only when it starts.

### Moving an existing machine from stow

Machines set up with the old per-tool `stow.sh` scripts have leftovers that
break the first `bootstrap.sh` run or new shells:

```bash
# Dangling stow links. mise replaces the others, but the renamed shell snippets
# (50-mise, 10-rust) and ~/.config/mise/config.toml are left behind
find ~/.bashrc.d ~/.zshrc.d ~/.config/mise -xtype l -print -delete
# Old stow created a real directory here; bootstrap.sh needs it free for its symlink
rmdir ~/.config/mise
# git/install.sh appended this include without the markers mise now manages it with.
# Your git identity is in that file, so run bootstrap.sh right after
git config --global --unset-all include.path '^~/\.config/git\.gitconfig$'
# The old Ubuntu setup appended a loop sourcing ~/.bashrc.d without markers. mise now
# adds its own copy, so delete the old one from ~/.bashrc or snippets load twice
grep -n -A2 'for file in ~/.bashrc.d' ~/.bashrc
# Same for the line macos/core/install-zsh.sh appended to ~/.zshrc. The mise block
# now sources ~/.zshrc-dotfiles itself, so delete the old line
grep -n 'source ~/.zshrc-dotfiles' ~/.zshrc
# Agent skills, hooks and scripts were stowed from universal/agents/stowed, now home/.
# Only links into that directory; other links in ~/.local/bin stay
find ~/.agents ~/.claude ~/.codex ~/.local/bin -type l -lname '*/agents/stowed/*' -print -delete
# Old copies that would shadow the mise ones outside interactive shells
cargo install --list   # uninstall the ones now in universal/mise/config/*.toml
ls ~/go/bin            # remove lazygit, lazydocker, gotop
```

Directories mise now links as a whole (`~/.config/lazygit`, `~/.config/wezterm`,
...) may still be real directories or old stow links. `bootstrap.sh` moves them
to `<dir>.pre-mise-<timestamp>` before linking; delete those once you've checked
them.

An older mise is fine as long as it is at least the pinned version. If it isn't,
`bootstrap.sh` runs `mise self-update` before anything else, except with
`--dry-run`. A mise from a package manager can't update itself: update it that
way, then re-run.

WezTerm is not installed by mise, but its config is linked by it anyway. Neovim keeps its own `install.sh`/`stow.sh`
scripts and `stowed/` folder.

## Per-system setup

- [macOS](macos/README.md): Homebrew apps, core settings, and the GlazeWM or
  yabai window managers.
- [Windows (WSL)](windows/README.md): GlazeWM, Zebar, PowerToys and Windows
  Terminal config copied into Windows, plus WSL helper scripts.
- [Coding agents](universal/agents/README.md): skills and settings for Claude
  Code and Codex, from mise's `ai` group.

### Claude Code cloud environments

`universal/cloud-setup.sh` installs mise and the tools that each cloned `Gelio/*`
repo pins in its own `mise.toml`. It skips repos of other owners, because
trusting a mise config lets it run commands. None of the tools or dotfiles above
are installed. To use it, add this line to the environment's setup script:

```bash
curl -fsSL https://raw.githubusercontent.com/Gelio/dotfiles/main/universal/cloud-setup.sh | bash || true
```

A repo that needs more, such as `bun install`, runs it from a `postinstall` hook
in its `mise.toml`.
