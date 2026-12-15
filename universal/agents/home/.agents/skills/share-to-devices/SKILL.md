---
name: share-to-devices
description: Share something with the user's other devices through relay, their shared issues repo. Use when the user mentions relay, or wants to save a link to read later or send a note or request to another of their machines.
---

# Share to devices

The user's devices share one private GitHub repo, where each issue is one shared item: open means unread or not done, closed means read or done.

## Config

Read `~/.config/dotfiles/local/share-to-devices.json` (under `$XDG_CONFIG_HOME` instead of `~/.config` when set):

```json
{ "repo": "<owner>/<name>", "source_label": "from:desktop" }
```

The full repo name is machine-local: keep it out of files, commits and PRs in other repos. If the file is missing, ask the user for both values and write it.

## Create the issue

1. Write the body to a temporary file, in its own call.
   - **Link:** the URL alone. The title is the page's title, or the URL when you don't know it.
   - **Note or request:** what the reader needs to act without this session. They are on another machine, so paths and state from this one mean nothing to them unless you include the content. The title says what to do or know.
2. Show the user the title and body first if either holds something they didn't give you for sharing, such as work code, names or internal links: the issue is readable on every device, personal and work.
3. Create it, as a single plain command with the config's values filled in. Add `--label link` for a link only.

   ```bash
   gh issue create --repo <repo> --title '<title>' --body-file <file> --label <source_label>
   ```

   If a label doesn't exist, create it with `gh label create <label> --repo <repo>` and retry.
4. Reply with the issue's URL.
