---
id: PM-001
title: Quality gates for the persist-mode skill package
domain: persist
rules: true
files:
  [
    "package.json",
    "tools/package.json",
    "index.ts",
    "src/**/*.ts",
    "tools/**/*.ts",
    "test/**/*.ts",
    "**/*.js",
    "**/*.mjs",
    "**/*.cjs",
    "**/*.sh",
    "**/*.py",
    "**/*.ps1",
    "skills/persist-mode/SKILL.md",
    ".trivyignore",
    ".trivyignore.yaml",
    "**/.trivyignore",
    "trivy.yaml",
    "trivy.yml",
    ".npmrc",
    "pnpm-workspace.yaml",
    ".github/workflows/*.yml",
    "docs/**/*.md",
    "skills/**/*.md",
  ]
---

Source: docs/adr/0001-quality-gates.md

## Context

The plugin is installed from this repository. Runtime dependencies, non-TypeScript helpers, and waived scanners would weaken that install.

## Decision

The rules in the companion file enforce the decisions in the source ADR.

## Consequences

A failing rule blocks CI. There is no inline waiver.
