# Wind-down report

Use this structure. Fill every section. If a section is empty, say so.

```markdown
## persist-mode report

- run: <run-id>
- stopped because: deadline | cap | scope complete | user stop | no eligible item | blocker
- autonomy: <mode>
- plan approval: independent-review | user | not approved
- change review: independent | self-reviewed, not independent | mixed
- merge: left open | merged <sha> (only if allowed)

### Done and verified
- <item> @ <sha> — checks: <commands and exit codes> — review: <label>

### Open PRs
- <url> @ <sha>

### Parked
- <item> — <reason>

### Held by a kept decision
- <item or dependent> — <kept decision>

### Waiting for the user
- <decision or approval>

### Decisions made under the autonomy mode
- agent: <decision>
- user: <decision the user actually made>

### Gates
- plan approval: <path> — approved | waiting | not run (<why>)
- verification: run | not run (<why>)
- change review: <label>
- gate integrity: unchanged | weakened (<what>)
- anything not actually run: <list, or none>

### Ledger
- <path>
```

Honesty rules:

- Do not list an item as done unless checks ran on that SHA and review closed medium-or-above
  findings.
- Do not describe self-review as independent.
- Do not describe a plan as independently approved unless a separate reviewer approved it.
- Do not attribute a decision to the user that the user did not make.
- Do not claim this skill was trial-run in a harness unless that run happened.
- Leave unfinished work uncommitted in its worktree. Do not clean it up with destructive git
  commands.
