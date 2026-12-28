# Reddit post draft

Draft only. Do not publish from this repository.

## Suggested subreddits

1. **r/ClaudeAI**: showcase posts are allowed under Rule 7 if you say you built it, explain what it
   does and how Claude/Claude Code helped, say it's free, keep marketing language minimal, and use
   no referral links. Feed posts need OP karma above 100. Use the Showcase/project flair.
2. **r/ChatGPTCoding**: the skill is meant to work in Codex and Copilot as well as Claude Code.
   Check the sidebar's current self-promotion rules before posting.
3. **r/PromptEngineering**: text posts only, and posting is limited to approved users. Disclose
   ownership and make the post useful without the link.

Re-read each sub's sidebar before posting. Rules change.

## Title

I packaged a gated long-running coding loop as a free Agent Skill (plan approval, budgets, independent review)

## Body

Long-running agent runs fail in a familiar way. The model keeps going, then reports that it is done. The tests were skipped, narrowed, or never run. The plan changed without anyone approving it. Review was the same model congratulating itself.

Public skills and harness features already cover pieces of this: ledgers, budgets, Ralph-style loops, `/goal`. broomva already ships a skill named `persist`. nima-karami's `autonomous-build-loop` is the closest match in substance. I did not want another generic "keep going" loop, and I did not want the name collision, so this skill is called `persist-mode`.

What I wanted in one Markdown skill:

- a deadline and caps, recorded at launch
- autonomy modes the human chooses (`autonomous`, `on-the-loop`, `in-the-loop`, `hybrid`)
- planning, then approval, then shipping; in autonomous and on-the-loop modes, independent review can approve the plan, and the plan is never self-approved
- mandatory gates that are never skipped to save time
- independent review of changes, or a result labelled **self-reviewed, not independent**; that fallback does not approve a plan
- a ledger in the git directory that is never committed and never holds secrets
- no destructive git commands
- a check that tests, lint, CI, and gate config were not weakened
- merge off by default
- an honest wind-down report

It is independent of my Superman repo. That link is a reference only, for a fuller gated workflow with merge-blocking gates on the head SHA and a separate review identity: https://github.com/r3dlex/superman

It pairs with deepen-prompt: deepen-prompt sharpens the task before a long run; persist-mode carries it through. https://github.com/r3dlex/deepen-prompt

Honest limit: I have not yet trial-run this skill in Claude Code, Codex, Copilot, Cursor, Gemini CLI, Antigravity, or OpenCode. Treat it as a packaged procedure, not as evidence from those harnesses.

It's free and MIT-licensed. `./install.sh` on macOS/Linux, `.\install.ps1` on Windows, or `/plugin marketplace add r3dlex/persist-mode` in Claude Code: https://github.com/r3dlex/persist-mode

I'd especially like reports from anyone who runs it on a real ticket list, including where the loop skipped a gate or treated a missing check as green.
