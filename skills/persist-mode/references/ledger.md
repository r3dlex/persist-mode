# Ledger template

Write this file at launch. Update it after every step. It is a memory aid, never evidence.

Path in a git repo:

```text
$(git rev-parse --path-format=absolute --git-common-dir)/persist-mode/<run-id>.md
```

Outside git, use a file under the OS temp directory and tell the user the path.

```markdown
# persist-mode run <run-id>

## Setup
- started: <ISO-8601>
- deadline: <ISO-8601> (advisory)
- scope: <task, tickets, or spec>
- autonomy: autonomous | on-the-loop | in-the-loop | hybrid (<phase map>)
- merge: off | allowed
- caps: items=<n> open-prs=<n> attempts=<n> replans=<n>
- verification: <commands>
- baseline: <paths or hashes of test, lint, CI, and gate config>

## Plan
- status: draft | waiting-review | waiting-user | approved
- approved-by: independent-review | user | empty
- approval-path: <mode and whether plan approval was kept>
- items:
  - id: <id>
    title: <title>
    status: pending | in-progress | parked | done | held
    held-by: <kept decision, or empty>
    prereqs: <ids>
    branch: <name>
    sha: <sha or empty>
    attempts: <n>
    review: independent | self-reviewed, not independent | pending

## Tried and failed
- <item>: <approach> — <why it failed>

## Checks
- <command> @ <sha>: exit <code>

## Review
- plan: <finding> — fixed | withdrawn (<reason>) | answered
- <item> @ <sha>: <finding> — fixed | withdrawn (<reason>) | answered

## Decisions
- agent: <decision> (<mode>)
- user: <decision the user actually made>
- waiting: <decision kept for the user>
- kept: <decision the user reserved; items and dependents held>

## Next
- <one line>
```

Rules:

- Pointers and decisions only. No secrets, tokens, passwords, or private data.
- Redact secrets from any copied command output before it lands here.
- A check result belongs here only after the command ran and its exit code was read directly.
- Record agent decisions as the agent's. Never attribute a decision to the user that the user
  did not make.
- A kept decision holds only the affected items and their dependents.
- On resume, re-read this file, then re-check branches, worktrees, commits, PRs, and CI.
