# Agent brain

Shared memory for coding agents working on stainlex. Each file holds one fact an earlier agent learned: how the
maintainer likes to work, how work runs on this project, the project's state and decisions, pitfalls that already
bit someone, and where things live. Read it before you start, search it when you're unsure, and add to it when you
learn something the next agent will need.

**Start here:**
1. [AGENTS.md](AGENTS.md) holds the ten rules every agent follows on this project.
2. [INDEX.md](INDEX.md) lists every memory, grouped by area.
3. Search for anything specific (below).

## Search

**qmd** (recommended; open source, runs locally): https://github.com/tobi/qmd

```sh
npm install -g @tobilu/qmd
qmd collection add agent-brain/memories --name stainlex-brain   # once, from the repo root
qmd update                                                        # after memories change
qmd search "push policy"          # keyword search (BM25), works with no models
qmd query "why must installs be clean on the website"   # hybrid + rerank; downloads local models on first use
```

Agents in this repo also get qmd as an MCP tool: `.mcp.json` at the repo root registers `qmd mcp`. Claude Code
asks once to approve the project server.

**Fallback, with nothing to install:**

```sh
agent-brain/bin/brain-search push policy           # sh: ripgrep or grep
pwsh agent-brain/bin/brain-search.ps1 push policy  # PowerShell
```

Plain ripgrep also works: `rg -i "h3" agent-brain/memories`.

## Layout

| Folder | Holds |
|---|---|
| `memories/preferences/` | How the maintainer works: planning, code style, git, communication, UI taste |
| `memories/process/` | How work runs: the subagent loop, ledgers, lanes, gates, push policy, CI, decisions |
| `memories/project/` | Stainlex state: phases, the decisions digest, phase 3 scope, parity, licence, competitors |
| `memories/pitfalls/` | Things that went wrong, and the fix |
| `memories/reference/` | Where things live: repo map, wiki map, commands, brand, website repo and stack |
| `memories/website/` | The marketing site: design system, hero, motion, SEO, content, docs, follow-ups |

## Adding or updating a memory

Each file is one fact, at `memories/<area>/<id>.md`:

```markdown
---
id: pitfall-example              # equals the file name
title: "One line saying the fact"   # quote titles (colons are common)
type: pitfall                    # preference | process | project | pitfall | reference | website
tags: [website, nuxt]
updated: 2026-12-09
source: "where and when it was learned"
related: [other-id]              # optional
---
The fact. Then **Why:** and **How to apply:** lines when they help. Link others as [[other-id]].
```

Rules:
- **One fact per file**, kept under 120 lines.
- **Update an existing memory** rather than adding a near-duplicate.
- **Delete memories that turn out wrong.**
- **Point to the wiki or a repo** for detail instead of copying it.
- **Never write personal data, secrets, or anything about other companies.** This folder ships in a public repo.

Then rebuild the index and run the checks:

```sh
node agent-brain/bin/brain-index.mjs          # rebuilds INDEX.md and checks everything
node agent-brain/bin/brain-index.mjs --check  # check only
```

The check fails on:
- missing front-matter, or an id that doesn't match its file name;
- duplicate ids, or links to unknown ids;
- files that are too long, or CRLF line endings;
- privacy-scan hits: emails, personal paths, tokens, private keys, and the private names listed in a local,
  git-ignored `agent-brain/.private-terms` file (one term per line).

## Provenance

The first 80 memories were written on 2026-12-09, at the close of stainlex phase 2, by the agent that ran phase 2
and built the website. [PLAN.md](PLAN.md) holds the plan the maintainer approved.
