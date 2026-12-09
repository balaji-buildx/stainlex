# Stainlex agent brain: shared memory folder plus search (approved 2026-12-09)

## Context

The user wants the context I've built up exported as markdown files that any future agent can search and understand,
so later agents "share my brain". That context covers their working style and preferences, plus everything learned
about stainlex: phase 2, the website, the brand, processes and pitfalls. It needs proper indexes and an easy,
open-source search tool.

**Decided with the user (2026-12-09):**
- **Location:** inside the stainlex repo, at `agent-brain/`.
- **Scope:** preferences plus stainlex. Other projects' specifics are excluded.
- **Search:** qmd, with a ripgrep fallback.

**Hard constraint: this folder ships in the stainlex repo**, which is headed to public. So:
- no personal data: no name, no email, no machine paths beyond the repo-relative;
- no names, code or business rules from other companies or projects;
- no secrets;
- preferences are written as generic engineering and collaboration rules ("the maintainer prefers…").

A pre-commit scan enforces this.

## Folder layout (`stainlex/agent-brain/`)

```
agent-brain/
  README.md            start here: what this is, how to search, how to add or update a memory, rules
  INDEX.md             master index, one line per memory, grouped by area
  AGENTS.md            the 10 rules every agent must follow on this project (the distilled core)
  memories/
    preferences/       how the maintainer works (feedback memories, generalised)
    process/           how work runs here: SDD loop, ledgers, gates, push policy, parallel-agent limits
    project/           stainlex state: phases, decisions digest, owners, what's open, phase 3 outline
    pitfalls/          things that bit us, with the fix (h3 hoisting, pre-push hook, seeds, archive.org pin…)
    reference/         where things live: repos, wiki map, tools, commands, brand assets, website
    website/           the marketing site: stack, design system C3, SEO plan, growth pages, launch steps
  bin/
    brain-search       ripgrep fallback (sh), plus brain-search.ps1 for PowerShell
    brain-index        rebuilds INDEX.md from front-matter, and checks links and duplicates
  .qmd/                qmd collection config (index files git-ignored)
```

**One fact per file** (the same convention as my memory system), with front-matter:

```yaml
---
id: pitfall-h3-hoisting
title: Incremental pnpm install can hoist h3 v2 and break Nitro prerender
type: pitfall            # preference | process | project | pitfall | reference | website
tags: [website, nuxt, pnpm]
updated: 2026-12-09
source: website integration, 2026-12-08   # where it was learned
related: [reference-website-stack]
---
The fact. Then **Why:** and **How to apply:** lines. [[related-id]] links.
```

## Content (about 80–100 files, written by me from what I know)

- **Preferences** (about 25), generalised from my saved feedback memories and the user's global doctrine:
  - plan first, versioned plans, never overwrite a plan;
  - surgical changes; root cause first;
  - no `any`, I-prefixed interfaces, no eslint-disable;
  - no needless abstraction;
  - readable branching;
  - naming is suggest-and-confirm;
  - never auto-commit or push without say-so;
  - no attribution trailers;
  - emoji PR titles and bodies, with no test-plan section;
  - terse, numbered communication;
  - README is the public doc, the guide is private;
  - no artifacts for stainlex; show it locally;
  - UI tone restrained, never cartoonish;
  - minimal fix plans;
  - discuss edge cases first.

  Items specific to other projects are dropped.
- **Process** (about 12):
  - the subagent-driven-development loop: implementer → review → fix rounds → merge;
  - ledgers under `.superpowers/sdd/<plan>/progress.md`;
  - lanes and worktrees, and the check that a lane is free before reuse;
  - max 8 agents, `--maxWorkers=2`, RAM check;
  - the full gate commands;
  - push policy: `--no-verify` after a green gate, and no re-gate for small changes;
  - CI is manual and costs money, so ask first;
  - the hook checks;
  - how to brief a subagent;
  - D-entries for every user ruling;
  - the "rulings, not stalls" doctrine;
  - the evidence rules (never invent Stainless behaviour; network only through pinned `reference:fetch`).
- **Project** (about 15):
  - what stainlex is;
  - phase status (phase 1 D96, phase 2 closed D127 on 2026-12-09) and the phase 3 scope;
  - a decisions digest D97–D128, one line each, with links to the wiki;
  - what's re-owned to phase 3;
  - the parity fixtures and results;
  - the licence (AGPL plus the output exception);
  - the SaaS direction (P8 amendment pending);
  - completion numbers;
  - competitors (pointer to build-vs-buy);
  - owner actions pending (pointer).
- **Pitfalls** (about 15):
  - pre-push hook load timeouts;
  - h3 hoisting;
  - Go needs `PATH` and `GOPROXY=off`;
  - stale seeds and how to refresh them;
  - verify-wiki page budget and front-matter on linked `.md` files;
  - the archive.org spec pin failing;
  - CI lint running out of memory;
  - the shared Playwright browser between agents;
  - nuxt-seo-utils minifier bug;
  - Unhead 3 dropping keywords;
  - GSAP scrub never finishing when the user stops scrolling;
  - push `--delete` triggering the hook;
  - agents re-sending reports;
  - CRLF in plan files.
- **Reference** (about 10): the repo map, wiki map, tools and commands, brand assets, website repo, the docs whitelist,
  the keyword map, the logo prompts, and the location of the owner actions file.
- **Website** (about 10): stack, C3 design tokens and fonts, motion inventory, the hero sequence spec, the SEO plan and
  content calendar, growth pages, waitlist backend, the Vue Bits licence note, open follow-ups (mobile LCP).

Pointers, not copies: wherever the wiki or a repo already holds the detail, the memory says where to look.

## Search

1. **qmd** (`@tobilu/qmd`, open source, local):
   - `qmd collection add agent-brain/memories`;
   - keyword search (`qmd search`) works without models;
   - `qmd query` (hybrid plus rerank) and `qmd vsearch` work once its local GGUF models are downloaded, about 2 GB,
     opt-in.
   - **MCP for agents:** a project `.mcp.json` at the stainlex root registers `qmd mcp`, so agents in this repo get
     search tools automatically. This is a config change, so it's flagged here for approval.
   - The README covers install (`npm i -g @tobilu/qmd`) and the first-time indexing command.
2. **Fallback `bin/brain-search`:** a ripgrep or grep search over `memories/` with ranked output (title, tags and
   body hits). It works with no install. A PowerShell twin is included.
3. **`bin/brain-index`** (node, no dependencies):
   - regenerates `INDEX.md` from front-matter;
   - fails on missing front-matter, duplicate ids, broken `[[links]]` and files over 120 lines;
   - runs the privacy scan.

## Privacy scan (blocking)

`bin/brain-index --check` fails on:
- email addresses;
- personal machine paths (Windows user-profile or home directories);
- private names (other employers, clients, products, the maintainer's name), listed one per line in a git-ignored
  `agent-brain/.private-terms` file;
- the user's name;
- strings that look like tokens or keys.

It runs before the commit.

## Delivery

- **Branch** `docs/agent-brain` in the stainlex repo. Commit; push and PR only when the user asks.
- **Tidy-ups:**
  - add `agent-brain/.qmd/` index files to `.gitignore`;
  - check `tools/verify-wiki.py` doesn't scan `agent-brain/`, and exclude it if it does;
  - the hosted-name guard still passes.
- **One pointer line in `CLAUDE.md`:** "Before starting, search `agent-brain/` (README)." Agents then find the brain
  automatically.

## Verification

- `bin/brain-index --check` passes: front-matter, links, duplicates and the privacy scan.
- `brain-search "h3 hoist"` and `brain-search "push policy"` return the right files first.
- If qmd installs cleanly on Windows: `qmd search "push policy"` returns the right file, and the MCP server starts
  (`qmd mcp`, a tool list check). If it fails on Windows, ship the fallback and record the qmd issue.
- A fresh test agent, given only "read agent-brain/README.md", answers 5 questions correctly from the brain alone, for
  example "what's the push policy?", "why must `pnpm install` be clean on the website?" and "what's phase 2's status?".
- `python tools/verify-wiki.py`, prettier, and the hosted-name guard all pass.
