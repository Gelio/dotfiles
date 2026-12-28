---
name: contributor-pr
description: Handling a PR that someone else opened in a repo the user maintains. Use when reviewing, changing, merging, closing or replying to one.
---

# Contributor PR

The PR stays the contributor's: their branch, their commits, their credit. The user makes the decisions, and you speak to the contributor as the user.

## 1. Review

Read the whole diff before running any of it, hardest where code runs by itself: CI workflows, install scripts, build and test hooks, new dependencies. Then compare the behaviour before and after the change by running both.

Report to the user:

- whether it is safe
- what has to change before it can merge
- each decision that is theirs, with your recommendation: behaviour users will notice, scope, the release type

Done when every changed file is reviewed and the user has answered every decision.

## 2. Change

- Push to the PR's own head branch, usually in the contributor's fork ("Allow edits by maintainers" permits it). If the push fails, give the user the exact error and fix the access with them; the work stays in this PR.
- Add new commits. Rewrite the contributor's only when the user asks or the repo's rules need it, such as a commit subject that becomes the changelog line. Keep them as the author, and pin the push to the remote commit you started from: `--force-with-lease=<branch>:<commit>`.

Done when the checks pass on the final commit and every review comment is answered.

## 3. Merge or close

On the user's word, the way `CONTRIBUTING.md` says.

## 4. Comment

After you push to their branch, merge or close, post one comment for the whole round. The request for that work covers the comment.

Write it in the first person, with the user as "I": "I kept `(default: false)` in the help, since I find it useful there".

- Thank them for something specific in the contribution.
- Say what you did to their PR and why: what was changed, left out or force-pushed.
- After a merge, name the release that has the change or will have it.

Every reason is one the user gave or a fact from the repo. Promising more work or turning something down is the user's decision, so ask first.
