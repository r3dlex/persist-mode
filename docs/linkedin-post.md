# LinkedIn post draft

Draft only. Do not publish from this repository.

Long-running AI coding runs fail in a quiet way.

The agent keeps going. Then it says the work is done.

Sometimes the tests were never run. Sometimes the plan changed without approval. Sometimes "review" was the same model reading its own diff.

There are already good public loops for "keep going until verified." What I wanted was the governance around that loop:

→ a deadline and caps, recorded at launch
→ autonomy modes the human chooses
→ planning, then approval, then shipping; independent review can approve the plan in autonomous modes, and the plan is never self-approved
→ gates that are never skipped to save time
→ independent review of changes, or a result labelled as self-review; a plan is never self-approved
→ merge off by default
→ an honest wind-down report

I packaged that as an open-source Agent Skill named persist-mode, so it does not collide with an existing skill named persist.

It is independent of Superman. That link is a reference only, to the fuller gated workflow:
https://github.com/r3dlex/superman

It pairs with deepen-prompt: deepen-prompt sharpens the task before a long run; persist-mode carries it through.
https://github.com/r3dlex/deepen-prompt
https://medium.com/@r3dtuxedo/stop-asking-your-ai-for-more-ask-it-to-go-deeper-3090bce87009

Honest limit: the skill has not yet been trial-run in each harness. This is a packaged procedure, not a claim of evidence from Claude Code, Codex, Copilot, Cursor, Gemini CLI, Antigravity, or OpenCode.

Repo: https://github.com/r3dlex/persist-mode

#AI #SoftwareEngineering #AIAgents #DeveloperTools #CodeReview
