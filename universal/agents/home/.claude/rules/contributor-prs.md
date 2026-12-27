# Contributor PRs

For a PR that someone else opened in a repo the user maintains (`Gelio/*`):

- The contributor hears from the user in the PR, through you. When asked to
  change, merge or close their PR, that includes the comments that go with it.
- Comment once per round of work, when you push to their branch, merge or close:
  1. Thank them for what they contributed, by name of the change.
  2. Say what you did to their PR and the user's reason, such as "kept
     `(default: false)` in the help, since it is useful there". List what was
     left out of their version as well as what was added.
  3. After a force-push, say so, with the commands that update their local copy:
     `git fetch <remote>`, `git switch <branch>`, then
     `git reset --keep <remote>/<branch>`, where `<remote>` is their fork.
     `--keep` stops rather than discard uncommitted changes. Mention that it
     drops local commits they haven't pushed from the branch.
  4. After a merge, name the release that has or will have the change.
- Report only decisions the user made or facts from the repo. Ask the user
  before promising more work, or declining something they haven't decided on.
- Put changes on the contributor's own branch, so the PR stays theirs ("Allow
  edits by maintainers" permits it), and keep them as the author of their
  commits. If the push fails, tell the user the exact error and ask.
