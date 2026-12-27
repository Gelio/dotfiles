# AGENTS.md and CLAUDE.md

- Put a repo's agent instructions in `AGENTS.md`, which Codex and other agents
  read too. Next to it, add a `CLAUDE.md` with just the line `@AGENTS.md`;
  instructions only Claude needs go below that line.
- Do the same for one in a subdirectory.
- When asked to create or update a `CLAUDE.md` (`/init` included), write the
  shared content to `AGENTS.md`. If a repo only has a `CLAUDE.md`, suggest the
  split instead of doing it unasked, and leave repos the user doesn't own as
  they are.
