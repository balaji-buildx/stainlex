---
title: M9 design, tasks (v1) — tasks 740–789
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M9
---

# M9 design, tasks

This page holds the diagnostics and the task table for milestone M9 of **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. The design it serves is
[M9 design v1](m9-mcp-design-v1.md). The table is an outline: the M9 task plan, written after the M8 gate, turns each
row into a full task with files, signatures, named tests and a commit message.

**Sizes:**
- **S:** about 0.3 agent hours;
- **M:** about 0.7 agent hours;
- **L:** about 1.5 agent hours.

**"Depends on"** lists the tasks that must land first; M8 tasks are 700–739. Every task ends with `pnpm check` green
for what it touches.

---

## Diagnostics

M9 adds **no new code**. It reuses:
- `MCP/NoToolsEnabled` (Error, Stainless's own, already in the catalogue);
- `Config/KeyNotApplicable` (Warning) for a `publish.release` value the single release package cannot carry;
- `Config/Deprecated` (Note) and `Migration/HostedServiceKey` (Note) for the deprecated keys (design decision 6);
- `Config/UndocumentedKey` for `enable_all_resources` until task 710 rules;
- `Release/ExtraFileMissing` and the release doctor's checks for the second package and Docker.

If design decision 6 goes to option (b), task 741 adds one Warning code to [F4](../../02-spec/f04-diagnostics.md)
first.

---

## Tasks

| Task | What | Size | Depends on |
|---|---|---|---|
| 740 | Evidence read-in: map M8's observed MCP page onto design §5; a dated note on each row that changed | S | 706, 707, 710, 711 |
| 741 | F31 and key-mapping dated notes on the user's rulings: deprecated-key severity (decision 6) and the token store (decision 8). The conflicts themselves are noted on F31 already (2026-12-09); `depends_on` is 713's | S | 740 |
| 742 | Consume 720's `IMcpServerModel` (defaults, `targets.node` synonym, `package_name` already built): the 707-settled `publish.docker: true` image name and any evidence change from 740 | S | 720, 740 |
| 743 | Honoured keys and key ownership for every F31 key; deprecated-key diagnostics; `MCP/NoToolsEnabled` raised | M | 742 |
| 744 | `enable_all_resources` as 710 rules | S | 743 |
| 745 | Specs that 722's `mcpExposure` (a resource's `false` reaching its methods) drives `src/methods.ts` and the docs index; 710's `enable_all_resources` effect if any | S | 722, 744 |
| 746 | Honour `publish.release.{branch, prerelease}` equal to the SDK's (724 already warns on a difference); key rows | S | 743, 724 |
| 747 | The flat `services/mcp-*.service.ts` family in the TS target (no subfolder: placement rule); `write` appends its files only when set; byte-identical otherwise | M | 723, 742 |
| 748 | `package.json`, tsconfigs, build script; the SDK dependency in 706's form, inside 723's standalone layout; seeded dependency versions | M | 747, 718 |
| 749 | `runtime/mcp-server/` templates, the copy step and `ship-assets.mjs`; placement rule passes | M | 747 |
| 750 | The server entry: options parser, `instructions`, tool registration from the two flags; the MCP header rule | M | 748, 749 |
| 751 | `src/methods.ts`: the exposed methods with dotted name, verb and path, sorted | S | 745, 747 |
| 752 | The docs index as 725 writes it into the package: the path per 706, read by the docs tool; a byte test | S | 725, 745 |
| 753 | The docs tool: local search, ranking, tie-break, top-N; no environment override | M | 752, 750 |
| 754 | The permission resolver: allowed, GET, blocked; flags over config; full-match regex | M | 751 |
| 755 | The static analyser: parse, collect client call chains, strict mode, refusal messages | L | 754 |
| 756 | Deno launcher: the flag set, run-time base-URL host, env allow-list, read paths; flags checked on the pinned Deno | M | 716, 717, 750 |
| 757 | The worker: SDK client injection, result and console capture, error mapping (decision 5) | L | 756 |
| 758 | Limits: wall clock with kill, output cap, heap cap, concurrency of 4 | M | 757 |
| 759 | The `execute` tool: refusal before spawn, then run; tool errors | S | 755, 758 |
| 760 | Sandbox security tests (design §6), every named test | L | 759 |
| 761 | Windows proof of the code tool and the sandbox tests, before transports | M | 760 |
| 762 | stdio transport and its flags | S | 750 |
| 763 | Streamable HTTP and `--port` | M | 762 |
| 764 | Unix socket, and a named pipe on Windows | S | 763 |
| 765 | Header auth per session and the server-held key | M | 763 |
| 766 | `/.well-known/oauth-protected-resource` and the 401 header | S | 763 |
| 767 | The authorization-code flow: PKCE, code exchange, refresh, memory-only tokens | L | 766 |
| 768 | The Worker scaffold: files, `ServerConfig` and `clientProperties`, docs tool only | M | 753, 747 |
| 769 | The Worker's OAuth server and consent page | L | 768 |
| 770 | Worker tests: the fetch handler in Node against the scripted server | M | 769 |
| 771 | `manifest.json` and `scripts/build-mcpb`, the deterministic zip; two builds, same bytes | M | 748 |
| 772 | The MCPB upload step after the publish, with `GH_TOKEN` (724 already grants `contents: write` only with an MCP package) | S | 771, 778 |
| 773 | `Dockerfile` with Deno, `.dockerignore`, `bin/docker-tags` | M | 748, 756 |
| 774 | The Docker workflow, the Docker registry publisher and its doctor check | M | 773 |
| 775 | The MCP README: run, flags, transports, OAuth, Docker, the not-a-security-boundary section | M | 765, 767 |
| 776 | Install links for Cursor, VS Code and Claude Code from canonical JSON; root README line if 706 shows one | S | 775 |
| 777 | Release extra-files beyond 724's `package.json` bump: `manifest.json` if 707 shows it; no unwritten lockfile listed | S | 724, 748 |
| 778 | The second npm publish through 724's seam; the doctor covers both packages | M | 777 |
| 779 | `mcp_server.publish.github.release_assets` joining the release | S | 778 |
| 780 | Generated tests in `packages/mcp-server/tests/` | M | 755, 753 |
| 781 | The MCP conformance driver on 729's protocol: key `mcp`, `buildTarget: 'typescript'`, variant `mcp_server: true` | M | 729, 763 |
| 782 | MCP scenarios: tools, scripts, docs, permissions, transports, OAuth metadata, sandbox refusals | M | 781 |
| 783 | `f31-acceptance-1` | M | 782 |
| 784 | `f31-acceptance-2` (zero spawns) and `f31-acceptance-3` | S | 782 |
| 785 | `f31-acceptance-4` | S | 782, 766 |
| 786 | `f31-acceptance-5`: the extended guard on every MCP fixture's output | S | 730, 774, 770 |
| 787 | Offline proof: a fresh MCP fixture installs and builds from the seeds; `check:matrix` with Deno, including F21's reconnect row `f14-websocket-browser-reconnect` (D115) | S | 783 |
| 788 | Wiki: F31 status, key-mapping rows, stack notes, the names page entries | S | 786 |
| 789 | M9 close: `pnpm check`, `verify-wiki`, the phase gate, the proof section; a manual CI run only on the user's say-so | S | all |

**Totals:** 50 tasks: 22 S, 23 M, 5 L, about 30 agent hours of implementation. With review and fix rounds, **about
35–55 agent hours**, calibrated on M6's 45–70 hours for 70 tasks.

---

## Order

1. **Read-in and config** (740–746). Nothing else starts until 740 has mapped the evidence.
2. **Scaffold** (747–751), then two lanes in parallel:
   - **the code tool** (754–761), first because it carries the security risk, with the Windows proof (761) as its
     gate;
   - **the docs tool** (752–753).
3. **Transports and auth** (762–767), after 761.
4. **Distribution** (768–779): the Worker, MCPB, Docker, the README and release, in parallel once 767 lands.
5. **Proof** (780–787), then the wiki and the close (788–789).

---

## Self-review

| Design item | Tasks |
|---|---|
| §4.1 scaffold and file list | 747–751 |
| §4.2 config honouring | 742–746 |
| §4.3 docs tool | 752–753 |
| §4.4 code tool | 754–761 |
| §4.5 transports and auth | 762–765 |
| §4.6 OAuth | 766–767 |
| §4.7 Cloudflare Worker | 768–770 |
| §4.8 MCPB | 771–772 |
| §4.9 Docker | 773–774 |
| §4.10 README and links | 775–776 |
| §4.11 release and npm | 777–779 |
| §4.12 generated tests | 780 |
| §4.13 conformance | 781–782 |
| §4.14 f31-acceptance-1 to -5 | 783–786 |
| §6 security tests | 760, 761 |
