# Prior work

This skill is a Markdown loop for long-running coding work. Several public projects already
cover pieces of that idea. This note records what they contribute and what persist-mode adds.
It does not reproduce their text.

## Closest public work

- [broomva `persist`](https://github.com/broomva/skills/tree/main/skills/orchestration/persist)
  is a restart loop with on-disk state, iteration and wall-clock budgets, and success judged
  by an exit code or sentinel rather than the model's say-so. It is driven by an external
  program. The skill name `persist` is already taken there, which is why this skill is named
  `persist-mode`.
- [nima-karami `autonomous-build-loop`](https://github.com/nima-karami/agentic-development/blob/main/skills/autonomous-build-loop/SKILL.md)
  is the closest match in substance: a backlog loop, an on-disk ledger, time or scope
  budgets, independent review, an attempt cap, a gate baseline, and a final report. It
  composes its own stage skills and can merge verified branches itself.
- Ralph-style loops, including
  [Anthropic's ralph-loop plugin](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/ralph-loop)
  and script drivers such as
  [riccardogrin `looping-tasks`](https://github.com/riccardogrin/skills/blob/main/skills/looping-tasks/SKILL.md),
  keep a session going until a stop condition. They are usually tied to one harness or to a
  shell driver.
- Ledger and planning-memory skills keep state on disk across turns. Goal skills turn intent
  into a measurable finish line. Harness features such as `/goal` keep a model going. None of
  those, by themselves, is a portable gated run.

## What persist-mode adds

A generic "keep going until verified, with a ledger and a budget" loop already exists. This
skill is worth using when the run also needs:

1. Planning, then approval, then shipping. Plan approval follows the autonomy mode: independent
   review can stand in for the user's approval in `autonomous` and `on-the-loop`; the user
   approves in `in-the-loop` or when they kept plan approval. If no separate reviewer can
   start, the plan is not self-approved.
2. Autonomy modes chosen by the human. By default the mandate covers planning decisions. The
   human can keep any of them; a kept decision holds only the affected items and dependents.
3. Independent review as the approval basis for changes, with a labelled self-review fallback
   when no separate reviewer can start. That fallback does not approve a plan.
4. A ledger in the git directory, never committed, with secrets kept out, and no destructive
   git commands.
5. Gate-integrity checks against a launch baseline, merge off by default, and an honest
   wind-down report.

## Fuller gated workflow

[r3dlex/superman](https://github.com/r3dlex/superman) is the fuller gated workflow: plan
approval recorded outside the chat, merge-blocking gates on the head SHA, and approval by a
separate review identity. persist-mode does not depend on Superman and does not implement
those internals.

## Pairing with deepen-prompt

[deepen-prompt](https://github.com/r3dlex/deepen-prompt) sharpens a task before work starts.
persist-mode carries an approved task through a long run. Either skill can be used alone.

## Status

This skill has not yet been trial-run in Claude Code, Codex, Copilot, Cursor, Gemini CLI,
Antigravity, or OpenCode. Treat it as a packaged procedure, not as evidence from those
harnesses.
