# Autonomy modes

The human chooses the mode at launch. If none is named, ask once and wait.

| Mode | What the agent may decide | What still waits for the user |
| --- | --- | --- |
| `autonomous` | Implementation choices inside the approved plan | Plan approval, kept decisions, merge (unless allowed), anything that widens scope |
| `on-the-loop` | Same as autonomous, and report each decision as it is made | Same waits as autonomous |
| `in-the-loop` | Nothing material without asking | Every decision point, plus the waits above |
| `hybrid` | A named mode per phase (for example `in-the-loop` while planning, `on-the-loop` while shipping) | Plan approval, kept decisions, and any phase the user marked as waiting |

## Kept decisions

The user may keep any decision: a library choice, a public API, a migration, a merge, a
release. Record each kept decision in the ledger. A kept decision waits in every mode,
including `autonomous`.

## What autonomy never covers

- Approving the plan
- Skipping a mandatory gate
- Weakening a check
- Changing budgets, permissions, or merge rules
- Recording a decision the user did not make
- Merging when merge was left off

If the mode is unclear after one question, stay `in-the-loop` until the user names a mode.
