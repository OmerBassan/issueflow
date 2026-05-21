---
title: Diagnose "Cannot find module" Before Wiping node_modules
impact: MEDIUM
impactDescription: Saves minutes-to-hours per incident and prevents the dependency-tree-corruption red herring
tags: devops, dependencies, npm, troubleshooting, nestjs-cli
---

## Diagnose "Cannot find module" Before Wiping node_modules

When TypeScript reports `TS2307: Cannot find module 'X'` or Node throws `MODULE_NOT_FOUND` for a NestJS app, the failure mode that *looks* dramatic ("dependency tree is corrupted, versions are mismatched") is almost always one of two flat, boring causes:

1. The package is imported in source code but **was never declared in `package.json`**.
2. The package is in `package.json` but `npm install` was never run (or `node_modules` is stale relative to `package-lock.json`).

Wiping `node_modules` only helps case 2 — and only when `package.json` is actually correct. If the import was never declared, the wipe accomplishes nothing and burns time. Diagnose first, then act.

This bites NestJS projects in particular because starter scaffolds frequently reference `@nestjs/config`, `@nestjs/throttler`, `@nestjs/schedule`, or `@nestjs/swagger` in example code without listing them as dependencies — the candidate is expected to add them.

**Incorrect (jumping straight to a wipe-and-reinstall):**

```powershell
# Symptom: nest start fails with "Cannot find module '@nestjs/config'"
# Reflexive response — assume the dep tree is broken:
Remove-Item -Recurse -Force node_modules
Remove-Item package-lock.json
npm install
# ...same error. Because @nestjs/config was never in package.json
# to begin with. Wipe accomplished nothing.
```

**Correct (verify the import is declared before touching node_modules):**

```powershell
# Step 1: grep the package out of the error and check package.json
#         (use rg / Select-String / Grep tool — read the file, do not guess)
#
# If the package is MISSING from package.json — add it and install just that:
npm install @nestjs/config
# (npm install with a name updates package.json AND node_modules together)

# If the package IS in package.json but not in node_modules — install:
npm install

# Only if both of the above leave node_modules in a genuinely inconsistent
# state (e.g., peer-dep warnings that won't resolve, partial installs) is
# a clean wipe justified:
Remove-Item -Recurse -Force node_modules
Remove-Item package-lock.json -ErrorAction SilentlyContinue
npm install
```

### Decision checklist

When you see `Cannot find module 'X'`:

1. **Is `X` listed in `package.json` (`dependencies` or `devDependencies`)?**
   - **No** → `npm install X` (and verify the version matches the NestJS major version — `@nestjs/*` v11 packages pair with `@nestjs/core` v11; `@nestjs/config` follows its own `^4.x` line, not `^11.x`).
   - **Yes** → continue.
2. **Does the folder `node_modules/X` exist?**
   - **No** → run `npm install`.
   - **Yes** → check for a version mismatch between the installed package and a transitive peer requirement (`npm ls X`). Only then consider a full wipe.

Never reach for `Remove-Item -Recurse -Force node_modules` as a first step. It is the equivalent of rebooting before reading the error message.

### NestJS-specific gotcha: `@nestjs/*` version alignment

NestJS sub-packages are released in lockstep with the framework major version, but a few packages have their own version line. When adding a missing dep, match the framework major:

| Package                | NestJS 10 line | NestJS 11 line |
|------------------------|----------------|----------------|
| `@nestjs/common`       | `^10.x`        | `^11.x`        |
| `@nestjs/core`         | `^10.x`        | `^11.x`        |
| `@nestjs/platform-*`   | `^10.x`        | `^11.x`        |
| `@nestjs/jwt`          | `^10.x`        | `^11.x`        |
| `@nestjs/passport`     | `^10.x`        | `^11.x`        |
| `@nestjs/typeorm`      | `^10.x`        | `^11.x`        |
| `@nestjs/config`       | `^3.x`         | `^4.x`         |
| `@nestjs/schedule`     | `^4.x`         | `^5.x`         |
| `@nestjs/throttler`    | `^5.x`         | `^6.x`         |

Mixing a v10 sub-package into a v11 project (or vice versa) is the *actual* version-conflict failure mode people invoke when they say "dependency tree is corrupted" — it produces real peer-dep warnings and CLI breakage. Resolve it by aligning every `@nestjs/*` entry to the same major, then reinstalling.

Reference: [npm install docs](https://docs.npmjs.com/cli/v10/commands/npm-install) · [NestJS migration guide](https://docs.nestjs.com/migration-guide)
