---
name: harden
description: Shift a mistake left so it can't happen again. Use when the user wants a problem fixed durably or prevented for good, or wants past sessions scanned for recurring mistakes to prevent, and when you find that a run you review went wrong.
metadata:
  credits: "The order of fixes and the proof on a past mistake come from correct by Cursor, https://github.com/cursor/plugins/tree/main/pstack/skills/correct. The hazard comes from poka-yoke, https://github.com/rainmanjam/poka-yoke"
---

# Harden

A bug fix removes one **defect**. Hardening removes the **hazard**: whatever made the mistake easy to make and hard to notice. Assume it will be made again, by an agent that read only the file it is editing.

The mistake can be in **code**, or in an **action**: a command an agent ran, a message it sent, a file it edited.

Started without the user asking, after a run that went wrong, go up to choosing the level (step 4). Then show the hazard and the level, and let the user decide.

## 1. Pick the target

- **One problem**, just hit or described by the user: find its root cause, with the `diagnosing-bugs` skill if it isn't known yet. One occurrence is enough.
- **A scan** of past sessions: follow [SCAN.md](SCAN.md). It returns a ranked list of mistakes; take each one the user wants through the steps below.

## 2. Name the hazard

Write two sentences: "**X** can happen whenever **Y**", and why nothing caught it earlier. Y is a condition in the code, tooling or instructions, so "someone forgot" is not one: ask what let forgetting go unnoticed.

If a rule or check against it already exists, the hazard is why that one didn't work. Look for one in the repo and in this machine's log of hardenings, if `~/.config/dotfiles/local/harden.json` names it (under `$XDG_CONFIG_HOME` instead of `~/.config` when set):

```json
{ "log": "~/notes/hardenings.md" }
```

## 3. Find the siblings

Search for every other place where Y holds. Done when each hit is on the list as affected or safe, with the search that found it.

## 4. Prevent it at the highest level that works

| Level                  | Code                                                                                                          | Action                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 1. **Design**          | The mistake has no place to happen: one owner per piece of state, one source instead of lists kept in sync    | One script or tool does the whole task, so the risky step isn't the agent's to make                                          |
| 2. **Types or schema** | The wrong version doesn't compile or load                                                                     | The tool has no argument for the wrong version, or the credentials can't do it                                               |
| 3. **Check**           | A lint rule, hook or CI check fails before merge                                                              | A hook that sees every path to the action, the plain command included, refuses it before it runs                             |
| 4. **Test**            | It fails when the behaviour breaks                                                                            | A replay of the recorded action fails when the check stops catching it                                                       |
| 5. **Runtime guard**   | It fails loudly at the source, or recovers                                                                    | The result is verified right after, and undone or reported when it is wrong                                                  |
| 6. **Written rule**    | For judgement calls only, since nothing fails when it is skipped                                              | The same                                                                                                                     |

Go down a level only with a reason you can state. Weigh the cost too: a check that is slow, noisy or bigger than the problem gets switched off, so choose the smallest one that holds. Extend a check the repo already has before adding a tool.

A refusal says what to do instead. A check that itself breaks lets the action through and logs that it did, so it can't stop all work.

Build checks. Propose a change to a rule or a skill with its exact wording, because the user decides those.

Fix the defect and its affected siblings in the same change.

## 5. Prove it

1. **Replay** the original mistake as it happened, the same command, message or code, and watch the prevention stop it, for the reason you expect. Then restore the fix and watch it pass.
2. **Count false alarms**: run a new check over the history it would have seen, such as commits, merges, commands or messages. Read what it stops. Done when each hit is a real mistake, or the check is narrower and you ran it again.
3. Make sure it runs where nobody needs to remember it: for code in the repo's usual command and in CI, for an action in the hook of every agent that can take it.

If you couldn't reproduce the original problem, say so: you have then hardened against a likely cause.

## 6. Report

- The hazard, and the siblings found
- The level used, and why not a higher one
- The proof: what failed with the mistake back in place, and the false alarms out of how many cases
- What can still go wrong

With a log, add an entry: the date, the hazard, the level, where the check is, and how to tell later whether it holds. If the mistake is in the log already, update that entry with why the last level failed.
