# Wind-down report

Use this structure. Fill every section. If a section is empty, say so.

```markdown
## persist-mode report

- run: <run-id>
- stopped because: deadline | cap | scope complete | user stop | no eligible item | blocker
- autonomy: <mode>
- review: independent | self-reviewed, not independent | mixed
- merge: left open | merged <sha> (only if allowed)

### Done and verified
- <item> @ <sha> — checks: <commands and exit codes> — review: <label>

### Open PRs
- <url> @ <sha>

### Parked
- <item> — <reason>

### Waiting for the user
- <decision or approval>

### Decisions made under the autonomy mode
- <decision>

### Gates
- plan approval: yes | no
- verification: run | not run (<why>)
- review: <label>
- gate integrity: unchanged | weakened (<what>)
- anything not actually run: <list, or none>

### Ledger
- <path>
```

Honesty rules:

- Do not list an item as done unless checks ran on that SHA and review closed medium-or-above
  findings.
- Do not describe self-review as independent.
- Do not claim this skill was trial-run in a harness unless that run happened.
- Leave unfinished work uncommitted in its worktree. Do not clean it up with destructive git
  commands.
