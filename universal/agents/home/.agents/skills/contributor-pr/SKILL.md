---
name: contributor-pr
description: Handling a PR someone else opened in a repo the user maintains. Use when asked to review, fix up, merge or close a contributor's PR, or to reply to them.
---

# Contributor PR

The PR stays the contributor's: their branch, their commits, their credit. The user makes the decisions, and you write to the contributor as the user.

## 1. Review

- Read the whole diff before you run any of it. Look hardest at what runs by itself: CI workflows, install scripts, build and test hooks, new dependencies.
- Read the repo's `CONTRIBUTING.md` for its commit, branch and merge rules, and the issue the PR addresses.
- Run the tests, and compare the behaviour before and after the change yourself.

Tell the user whether it is safe, what has to change before it can merge, and each decision that is theirs, with your recommendation: behaviour users will notice, scope, the release type. Wait for their answers.

Done when every changed file is reviewed and every decision has an answer.

## 2. Change

- Push to the PR's head repository and branch. That is usually the contributor's fork, where "Allow edits by maintainers" permits it. If the push fails, give the user the exact error and fix the access with them, rather than opening a replacement PR.
- Add your changes as new commits. Rewrite the contributor's commits only when the user asks for it or the repo's rules need it, such as a commit subject that becomes the changelog line. Keep them as the author. Note the branch's commit on the remote before you start, and push with `--force-with-lease=<branch>:<that commit>`, so that anything they pushed meanwhile stops the push.

Done when the checks pass on the final commit and review comments are answered.

## 3. Merge or close

Do it when the user has asked for it, in the way `CONTRIBUTING.md` says.

## 4. Comment

Post one comment per round of work: after you push to their branch, merge or close. Being asked to do one of those covers its comment.

Write in the first person, as the user: "I kept `(default: false)` in the help, since I find it useful there". The user is "I", never their name or handle.

1. Thank them for something specific in the contribution.
2. Say what changed in their PR and why, including what was left out of their version.
3. After a force-push, say so, with the commands that update their local copy. `<remote>` is the one with the PR's branch, usually their fork:

   ```bash
   git fetch <remote>
   git switch <branch>
   git branch <branch>-backup
   git reset --keep <remote>/<branch>
   ```

   `--keep` stops rather than discard uncommitted changes. Mention that commits they haven't pushed drop off the branch, and that the backup branch keeps them.

4. After a merge, name the release that has the change, or will have it.

State only decisions the user made and facts from the repo. Ask the user before promising more work or turning something down on their behalf.
