---
name: harden
description: Shift a mistake left so it can't happen again. Use when the user wants a problem fixed durably or prevented for good, or wants past sessions scanned for recurring mistakes to prevent.
metadata:
  credits: "The order of fixes and the proof on a past mistake come from correct by Cursor, https://github.com/cursor/plugins/tree/main/pstack/skills/correct. The hazard comes from poka-yoke, https://github.com/rainmanjam/poka-yoke"
---

# Harden

A bug fix removes one **defect**. Hardening removes the **hazard**: whatever made the mistake easy to make and hard to notice. Assume it will be made again, by an agent that read only the file it is editing.

## 1. Pick the target

- **One problem**, just hit or described by the user: find its root cause, with the `diagnosing-bugs` skill if it isn't known yet. One occurrence is enough.
- **A scan** of past sessions: follow [SCAN.md](SCAN.md). It returns a ranked list of mistakes; take each one the user wants through the steps below.

## 2. Name the hazard

Write two sentences: "**X** can happen whenever **Y**", and why nothing caught it earlier. Y is a condition in the code, tooling or instructions, so "someone forgot" is not one: ask what let forgetting go unnoticed.

If a rule or check against it already exists, the hazard is why that one didn't work.

## 3. Find the siblings

Search for every other place where Y holds. Done when each hit is on the list as affected or safe, with the search that found it.

## 4. Prevent it at the highest level that works

1. **Design**: the mistake has no place to happen. One owner per piece of state, one way to do a task, one source instead of lists kept in sync.
2. **Types or schema**: the wrong version doesn't compile or load.
3. **Lint, hook or CI check**: it fails before merge, and the error names what to do instead.
4. **Test**: it fails when the behaviour breaks.
5. **Runtime guard**: it fails loudly at the source, or recovers.
6. **Written rule**: for judgement calls only, since nothing fails when it is skipped.

Go down a level only with a reason you can state. Weigh the cost too: a check that is slow, noisy or bigger than the problem gets switched off, so choose the smallest one that holds. Extend a check the repo already has before adding a tool.

Fix the defect and its affected siblings in the same change.

## 5. Prove it

Bring the original mistake back and watch the prevention stop it, for the reason you expect. Then restore the fix and watch it pass. A new check also has to run where nobody needs to remember it: in the repo's usual command and in CI.

If you couldn't reproduce the original problem, say so: you have then hardened against a likely cause.

## 6. Report

- The hazard, and the siblings found
- The level used, and why not a higher one
- The proof: what failed with the mistake back in place
- What can still go wrong
