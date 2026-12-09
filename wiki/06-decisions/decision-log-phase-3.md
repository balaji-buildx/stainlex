---
title: Decision log — phase 3
count: 3
date: 2026-12-09
---

# Decision log — phase 3

These are the decisions about **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, taken for phase 3: MCP servers and the generated CLI
([phase 3 plan](../07-implementation/phase-3-plan-v1.md)). They continue the numbering of
[decision log — phase 2, close](decision-log-phase-2-close.md), which ends at D128.

D129 records the user's choices of 2026-12-09. D130 and D131 are **proposed** until the user rules; each says what it
costs if wrong.

- **D129** moves the MCP server (F31) and the CLI target (F30) ahead of the Studio, renumbers the later phases, and
  says where each phase 2 carry-over item now lives (the user, 2026-12-09; the renumber and carry-over proposed).
- **D130** adds F47, stainlex's own MCP server (the user, 2026-12-09; the page proposed).
- **D131** gives F31 a minimal local docs index of its own, on which F45 later builds SDKJSON (proposed).

---

### D129 — Phase 3 is the MCP server and the CLI; the Studio moves to phase 4

The user's decision (2026-12-09): plan the MCP server and the CLI next, before the Studio and the language server.

**The new phase order** (proposed renumber; [build order](../05-roadmap/build-order.md) changes with it):

| Phase | Was | Now |
|---|---|---|
| 3 | F43 Studio, F44 language server | F30 CLI target, F31 MCP server, F47 stainlex MCP server |
| 4 | F24–F28, F32, F36 | F43 Studio, F44 language server (completes v1.0, which is now phases 1–4) |
| 5 | F29, F30, F31, F33, F45 | F24–F28, F32, F36 |
| 6 | (none) | F29 Terraform, F33 SQL, F45 docs site |

**Why.** F30 and F31 wrap the Go and TypeScript targets, which phase 2 shipped. The build order's reason for putting
them last ("each wraps an SDK target that must already be stable") is met now. F45, which F31 named as a
dependency, is handled by D131.

**The phase 2 carry-over.** D114–D126 and the F-pages' `open_in_later_phase` lists re-owned items "to phase 3".
Proposed: each keeps its owner and moves with the Studio to **phase 4**, except one:

| Item | Source | New phase |
|---|---|---|
| F21's Deno reconnect row, `f14-websocket-browser-reconnect` | D115 | **3** (F31's code tool needs a pinned, seeded Deno) |
| F20 acceptance 4, second half (a stainlex Go edition) | D114 | 4 |
| F22 and F23 writer gaps with no evidence | D116 | 4 |
| F37, F38 and F40 Python and Go matrices | D117 | 4 |
| Success metric M4 | D121 | 4 |
| The config-branch push gap | D123 | 4 |
| hypeman-ts's 73 check 2 rows | D124 | 4 |
| The G2 environment-only parent fix | D125 | 4 |
| CI's archived-spec fetch for parity; the two-OS byte check | D126 | 4 |
| Wire equality for F21 and F23 acceptance 3–4; F46 acceptance 3 on Go and tier B | D108, D111, D112, D120 | 4 |
| The task-490 "owner phase 3, re-check on new evidence" rows | [pending work](../05-roadmap/pending-work.md) | 4 |
| Bun's owner (proposed at the close, no ruling) | phase 2 close | 4 |

**Where the change lands.** M8 task 713 of the [M8 task plan](../07-implementation/phase-3/m8-evidence-plan-v1.md)
changes the phase in each F-page's front-matter and regenerates the key-ownership constant, so the
`Config/NotYetHonoured` messages name the new phases. It updates `later-phase-commands.constant.ts`, the spec index,
the build order, pending work, the phase 2 pages' "phase 3" mentions (by dated note, never by rewriting) and the
agent brain.

**Cost if wrong.** Low. The renumber is mechanical and behind the key-ownership and phase-gate checks; moving a
carry-over item back is one dated note.

### D130 — F47, the stainlex MCP server

The user's decision (2026-12-09): phase 3 also plans an MCP server for stainlex itself, so agents can drive the
generator. The spec page is [F47](../02-spec/f47-stainlex-mcp.md) (proposed). The feature count becomes 47, and
`tools/verify-wiki.py`, the spec index and `CLAUDE.md` follow (M8).

**Proposed rules.** It runs locally over stdio and reads no network (P8). Tools that write do so only to an explicit
output path, dry-run unless the call asks to write, and never write the integrated branch (P5). It adds no pipeline
behaviour: every tool calls the same core the CLI calls (as P8 says of the Studio).

**Cost if wrong.** Low. F47 has no Stainless keys, so it touches no config contract.

### D131 — F31 owns a minimal docs index (proposed)

F31's docs tool searches a docs index built at generation time "from the SDK's SDKJSON" ([F45](../02-spec/f45-docs-site.md)).
F45 depends on the phase 6 targets, and no SDKJSON code exists.

**Proposed.** A new package, `packages/docs-index` (`@stainlex/docs-index`), holds the builder of a deterministic,
local docs index from the SDK model: one record per method with its Markdown, its signature (through the language
profile's `renderApiMdMethodLine`), examples and the method's `mcp` metadata. Core runs it as
`ArtefactKind.docsIndex` and writes it into the MCP package, so the TypeScript target never imports it (the
[M8 design appendix](../07-implementation/phase-3/m8-design-appendix-v1.md) §B.3). F45 later builds SDKJSON on the
same records. F31's `depends_on` drops F45, and F45's page names the docs index as its input. SDKJSON shape compatibility stays UNCONFIRMED, as F45 says.

**Cost if wrong.** Medium. If M8's evidence shows the upstream index format must be matched byte for byte, the
records gain an export step; the package boundary stays.
