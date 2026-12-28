---
Status: accepted
---

# Quality gates

persist-mode keeps the same quality bar as the referenced Superman workflow, without depending on the Superman CLI.

- The published plugin has no runtime dependencies.
- Source is TypeScript. Shell, Python, PowerShell, and JavaScript source files are not tracked.
- Child processes go through `src/exec.ts` and never through a shell.
- Typecheck uses the pinned `tsrs --noEmit`.
- Inline gate suppressions and Trivy ignore files are forbidden.
- Skills set `disable-model-invocation: true` and stay within the line budget.
- CI installs pnpm and checksum-locked tools in per-run temporary directories.
- `minimumReleaseAgeExclude` is forbidden.
- Tracked docs and skills contain no recognizable secrets or personal data.
- TypeScript source contains no prose comments.
- Self-hosted CI skips pull requests whose head repository is not this repository.
- Linux ARM64 builds Archgate from the pinned upstream source archive.
- Mutation testing uses a blocking score threshold and runs on GitHub-hosted ubuntu-24.04.
- Generated adapters must match `skills/persist-mode/SKILL.md`.
