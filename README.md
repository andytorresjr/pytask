# pytask — Build Your Own CLI Tool

![JavaScript](https://img.shields.io/badge/JavaScript-ES2020-F7DF1E?style=flat&logo=javascript&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-14+-339933?style=flat&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)
![Build Your Own X](https://img.shields.io/badge/Build%20Your%20Own-CLI%20Tool-blue)

A full-featured task manager CLI built from scratch — custom argument parser, ANSI-colored table renderer, 9 subcommands, persistent JSON storage, and a stats dashboard. Zero external runtime dependencies.

## Commands

| Command | Description |
|---------|-------------|
| `pytask add "Buy milk" --priority high --due 2024-12-31 --tags shopping` | Add a task |
| `pytask list` | List all tasks (formatted table) |
| `pytask list --filter pending --priority high` | Filtered list |
| `pytask done <id>` | Mark task complete |
| `pytask delete <id>` | Delete a task |
| `pytask edit <id> --priority low` | Edit task fields |
| `pytask stats` | Dashboard: totals, overdue, by priority |
| `pytask export --format csv` | Export to CSV / JSON / Markdown |
| `pytask clear --done` | Remove all completed tasks |

## Quick Start

```bash
node cli.js add "Learn Node.js" --priority high --tags learning,js
node cli.js list
node cli.js done 1
node cli.js stats
```

```
ID  Task             Priority  Due         Status   Tags
──────────────────────────────────────────────────────────
1   Learn Node.js    HIGH      —           ✓ done   learning, js
```

## Implementation Highlights

- **Custom arg parser** — `--flag value`, boolean flags, positional args, unknown-flag errors
- **ANSI renderer** — colored priority badges, ✓/○ status icons, dynamic column widths
- **Persistent JSON** — `~/.pytask.json` read/write on every command; atomic write via temp-file swap
- **Stats dashboard** — overdue count, completion rate, breakdown by priority and tag

## What I Learned

- How CLI argument parsers tokenize `argv` into flags, options, and positional arguments
- ANSI escape codes for 256-color output and cursor control in terminal applications
- Why atomic file writes (write-then-rename) prevent data corruption on interrupted saves
- How to design subcommand dispatch with a command registry pattern

---

> Built as part of the [Build Your Own X](https://github.com/codecrafters-io/build-your-own-x) curriculum.
