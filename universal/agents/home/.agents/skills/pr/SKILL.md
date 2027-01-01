---
name: pr
description: The user's format for PR descriptions. Load before every `gh pr create`, or `gh pr edit` that changes the body, however small the PR.
metadata:
  credits: "Forked from pr by Matt Pocock, https://github.com/mattpocock/skills/tree/main/skills/engineering/pr. The Summary section reads its visuals from show-me"
---

Use this template for writing the PR body:

```markdown
## Summary

<diagram, diff-sketch, or tree>

## Evidence

- **Before:** <screenshot/output/failing test run>
  **After:** <screenshot/output/passing test run>

## Merge Danger

**Door:** <one-way or two-way>

<optional: description>

**Blast Radius:** <one-word description>

<optional: potential ramifications of merge>
```

## Sections

What the repository requires, such as its own PR template, comes on top of these three sections.

Skip all preambles and keep prose brief. Use the user's domain language from `GLOSSARY.md`.

### Summary

Read [`../show-me/SKILL.md`](../show-me/SKILL.md) and pick the smallest of its views that makes the key point clear. The topic is the diff, and the reader is on GitHub, where Mermaid renders.

A PR that changes who calls whom, or in what order, opens with the sequence diagram of before and after.

### Evidence

Concrete evidence that the change works. Show a before and after, in a Markdown table when it compares values.

Screenshots are S-tier - when the environment is set up for it and the change is visual.

Execution-based evidence is A-tier. Test results, console output. Show the exact test that now fails and passes, using pseudocode.

### Merge Danger

Describe whether it's a one-way or two-way door. You can walk back through two-way doors, but not one-way doors. A PR that is cheap to roll back is lower risk. Changes that involve destructive actions or hard-to-reverse decisions are one-way doors.

The blast radius is the potential impact or scope of the changes introduced by this PR. Consider all possibilities. Examples are layout shift, breakages for consumers, mobile responsiveness, etc.

## Before posting

Check the finished body:

- All three sections are there, and what the repository requires.
- Summary has a visual.
- Evidence has a before and an after, or says why not.
