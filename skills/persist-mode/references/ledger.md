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
- status: draft | waiting-approval | approved
- approved-by: <user, or empty>
- items:
  - id: <id>
    title: <title>
    status: pending | in-progress | parked | done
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
- <item> @ <sha>: <finding> — fixed | withdrawn (<reason>) | answered

## Decisions
- made: <decision> (<mode>)
- waiting: <decision kept for the user>
- kept: <decision the user reserved>

## Next
- <one line>
```

Rules:

- Pointers and decisions only. No secrets, tokens, passwords, or private data.
- Redact secrets from any copied command output before it lands here.
- A check result belongs here only after the command ran and its exit code was read directly.
- On resume, re-read this file, then re-check branches, worktrees, commits, PRs, and CI.
