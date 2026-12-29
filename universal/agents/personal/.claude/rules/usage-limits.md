# Plan usage limits

- `~/.cache/claude-rate-limits.json` holds the plan's `used_percentage` and
  `resets_at_iso` per window (`five_hour`, `seven_day`), as of the most recent
  API response across all sessions (`updated_at`). A window whose reset time has
  passed starts again at 0%.
- Read it before work that spends a lot of usage: spawning subagents, long
  autonomous loops, broad reviews. When a window is above 80%, tell the user how
  much is left and when it resets, and offer a lighter approach (inline instead
  of subagents, a smaller model, or stopping at a checkpoint) before continuing.
- Keep `five_hour` at or below 85%, so the user has some left for other
  conversations. During long or autonomous work, re-read the file between steps
  and don't start a step that would likely cross 85%.
- At 85%, stop at a safe checkpoint: stop background tasks and subagents that
  would keep using Claude, schedule a one-time wake-up a few minutes after
  `resets_at_iso` to resume, and tell the user what is left and when you will
  continue. If you can't schedule one, say so.
- Above 85%, still answer the user's own messages, briefly. Go on with larger
  work only if the user says to for that task.
