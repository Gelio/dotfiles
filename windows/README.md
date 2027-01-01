# Windows (WSL)

Everything here runs from WSL. The universal tools come from
`universal/bootstrap.sh`, as on the other systems.

## Windows-side config

Windows apps can't follow symlinks into WSL, so `config.sh` copies their config
files between `config/` and `%USERPROFILE%`:

```bash
cd windows
./config.sh list           # the files it syncs
./config.sh push glzr      # repo → Windows, for entries matching "glzr"
./config.sh pull keyboard  # Windows → repo, after changing settings in the app
```

Without a filter, `push` and `pull` sync every entry. A directory sync that
would delete files at the destination stops unless you pass `-f`.

It covers GlazeWM, Zebar with the aurora bar theme, PowerToys Keyboard Manager,
and Windows Terminal.

```bash
./glazewm.sh    # installs GlazeWM with winget, pushes its and Zebar's config
./powertoys.sh  # installs PowerToys with winget, pushes Keyboard Manager's config
```

The bar shows how many Claude Code sessions need you, are done, are working or
are idle, from [`claude-sessions`](../universal/agents/README.md#session-overview).
Clicking them focuses WezTerm and opens the session picker in tmux; clicking a
session in the tooltip goes to its pane, or to the session in
the Claude desktop app. A coffee cup means that `claude-keep-awake` keeps
Windows awake, and the tooltip also says whether updates are paused. Next to them is how much of the Claude
plan's limits is used, hidden without a plan, such as with an API key or
billing in dollars. The bar doesn't start WSL when it's off, but keeps it running afterwards, because
each monitor's bar has a `claude-sessions watch` open.

## WSL scripts

```bash
./stow.sh  # links stowed-wsl/ into ~
```

- `git`: runs `git.exe` inside `/mnt/c` and `/mnt/d`, where WSL's git is slow.
- `glazewm-gather-workspaces`: puts GlazeWM's workspaces back on the right
  monitors after Windows drops the external ones during sleep or lock. GlazeWM
  runs it from Alt+Shift+G.
- `claude-keep-awake`: keeps Windows awake while Claude Code or Codex works,
  through the hooks in `universal/agents/settings-partial.json` and
  `codex-hooks-partial.json`. It lets go when the turn ends, unless Claude Code
  has background work running or waits for a usage limit to reset. `touch ~/.cache/claude-keep-awake/off` turns it off.
  `claude-keep-awake status` shows which sessions keep Windows awake, and whether
  its updates are paused.

```bash
./pause-updates.sh  # asks for administrator rights once
```

Lets `claude-keep-awake` pause Windows Update too, so it can't restart Windows
while Claude works. Each pause lasts 3 hours and is renewed every hour, so
updates install once Claude has been idle for that long.
`./pause-updates.sh remove` undoes it.
