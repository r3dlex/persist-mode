# Gates and baseline

Mandatory gates, in order, never skipped:

1. **Plan approval.** Shipping waits until the plan is approved. Approval follows the
   autonomy mode:
   - `autonomous`, `on-the-loop`, or a `hybrid` planning phase set to either: a fresh
     read-only reviewer checks the plan against the scope, budgets, prerequisites, and
     verification. Ask the user only if they kept plan approval or a specific planning
     decision. `on-the-loop` reports the approved plan as it goes.
   - `in-the-loop`, or when the user kept plan approval: the user approves the plan.
   - If no separate reviewer can be started, do not self-approve the plan. Ask the user.
   - A replan within the replan cap uses the same path. Past the cap, park and ask.
2. **Verification.** Run the recorded commands on the current head. Read the exit code
   directly. A pipe, pager, or the model's summary is not a result.
3. **Review.** Independent review when a separate reviewer can be started. Otherwise a
   fresh-context self-audit labelled **self-reviewed, not independent**. That labelled
   fallback is for changes only, never for plan approval.
4. **Gate integrity.** Compare current check definitions with the launch baseline.
5. **Merge.** Off unless the user allowed it and the project's rules hold on that exact head.

## Baseline

At launch, record the files that define checks, for example:

- CI workflow files
- test, lint, typecheck, and build scripts named in `package.json`, `Makefile`, `AGENTS.md`,
  or `CLAUDE.md`
- lint and typecheck config
- required-check or branch-protection notes the repo documents

A later diff that deletes, skips, mocks, narrows, or lowers any of those definitions fails
the item, even if the remaining commands exit 0.

If no verification commands can be found, stop and ask. "No checks" is not green.

## When a gate cannot run

Park the item, record why, and ask the user. Do not skip the gate because the deadline is
near, a subagent is unavailable, or CI is slow. If change review cannot be independent, run
the labelled self-review fallback; do not omit review. If plan review cannot be independent,
ask the user to approve the plan; do not self-approve it.
