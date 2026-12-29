# Dotfiles

Personal dotfiles for macOS and for Windows with WSL. The repo is public: commit
no secrets, employer names or other machine-specific details.

## Commands

- `mise run lint`: every static check, the same as in CI. It also runs before
  `git push` once `mise run hooks:install` has been run in the clone.
- `mise run test`: the Python unit tests.
- `mise dot diff`: preview what an apply would change in `~`.
- `mise dot apply`: link and merge the dotfiles. It reads the checkout that
  `dotfiles.root` in `universal/mise/config/config.local.toml` names, so changes
  in another worktree don't show up until they reach that checkout.

## Layout

- `universal/`: everything shared by the systems. `universal/<tool>/home/`
  mirrors `~`, and the `[dotfile_groups.<tool>]` entries in
  `universal/mise/config/*.toml` link it. Neovim is the exception, with its own
  `install.sh`, `stow.sh` and `stowed/`.
- `universal/mise/config/`: the tools and dotfiles of each machine, linked to
  `~/.config/mise`. The root `mise.toml` only holds this repo's lint tools and
  tasks.
- `universal/agents/`: skills, rules and settings for Claude Code and Codex.
  Read its `README.md` before changing them.
- `macos/`, `windows/`: per-system setup, each with a `README.md`. Windows apps
  can't follow links into WSL, so `windows/config.sh` copies their files.
- `ci/`: the scripts behind the lint tasks and the workflows.

## Conventions

- A setting or tool for one machine stays out of the repo. Tools go in the
  gitignored `config.local.toml`, settings in the overlays listed in the root
  `README.md` under "Machine-local changes".
- `~/.claude/settings.json` and Codex's config are merged from the
  `*-partial.*` files in `universal/agents/`. Edit the partial, not the live
  file. Removing a key from a partial leaves it in the live file.
- Shell snippets come in pairs, `~/.bashrc.d/*.bashrc` and `~/.zshrc.d/*`.
  Change both unless the change only concerns one shell. Bash scripts that run
  on macOS must work in Bash 3.2.
- A new optional tool group needs a `config.<group>.toml`, an entry in
  `groups=(...)` in `universal/bootstrap.sh` and one in
  `.github/workflows/bootstrap.yml`.
- `git add` a new file under `universal/agents/home/` before applying: only
  files in git are linked.
- Commit subjects follow Conventional Commits, such as `fix(nvim): …`.
- Merge a PR without its macOS CI job if GitHub cancelled that job for lack of a
  runner ("not acquired by Runner" in `gh run view`). Don't rerun it. If the job
  ran and failed, fix the cause first.
