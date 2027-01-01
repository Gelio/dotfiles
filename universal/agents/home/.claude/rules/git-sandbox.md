# git under the sandbox

- The sandbox hides `~/.ssh`. The remotes use SSH and every commit is
  SSH-signed, so sandboxed git fails with `Permission denied (publickey)` or
  `No private key found for public key`.
- `git fetch`, `git pull`, `git push` and `git commit` are excluded from the
  sandbox, but only as a plain command. Run each as its own Bash call starting
  with `git <subcommand>`: nothing chained or piped, no `$(…)` or heredoc, no
  `git -C`.
- Write a multi-line commit message to a file first, in a separate call, then
  `git commit -F <file>`.
- On either error, rerun the command that way. Keep signing on and keep
  `~/.ssh` hidden: sandboxed commands being unable to read the key is intended.
- The sandbox blocks writes to `.git/config`.
  `git branch --set-upstream-to`, `git branch -u` and `git-branch-merged -d` are
  excluded from it, also only as a plain command. `git branch -d` runs
  sandboxed, so it deletes the ref but leaves the branch's section in
  `.git/config`.
