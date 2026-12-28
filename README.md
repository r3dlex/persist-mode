# persist-mode

[![CI](https://github.com/r3dlex/persist-mode/actions/workflows/ci.yml/badge.svg)](https://github.com/r3dlex/persist-mode/actions/workflows/ci.yml)

An [Agent Skill](https://agentskills.io) for persistent, long-running coding work. It carries an
approved task or ticket list through planning, shipping, verification, and review until the
project's checks pass, a budget or deadline ends, or a blocker needs the user. It is packaged
for Claude Code, OpenAI Codex, GitHub Copilot, Cursor, Gemini CLI, Google Antigravity, and
OpenCode.

The skill is named `persist-mode` so it does not collide with broomva's existing
[`persist`](https://github.com/broomva/skills/tree/main/skills/orchestration/persist) skill.

## Status

This skill has **not** yet been trial-run in Claude Code, Codex, Copilot, Cursor, Gemini CLI,
Antigravity, or OpenCode. The repo packages a procedure, installers, and validation. It does not
claim harness evidence that does not exist.

## What it does

Ask for a long-running run, or invoke `/persist-mode <task>`. The agent then:

1. Records scope, a deadline, item and attempt caps, and merge off by default.
2. Takes an autonomy mode the human chooses: `autonomous`, `on-the-loop`, `in-the-loop`, or
   `hybrid`.
3. Writes a plan. Shipping waits until the plan is approved. In `autonomous` and
   `on-the-loop`, independent review can approve the plan; in `in-the-loop`, or when the user
   kept plan approval, the user approves it. If no separate reviewer can start, the user is
   asked. The plan is never self-approved.
4. Loops: do the next approved step, run the project's checks, review, record.
5. Winds down with an honest report: verified SHAs, open PRs, parked work, waiting decisions,
   and whether review was independent.

Mandatory gates are never skipped: plan approval, verification on the current head, review,
gate-integrity against a launch baseline, and merge only when the user allowed it. See
[the skill](skills/persist-mode/SKILL.md).

## What this adds

A generic "keep going until verified, with a ledger and a budget" loop already exists in public
skills and harness features. persist-mode is the governance layer around that loop:

- planning followed by approval before shipping, with approval following the autonomy mode
- autonomy modes chosen by the human; by default the mandate covers planning decisions, and
  the human can keep any of them
- independent review of plans and changes; labelled **self-reviewed, not independent** fallback
  for changes only
- a ledger in the git directory, never committed, with secrets kept out
- no destructive git commands
- gate-integrity checks, merge off by default, and an honest wind-down report

Closest prior work, credited without copying their text:

- [broomva `persist`](https://github.com/broomva/skills/tree/main/skills/orchestration/persist):
  restart loop, budgets, success by exit code. External driver. Name collision if this skill
  were also called `persist`.
- [nima-karami `autonomous-build-loop`](https://github.com/nima-karami/agentic-development/blob/main/skills/autonomous-build-loop/SKILL.md):
  closest match in substance (ledger, budgets, independent review, attempt cap, gate baseline).
  It composes its own stage skills and can merge verified branches itself.
- Ralph-style loops, including
  [Anthropic ralph-loop](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/ralph-loop):
  keep a session going until a stop condition, usually in one harness or via a shell driver.

More context: [skills/persist-mode/references/prior-art.md](skills/persist-mode/references/prior-art.md).

## Fuller gated workflow

This repo is independent of [r3dlex/superman](https://github.com/r3dlex/superman). That link is
a reference to a fuller gated workflow: plan approval recorded outside the chat, merge-blocking
gates on the head SHA, and approval by a separate review identity. persist-mode does not depend
on Superman, and any stricter workflow the project already uses still applies.

## Pairing with deepen-prompt

[deepen-prompt](https://github.com/r3dlex/deepen-prompt) sharpens a task before a long run.
persist-mode carries that task through. The essay is
[Stop asking your AI for more. Ask it to go deeper.](https://medium.com/@r3dtuxedo/stop-asking-your-ai-for-more-ask-it-to-go-deeper-3090bce87009).
Either skill can be used alone. persist-mode does not require deepen-prompt.

## Install

Plugin install, with no Node, npm, Python, or other skill required. Each harness
loads the same `skills/persist-mode/` tree.

Claude Code:

```bash
claude plugin marketplace add r3dlex/persist-mode
claude plugin install persist-mode@persist-mode
```

Codex:

```bash
codex plugin marketplace add r3dlex/persist-mode
codex plugin add persist-mode@persist-mode
```

OpenCode V2 (`@opencode/cli`):

```bash
opencode plugin add github:r3dlex/persist-mode
```

The plugin entry is `index.js`. It imports only Node builtins. On V2 it registers
the canonical `skills/persist-mode/SKILL.md` with autoinvoke off, and a
`/persist-mode` command that starts that skill with the user's prompt. The root
`package.json` has no dependencies, so the install does not pull in CI tooling
and does not run a build.

Copy install, for tools that are not using the plugin path above:

macOS / Linux:

```bash
git clone https://github.com/r3dlex/persist-mode.git
cd persist-mode
./install.sh                      # Claude Code + the shared ~/.agents/skills dir
./install.sh --tool cursor,gemini # specific tools
./install.sh --all --symlink      # everything, as symlinks to this checkout
./install.sh --list               # show tools and paths
./install.sh --tool claude --uninstall
```

Windows (PowerShell 5.1 or 7+); paths go under `%USERPROFILE%`:

```powershell
git clone https://github.com/r3dlex/persist-mode.git
cd persist-mode
.\install.ps1                          # Claude Code + %USERPROFILE%\.agents\skills
.\install.ps1 -Tool cursor,gemini      # specific tools
.\install.ps1 -All -Symlink            # symlinks (needs Developer Mode or admin; falls back to a junction)
.\install.ps1 -List                    # show tools and paths
.\install.ps1 -Tool claude -Uninstall
.\install.ps1 -DryRun                  # print actions only
```

If script execution is blocked, run `powershell -ExecutionPolicy Bypass -File .\install.ps1 ...` once.
The flags map one to one: `--tool`/`-Tool`, `--all`/`-All`, `--symlink`/`-Symlink`,
`--uninstall`/`-Uninstall`, `--dry-run`/`-DryRun`, `--list`/`-List`.

`~/.agents/skills` (`%USERPROFILE%\.agents\skills` on Windows) is read by Codex, Copilot, Cursor, Gemini CLI, and OpenCode, so the default
install covers most tools at once. Installing into several dirs for the same tool may make the
skill appear twice there.

The skill sets `disable-model-invocation: true` so Claude Code does not start a long run on its
own. Codex reads `agents/openai.yaml` with `policy.allow_implicit_invocation: false` for the
same effect. Invoke it by name.

### Claude Code

- Skill: `~/.claude/skills/persist-mode/SKILL.md` (`./install.sh --tool claude`), or per project
  in `.claude/skills/`.
- Plugin marketplace (this repo is both a marketplace and a plugin):
  ```
  /plugin marketplace add r3dlex/persist-mode
  /plugin install persist-mode@persist-mode
  ```
- Invoke: `/persist-mode <task>` (or `/persist-mode:persist-mode` when installed as a plugin).

### OpenAI Codex

- Plugin: `codex plugin marketplace add r3dlex/persist-mode`, then `codex plugin add persist-mode@persist-mode`. The repo marketplace is `.agents/plugins/marketplace.json`. The portable manifest is root `plugin.json`; `.codex-plugin/plugin.json` remains the compatibility manifest and points at `./skills/`.
- Skill copy: `~/.agents/skills/persist-mode/` (`./install.sh --tool codex`), or `.agents/skills/` in a repo.
- Invoke: `$persist-mode`. Implicit invocation is disabled in `agents/openai.yaml`.

### GitHub Copilot (CLI, cloud agent, VS Code agent mode, JetBrains)

- Skill: `~/.copilot/skills/` or `~/.agents/skills/` (`./install.sh --tool copilot`); per project in
  `.github/skills/`, `.claude/skills/`, or `.agents/skills/`.
- Prompt file (VS Code): copy `adapters/copilot/prompts/persist-mode.prompt.md` into your repo's
  `.github/prompts/` and run `/persist-mode` in chat.

### Cursor

- Skill: `~/.cursor/skills/` (`./install.sh --tool cursor`) or `.cursor/skills/` / `.agents/skills/`
  per project. Invoke with `/persist-mode`. (Cursor also reads `~/.claude/skills` and
  `~/.agents/skills`, so the default install already works.)

### Gemini CLI

- Skill: `~/.gemini/skills/` or `~/.agents/skills/`; plus a custom command
  `~/.gemini/commands/persist-mode.toml` (`./install.sh --tool gemini`). Run `/persist-mode <task>`.
- Or: `gemini skills install https://github.com/r3dlex/persist-mode.git --path skills/persist-mode`

### Google Antigravity

- App/IDE global skills: `~/.gemini/config/skills/`; Antigravity CLI: `~/.gemini/antigravity-cli/skills/`
  (`./install.sh --tool antigravity`). Per workspace: `.agents/skills/`. Invoke with `/persist-mode`.

### OpenCode

- V2 plugin: `opencode plugin add github:r3dlex/persist-mode`. `index.js` registers the canonical skill and the `/persist-mode` command. The skill stays explicitly invoked.
- V1 (`opencode-ai` 1.x): the same entry's `server()` config hook adds the `skills/` directory and the `persist-mode` command. V1 `opencode plugin` installs an npm module name, not a git URL.
- Copy install remains available: `./install.sh --tool opencode` copies the skill to `~/.config/opencode/skills/persist-mode/` and the command to `~/.config/opencode/commands/persist-mode.md`.
- Run `/persist-mode <task>`.

## Repository layout

```
skills/persist-mode/SKILL.md       canonical skill (edit this)
skills/persist-mode/references/    ledger, autonomy, gates, report, prior art
skills/persist-mode/agents/        Codex openai.yaml (explicit invocation only)
adapters/                          GENERATED command/prompt files (OpenCode, Copilot, Gemini CLI)
.claude-plugin/                    Claude Code plugin + marketplace manifests
plugin.json                        Agent Plugins manifest used by Codex
.codex-plugin/plugin.json          Codex compatibility manifest
.agents/plugins/marketplace.json   Codex repo marketplace
index.js                           OpenCode plugin entry (no package imports)
package.json                       OpenCode package manifest, no dependencies
install.sh / install.ps1           installers for macOS/Linux and Windows (same flags)
tools/                             CI-only TypeScript tooling and lockfile
tools/scripts/build-adapters.ts    regenerates adapters/ from SKILL.md (--check in CI)
tools/scripts/validate-skill.ts    checks frontmatter, plugin manifests, and the OpenCode entry
tools/scripts/test-install.ts      tests install.sh / install.ps1 in a temporary HOME
docs/                              Reddit and LinkedIn launch-post drafts
```

## Contributing

Edit only `skills/persist-mode/`. Tooling is TypeScript with strict types, run directly by Node 22.18+
(native type stripping, no build step):

```bash
cd tools
npm ci
npm run build              # regenerate adapters/
npm test                   # tsc --noEmit, validate, sync check, install.sh test
npm run test:install:ps1   # install.ps1 test (needs pwsh)
```

CI type-checks, validates the skill and plugin manifests, fails if `adapters/` is out of sync
with the skill, and tests `install.sh` on Ubuntu and macOS and `install.ps1` on Windows.
Installing the plugin does not run that tooling.

## License

MIT, see [LICENSE](LICENSE).
