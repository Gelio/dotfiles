# Scan past sessions for recurring mistakes

Defaults, unless the user says otherwise: the current repo, the last 30 days.

## 1. Collect the evidence

Start with what the user typed. Corrections, repeated requests and "why didn't you…" are the strongest signal, and take a fraction of the size of whole transcripts.

Claude Code keeps a folder per working directory in `~/.claude/projects/`, named after its path with every character but letters and digits turned into `-`. Worktrees have folders of their own; add those kept outside `.claude/worktrees/`:

```bash
repo=$(git worktree list --porcelain | sed -n '1s/^worktree //p' | tr -c '[:alnum:]\n' '-')
find ~/.claude/projects \( -path "*/$repo/*" -o -path "*/$repo--claude-worktrees-*" \) \
  -name '*.jsonl' -not -path '*/subagents/*' -mtime -30 -exec jq -r '
  select((.origin // .attachment.origin).kind? == "human")
  | select(.timestamp > (now - 30 * 86400 | todate))
  | [.timestamp[:10], .sessionId[:8],
     ((.message.content // .attachment.prompt)
      | if type == "string" then . else map(.text // "") | join(" ") end
      | gsub("\\s+"; " ") | .[:300])]
  | @tsv' {} + | sort -u
```

Codex keeps sessions of every repo in `~/.codex/sessions/`. The first line of each has its `cwd`; the user's messages are `response_item` lines with `payload.role == "user"`.

Then add the repo's own record: reverts, `fix` commits soon after the change they fix, review comments, and CI failures.

For each suspect, open the transcript around it and read what the agent did. Judge from that, not from the user's message alone.

Transcripts are private and can hold secrets. Keep quotes from them out of commits, PRs and code; describe the mistake instead.

## 2. Group into mistakes

Group by hazard, not by wording: two complaints about different files can share one. Keep a group when it happened at least twice, or once with serious damage. Leave out plain changes of mind, new requirements and one-off outages.

Check each group against today's repo and drop those already prevented. A rule that exists and was broken anyway stays on the list: it needs a higher level.

## 3. Rank and agree

Show the user a table, by how often it happened times what each time cost:

| Mistake | Seen | Cost | Prevent it by |
| ------- | ---- | ---- | ------------- |

"Seen" has a count, with dates. "Prevent it by" names the level and the concrete check. Under the table, list what you dropped and why, one line each, and how many sessions you covered.

If the user already asked for fixes, start with the top three inside this repo and say so. Otherwise ask which to fix. Ask first for anything outside the repo, such as global settings or instructions. Each mistake gets its own commit.
