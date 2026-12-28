# Autonomy modes

The human chooses the mode at launch. If none is named, ask once and wait.

By default the run's mandate covers all planning decisions. The human can keep any of them.
An agent-independent review can stand in for the user's approval of a plan.

| Mode | What the agent may decide | How the plan is approved | What still waits for the user |
| --- | --- | --- | --- |
| `autonomous` | Planning decisions and implementation choices inside the approved scope | Independent review of the plan, unless the user kept plan approval or a specific planning decision | Kept decisions, merge (unless allowed), anything that widens scope |
| `on-the-loop` | Same as autonomous, and report each decision and the approved plan as it goes | Same as autonomous | Same waits as autonomous |
| `in-the-loop` | Nothing material without asking | The user approves the plan | Every decision point, plus the waits above |
| `hybrid` | A named mode per phase | The planning phase uses that phase's mode: independent review when the phase is `autonomous` or `on-the-loop`; the user when the phase is `in-the-loop` | Kept decisions, and any phase the user marked as waiting |

## Plan approval

Planning is mandatory. Shipping waits until the plan is approved.

- In `autonomous` and `on-the-loop`, and in a `hybrid` planning phase set to either, a fresh
  read-only reviewer checks the plan against the scope, budgets, prerequisites, and
  verification. The user is not asked unless they kept plan approval or a specific planning
  decision.
- In `in-the-loop`, or when the user kept plan approval, the user approves the plan.
- If no separate reviewer can be started, do not self-approve the plan. Ask the user to
  approve it. The labelled self-review fallback is for changes only.
- A replan within the replan cap uses the same approval path for that mode. Past the cap,
  park the affected items and ask.

## Kept decisions

The user may keep any decision: plan approval, a planning choice, a library choice, a public
API, a migration, a merge, a release. Record each kept decision in the ledger. A kept
decision waits in every mode, including `autonomous`. It holds only the affected items and
their dependents. Other eligible work continues.

## What autonomy never covers

- Skipping a mandatory gate
- Weakening a check
- Widening scope
- Changing budgets, permissions, or merge rules
- Attributing a decision to the user that the user did not make
- Merging when merge was left off

Decisions the agent makes under its mode are recorded as the agent's.

If the mode is unclear after one question, stay `in-the-loop` until the user names a mode.
