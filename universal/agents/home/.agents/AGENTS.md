# Instructions for every repo

## GitHub links

Read a pasted `github.com` link (issue, PR, commit, Actions run) with `gh`, not
a web fetch.

## Git upstream branches

- A branch's upstream is its base (the branch its PR targets, e.g.
  `origin/main`, or its parent in a stack), so `@{u}..`, `git rebase` and
  `git status` measure against the base.
- Create the branch without tracking, then set the upstream in a separate
  command, which a sandbox may only allow on its own:
  1. `git switch --no-track -c <branch> origin/main` or
     `git worktree add --no-track -b <branch> <path> origin/main`
  2. `git branch --set-upstream-to=origin/main <branch>`
- `gh pr checkout` tracks the PR head instead; repoint with
  `git branch --set-upstream-to=origin/<base>`. Repoint the same way whenever
  the base changes, such as a stacked PR retargeted with `gh pr edit --base`.
- Delete a merged local branch with `git-branch-merged -d <branch>` (the
  `git-branch-hygiene` skill has when and how), one branch per command.
- `git push` (`push.default=current`) pushes to the same-named branch, so push
  without `-u`. For a PR from a fork, set
  `branch.<name>.pushRemote=<fork remote>`.

## Where a skill comes from

- Before editing a personal skill, resolve its link
  (`readlink -f ~/.agents/skills/<name>/SKILL.md`) to see who owns it:
  - Under `~/projects/dotfiles/universal/agents/home/.agents/skills/` and listed
    in the dotfiles' `universal/agents/vendored-skills.json`: vendored from
    upstream. `update-skills.py` overwrites the folder with upstream's copy.
  - Under that folder and not in the manifest, or in it with `"fork": true`:
    authored. Edit it there.
- Skills that a plugin installed are third-party, and the next plugin update
  overwrites them.
- Don't edit a vendored or plugin skill in place. Suggest an option to the user
  instead: fork it (`"fork": true` in its manifest entry, upstream credited in its
  `metadata.credits`), send the change upstream, or leave it.
