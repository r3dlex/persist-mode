/// <reference path="../rules.d.ts" />

export default {
  rules: {
    "no-runtime-deps": {
      description: "The root package declares no runtime dependencies",
      async check(ctx) {
        const pkg = (await ctx.readJSON("package.json")) as Record<string, unknown>;
        for (const field of ["dependencies", "optionalDependencies", "peerDependencies", "devDependencies"]) {
          const value = pkg[field];
          if (value === undefined) continue;
          const names = typeof value === "object" && value !== null ? Object.keys(value) : ["<invalid>"];
          for (const name of names) {
            ctx.report.violation({
              message: `Root package.json must not declare ${field} (${name})`,
              file: "package.json",
              fix: "Keep plugin installs dependency-free and put tooling in tools/package.json",
            });
          }
        }
      },
    },
    "typescript-only": {
      description: "No JavaScript, shell, Python, or PowerShell source is tracked",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          if (!/\.(?:js|mjs|cjs|sh|py|ps1)$/u.test(file)) continue;
          ctx.report.violation({
            message: "Only TypeScript source is allowed",
            file,
            fix: "Rewrite the file in TypeScript",
          });
        }
      },
    },
    "exec-boundary": {
      description: "child_process is imported only by src/exec.ts, and shell mode stays off",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          if (!file.endsWith(".ts")) continue;
          const text = await ctx.readFile(file);
          if (file !== "src/exec.ts" && /(?:node:)?child_process/u.test(text)) {
            ctx.report.violation({
              message: "child_process may be imported only from src/exec.ts",
              file,
              fix: "Call run() from src/exec.ts",
            });
          }
          if (/shell:\s*true/u.test(text)) {
            ctx.report.violation({
              message: "shell: true is forbidden",
              file,
              fix: "Spawn an argv array with shell: false",
            });
          }
        }
      },
    },
    "skill-budget": {
      description: "persist-mode stays user-invoked and within its line budget",
      async check(ctx) {
        const file = "skills/persist-mode/SKILL.md";
        const text = await ctx.readFile(file);
        const lines = text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
        if (lines > 200) {
          ctx.report.violation({
            message: `persist-mode has ${lines} lines; the budget is 200`,
            file,
            fix: "Move detail into references/",
          });
        }
        if (!/^disable-model-invocation:\s*true\s*$/mu.test(text)) {
          ctx.report.violation({
            message: "persist-mode must set disable-model-invocation: true",
            file,
            line: 1,
            fix: "Add disable-model-invocation: true to the frontmatter",
          });
        }
      },
    },
    "no-inline-suppression": {
      description: "Inline gate suppressions are forbidden",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          if (file.startsWith(".archgate/")) continue;
          const text = await ctx.readFile(file);
          if (/archgate-ignore|biome-ignore|trivy:ignore|deno-coverage-ignore/u.test(text)) {
            ctx.report.violation({
              message: "Inline suppression is forbidden",
              file,
              fix: "Remove the directive and fix the finding",
            });
          }
        }
      },
    },
    "tsrs-pin": {
      description: "tools/package.json pins tsrs and typescript exactly, and CI runs tsrs --noEmit",
      async check(ctx) {
        const pkg = (await ctx.readJSON("tools/package.json")) as { devDependencies?: Record<string, string> };
        for (const name of ["tsrs", "typescript"]) {
          const version = pkg.devDependencies?.[name];
          if (version !== undefined && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(version)) continue;
          ctx.report.violation({
            message: `devDependencies.${name} must be an exact version`,
            file: "tools/package.json",
            fix: "Pin the same exact version Superman uses",
          });
        }
        const workflow = await ctx.readFile(".github/workflows/ci.yml");
        if (!workflow.includes("tsrs --noEmit") || /tsrs --fast|TSRS_FAST/u.test(workflow)) {
          ctx.report.violation({
            message: "CI must run tsrs --noEmit and must not enable tsrs fast mode",
            file: ".github/workflows/ci.yml",
            fix: "Run tsrs --noEmit",
          });
        }
      },
    },
    "no-trivy-ignore": {
      description: "No Trivy ignore or config file exists",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          if (!/(?:^|\/)(?:\.trivyignore(?:\.yaml)?|trivy\.ya?ml)$/u.test(file)) continue;
          ctx.report.violation({
            message: "Trivy ignore and config files are not allowed",
            file,
            fix: "Delete the file and fix the finding",
          });
        }
      },
    },
    "no-sensitive-knowledge": {
      description: "Docs and skills contain no recognizable secrets or personal data",
      async check(ctx) {
        const credential =
          /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16})\b/u;
        const personal = /\b[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,253}\.[A-Z]{2,63}\b/iu;
        for (const file of ctx.scopedFiles) {
          const lines = (await ctx.readFile(file)).split(/\r?\n/u);
          for (let i = 0; i < lines.length; i++) {
            const line = lines[i] ?? "";
            if (!credential.test(line) && !personal.test(line)) continue;
            ctx.report.violation({
              message: "Secret or personal data is forbidden",
              file,
              line: i + 1,
              fix: "Remove the value",
            });
          }
        }
      },
    },
    "no-release-age-exclude": {
      description: "Manifests never declare minimumReleaseAgeExclude",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          if (!/(?:^|\/)(?:package\.json|\.npmrc|pnpm-workspace\.ya?ml)$/u.test(file)) continue;
          const text = await ctx.readFile(file);
          if (/minimumReleaseAgeExclude|minimum-release-age-exclude/u.test(text)) {
            ctx.report.violation({
              message: "minimumReleaseAgeExclude is forbidden",
              file,
              fix: "Remove the exclude",
            });
          }
        }
      },
    },
    "per-runner-install": {
      description: "Workflows isolate pnpm and tool installs under runner temp",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          const text = await ctx.readFile(file);
          if (!text.includes("pnpm/action-setup@")) continue;
          const dest = "dest: $" + "{{ runner.temp }}/setup-pnpm-";
          if (!text.includes(dest) || !text.includes("npm_config_cache:")) {
            ctx.report.violation({
              message: "pnpm setup must use a per-run runner.temp dest and npm cache",
              file,
              fix: "Set dest and npm_config_cache under runner.temp with run id and attempt",
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
