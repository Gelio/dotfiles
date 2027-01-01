# Coding agent dotfiles

Skills and settings shared by Claude Code and Codex.

## Install

Enable the `ai` group in `mise/config/miserc.toml` and run `bootstrap.sh` (or
`mise dot apply`). Requires Python 3.

The `agents` dotfile group in `mise/config/config.ai.toml` links each file of
`home/` that is in git into `~`. A new file is linked by the next apply after
`git add`.

Merge entries in the same file merge `codex-hooks-partial.json` into
`~/.codex/hooks.json` and `codex-config-partial.toml` into
`~/.codex/config.toml`. mise owns only the keys in a partial, so keys the agents
write themselves stay. A partial's arrays (permissions, sandbox paths, hooks)
and scalars replace the live ones, and `mise/merge-guard.py` stops the apply
when that would discard a live value, listing each. Adopt Claude settings with
`review-settings.py`, edit the partial, keep the value in a
[machine-local overlay](#machine-local-settings), or delete it from the live
file; `MISE_MERGE_ALLOW_LOSS=1` applies anyway. **Removing a key from a partial
does not remove it from the live settings**; delete it there by hand.
`mise dot diff` previews the changes. Restart the agents afterwards; Codex asks
you to trust new hooks.

## Machine-local settings

Entries that belong to one machine only, such as a work proxy in the sandbox's
`allowedDomains`, go in an overlay outside the repo, at the target's path under
`~/.config/dotfiles/local/` (or `$XDG_CONFIG_HOME/dotfiles/local/`):

| Target                    | Overlay                                          |
| ------------------------- | ------------------------------------------------ |
| `~/.claude/settings.json` | `~/.config/dotfiles/local/.claude/settings.json` |
| `~/.codex/hooks.json`     | `~/.config/dotfiles/local/.codex/hooks.json`     |
| `~/.codex/config.toml`    | `~/.config/dotfiles/local/.codex/config.toml`    |

An overlay is in its target's format and holds only the additions:

```json
{
  "sandbox": {
    "network": { "allowedDomains": ["proxy.example.com"] },
    "excludedCommands": ["ps *"]
  }
}
```

Each merge entry's source is a `.tera` template next to its partial. When the
overlay exists, the template runs `mise/merge_local.py`, which combines the two
before mise merges the result into the target: objects merge key by key, arrays
get the overlay's items that the partial lacks appended after the partial's own,
and other overlay values replace the partial's. A hook group
(`{"matcher": …, "hooks": […]}`) joins the partial's group with the same
matcher, so its hooks are appended to that group's. An empty or invalid overlay
stops `mise dot apply` with an error that names the file. Without an overlay the
template renders the partial unchanged. `mise dot diff` and `mise dot status`
show the combined result, and `merge-guard.py` and `review-settings.py` count
overlay entries as known. `review-settings.py` can also move a live entry into
the overlay (`[l]ocal`). Deleting an entry from an overlay doesn't delete it
from the live file, as with a partial.

The `device-relay` skill reads the repo it shares to and reads from, and the
label for this machine, from `~/.config/dotfiles/local/device-relay.json`:

```json
{ "repo": "<owner>/<name>", "source_label": "from:desktop" }
```

The `harden` skill logs what it hardened in the file that
`~/.config/dotfiles/local/harden.json` names. Without it, there is no log:

```json
{ "log": "~/notes/hardenings.md" }
```

## Layout

| Source                        | Installed as                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `home/.agents/skills/<name>/` | `~/.agents/skills/<name>/` (Codex reads this directly)                                                                             |
| `home/.claude/skills/<name>`  | `~/.claude/skills/<name>`, a link to the shared skill                                                                              |
| `mods/<name>/`                | Claude Code mods, loaded through a link in `home/.claude/skills/`. See [Claude Code mods](#claude-code-mods)                       |
| `vendored-skills.json`        | Upstream repo, folder and pinned commit of each vendored skill                                                                     |
| `personal/`                   | Linked into `~` only with the `personal` group: instructions for a personal Claude subscription, such as reading plan usage limits |

Edit authored skills under `home/.agents/skills/`.

## Claude Code mods

`ctrl+x ?` lists the mappings that mods add:

| Mod               | Mappings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mappings`        | `ctrl+x ?` opens and closes that list. `ctrl+x l` goes to the open pane and `ctrl+x h` back to the prompt. The list's header is highlighted while it has the keyboard                                                                                                                                                                                                                                                                                                                                            |
| `quote-selection` | `ctrl+x q` quotes the selected transcript text in the prompt, or the clipboard when nothing is selected. The first line says which of the two it was                                                                                                                                                                                                                                                                                                                                                             |
| `transcript-nav`  | `ctrl+x k` and `ctrl+x j` jump to your previous and next prompt, `ctrl+x e` and `ctrl+x f` to the earlier and following message, Claude's included. `ctrl+x t` goes back to where the last jump started, `ctrl+x i` forward again. While scrolled back, the prompt's top border shows the position, such as `~412/1830 23%, 1418 lines below`. A `~` means that some rows have not been drawn yet, so their lines are estimates. Once more arrives below, it says that instead: `12 new below: 8 reply, 4 tools` |

A new mod gets its mappings into the list in one of two ways:

- **A command** that `home/.claude/keybindings.json` binds is listed by itself,
  with the command's description. Running a command scrolls the transcript to
  the bottom. Bind it in the `Pane` context too if it should work while a pane
  has the keyboard.
- **A `ui.key` hook** needs no command. Put `"dependencies": ["mappings"]` in the
  mod's `plugin.json` and register the keys in `session.start`:

  ```ts
  await $.mappings.register({ keys: "ctrl+x k", description: "What it does" });
  ```

  Claude Code passes `ctrl+x` with a letter to mods, except the letters `a`, `d`,
  `b`, `h`, `m`, `o`, `p`, `r`, `x` and `y` (as of 2.1.358), punctuation, and the
  letters that `keybindings.json` binds in any context.

`keybindings.json` also binds some of Claude Code's own actions: undo on
`ctrl+x u`, moving between panes, and scrolling the transcript. They are in the
list because `ACTIONS` in `mods/mappings/hooks/list.ts` describes them, so add a
new one there too. `ctrl+l` does nothing, so that it can't clear a draft.

Check a mod with `claude plugin validate <folder>` and
`claude plugin test <folder>`.

## `node_modules` in worktrees

`claude-link-node-modules` runs when a Claude session starts. In a new worktree
without `node_modules`, it links the main checkout's, but only when the lockfiles
of both are the same. It skips workspaces, whose `node_modules` point at the main
checkout's packages, and tells Claude to replace the link with a real install
before changing dependencies. Claude Code's own `worktree.symlinkDirectories`
can't compare lockfiles, and the desktop app ignores it.

## Session overview

`claude-sessions` lists the Claude Code sessions on this machine, the ones that
need you first:

| Status        | Meaning                                                  |
| ------------- | -------------------------------------------------------- |
| needs you     | Waiting for a permission or an answer                    |
| done          | Finished, and you haven't looked at it yet               |
| working       | Busy                                                     |
| in background | The turn ended, and Claude goes on once its work is done |
| idle          | Finished, and you've seen it                             |
| unattended    | In a pane marked as such, whatever it does               |

Of the sessions that need you or are done, the one that has waited longest comes
first.

"In background" is a session whose own shell, monitor or subagent still runs.
Servers that never finish, such as `pnpm dev`, don't count (`SERVER` in the
script). `claude agents` calls all of these busy, so `claude-sessions hook`, which
runs as a `UserPromptSubmit`, `Stop` and `SessionEnd` hook, remembers what runs
after a turn.

Mark a session that works through a task without you when you start it, by its
tmux pane. It is then counted apart, but still shows up when it asks something:

```bash
tmux new-window 'tmux set-option -p @claude_unattended 1; claude'
```

A session counts as seen once its tmux pane is on screen in a focused terminal,
or it gets a new prompt. Desktop app sessions have no pane, so only a prompt
counts for them. After a day, done becomes idle. Cloud sessions aren't listed.

- `prefix a` in tmux opens a picker, `claude-sessions pick`, that goes to the
  chosen session's pane. `▸` marks the session you came from, and one in a
  worktree shows as `repository/worktree`.
- tmux's status bar shows the counts, without idle sessions and zeros.
- A window in tmux's window list has a red dot while one of its sessions needs you,
  and a green one while one is done.
- `claude-sessions popup` opens that picker, and `claude-sessions go PANE` shows a
  pane, in the tmux client you used last. Clicks in Zebar use them.
- `claude-sessions watch` prints a line of JSON whenever something changes, until
  its stdin closes. Zebar's widgets use it. It includes how much of the Claude
  plan is used and, in WSL, what `claude-keep-awake status` says.
- `claude-sessions usage` prints that usage as JSON, at most a minute old, for
  agents that check the limits before larger work. It is excluded from the
  sandbox, which hides the login.

The usage comes from `claude -p /usage`, which doesn't use the plan or any
tokens. Both commands keep the answer in `~/.cache/claude-rate-limits.json`.
`watch` only asks when nobody has in the last 5 minutes, and shows an answer that
`usage` got within seconds.

The statuses come from `claude agents --json`, which is a research preview. What
it doesn't tell, such as which sessions you have seen or what they wait for, is in
`~/.cache/claude-sessions/`.

## Vendored skills

Third-party skills are copied into `home/.agents/skills/` and committed, so
installing them needs nothing beyond the mise apply above.
`vendored-skills.json` records where each came from.

```bash
./update-skills.py --latest            # move every pin to upstream's latest commit
./update-skills.py --latest grilling   # just one skill
./update-skills.py                     # re-copy at the pinned commits
```

Review the result with `git diff` before committing: it shows upstream's changes
and any local edits the update overwrote. A new skill needs a manifest entry
(`repo`, `path` of its folder, empty `commit`) and a run with `--latest`; the
script then prints the `.oxfmtrc.jsonc` line that keeps upstream's formatting.

To customize a vendored skill, fork it: add `"fork": true` to its manifest entry,
remove its `.oxfmtrc.jsonc` line and credit upstream in its `metadata.credits`.
The script never overwrites a fork. Instead, `--latest` prints what upstream
changed since the pinned commit and moves the pin. Copy over what you want, then
commit the new pin; to see the changes again, restore the old one first.

### Skills in cloud sessions

Cloud sessions (claude.ai/code) don't read `~/.claude/skills`. They load the
plugins turned on for the claude.ai account, so `.claude-plugin/marketplace.json`
at the root of the repo offers the skills folder as a plugin named `dotfiles`.
Set it up once per account at <https://claude.ai/customize/plugins>: Add → Add
marketplace, enter `Gelio/dotfiles`, turn on "Sync automatically" and add the
`dotfiles` plugin. The skills are then called `dotfiles:<name>`, and changes
arrive after they are pushed to `main`.

Account plugins also sync to Claude Code on this machine, which has the skills
already, so `settings-partial.json` turns `dotfiles@synced` off there.

### Why not mise `[skills]`

mise's experimental `[skills]` table can fetch skills and link them into
`~/.agents/skills` and `~/.claude/skills`. It was tried with mise 2026.12.12
([#148](https://github.com/Gelio/dotfiles/pull/148)) and dropped:

- Updates aren't reviewable: a PR shows a new commit hash, not upstream's
  changes to the skill's text.
- Pinning a global skill to a branch needs a global `mise.lock`, which also
  locks every global tool for every platform. Pinning to a commit avoids that,
  but then `mise upgrade` never moves it, so updating is a hand edit anyway.
- `experimental = true` turns on every experimental mise feature, and
  `[skills]` was changing in most releases.
- `mise dot apply` alone removes the committed copy without fetching the new
  one, so the skill is missing until the next tools run.

Worth retrying once mise can lock skills without locking tools.

### Moving off `npx skills`

On a machine that installed skills with `npx skills`, `~/.agents/skills/<name>/`
holds real folders where mise now links files. Before the next apply, delete
those folders and their `~/.claude/skills/<name>` links for every skill in
`vendored-skills.json` and for the dropped `grill-me`, `grill-with-docs`,
`improve-codebase-architecture`, `setup-matt-pocock-skills`, `teach` and
`retro`.

## Settings review

```bash
python3 review-settings.py
```

Walks `~/.claude/settings.json` for entries missing from `settings-partial.json`
and the machine's overlay, and asks whether to adopt each into the partial, keep
it in the overlay, or permanently ignore it (`.settings-review-ignore.json`).
