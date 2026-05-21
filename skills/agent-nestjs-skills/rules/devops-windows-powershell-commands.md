---
title: Use PowerShell Syntax, Not CMD, for Node Tooling on Windows
impact: LOW-MEDIUM
impactDescription: Prevents "syntax error" failures that masquerade as broken toolchains
tags: devops, windows, powershell, shell, npm
---

## Use PowerShell Syntax, Not CMD, for Node Tooling on Windows

On modern Windows (10/11), the default shell in VS Code, Windows Terminal, and most IDE terminals is **PowerShell**, not the legacy **Command Prompt (CMD)**. The two shells have *different* syntax for the same operations. Pasting CMD-era commands into a PowerShell prompt produces parser errors that look like the tool is broken — but the tool is fine; the shell rejected the command before the tool ever saw it.

This trips up NestJS / Node setups specifically because half of the troubleshooting recipes on the internet are CMD one-liners written for older Windows or for `cmd.exe` shells inside CI scripts.

**Incorrect (CMD syntax pasted into PowerShell):**

```powershell
# PowerShell prompt — these are CMD-only and will fail:
rd /s /q node_modules           # "rd : A positional parameter cannot be found..."
del package-lock.json            # works (alias), but...
del /f /q package-lock.json      # "/f : The term '/f' is not recognized..."
set NODE_ENV=production && npm start
#  ^ "&&" was a CMD chain operator. Windows PowerShell 5.1 has NO pipeline chain
#    operators — this is a parser error. PowerShell 7+ added them, but VS Code's
#    default terminal on Windows is often 5.1.
type package.json | findstr nestjs
#  ^ findstr is a CMD utility; PowerShell's Select-String is what you want
```

**Correct (PowerShell equivalents):**

```powershell
# Remove a directory tree (the rd /s /q equivalent):
Remove-Item -Recurse -Force node_modules

# Remove a file, suppressing "not found" errors:
Remove-Item package-lock.json -ErrorAction SilentlyContinue

# Set an env var for THIS process only:
$env:NODE_ENV = 'production'
npm start

# Set an env var inline for one command (the closest equivalent to bash `VAR=x cmd`):
$env:NODE_ENV = 'production'; npm start

# Chain commands conditionally (PowerShell 5.1 — no `&&`):
npm run build; if ($?) { npm run start:prod }

# Chain commands conditionally (PowerShell 7+ supports `&&` and `||`):
npm run build && npm run start:prod

# Search file contents:
Select-String -Path package.json -Pattern 'nestjs'
```

### Quick translation table

| CMD / bash idiom              | PowerShell equivalent                             |
|-------------------------------|---------------------------------------------------|
| `rd /s /q dir`                | `Remove-Item -Recurse -Force dir`                 |
| `del /f /q file`              | `Remove-Item file -Force`                         |
| `type file`                   | `Get-Content file`                                |
| `findstr pattern file`        | `Select-String -Pattern pattern -Path file`       |
| `where node`                  | `(Get-Command node).Source`                       |
| `set VAR=value`               | `$env:VAR = 'value'`                              |
| `set VAR=value && cmd`        | `$env:VAR = 'value'; cmd`                         |
| `cmd1 && cmd2` (CMD)          | `cmd1; if ($?) { cmd2 }` (PS 5.1) / `cmd1 && cmd2` (PS 7+) |
| `cmd > NUL 2>&1`              | `cmd *> $null`                                    |
| `dir`                         | `Get-ChildItem` (alias `ls` also works)           |

### How to tell which shell you're in

```powershell
$PSVersionTable.PSVersion   # PowerShell — prints a version
# vs.
echo %PSVersionTable%       # CMD — prints literally "%PSVersionTable%"
```

If `$PSVersionTable.PSVersion` returns anything, you are in PowerShell and CMD syntax will not work. If you must run a CMD-style script, invoke it explicitly: `cmd /c "rd /s /q node_modules"` — but prefer the native PowerShell form.

### Why this matters for NestJS workflows

The day-to-day NestJS dev loop on Windows hits the shell constantly: `npm install`, deleting `node_modules`, setting `NODE_ENV`, running `docker compose up`, chaining `npm run build && npm run start:prod`. Every one of those benefits from native PowerShell syntax. Mixing CMD idioms in produces failures that *look* like Node or NestJS misbehaving — wasting troubleshooting cycles on the wrong layer of the stack.

Reference: [PowerShell docs — about_Comparison_Operators and about_Pipeline_Chain_Operators](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_pipeline_chain_operators)
