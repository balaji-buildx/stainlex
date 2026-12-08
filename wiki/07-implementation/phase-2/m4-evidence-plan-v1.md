---
title: M4 evidence plan (v1) — tasks 300–330, evidence and seams
version: 1
status: approved with the design 2026-11-10 (D103)
milestone: M4
---

# M4 evidence plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section
> below. Read the [M4 design](m4-design-v1.md) once for context. Recon notes with file:line detail are in
> `.superpowers/sdd/m4-recon/`, and a brief names the note to read:
> - R1, fixtures;
> - R2, toolchains;
> - R3, build vs buy;
> - R4, naming evidence;
> - R5, shape evidence;
> - R6, Python observed output;
> - R7, Go observed output.

**Goal.** Give phase 2 of **stainlex** its evidence and its seams: pinned Python and Go reference SDKs, observed-output
pages, every carry-over item resolved, a target that is one registered writer, offline toolchains, and a Python and a
Go walking skeleton. Stainlex is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration.

**Spec.** [M4 design](m4-design-v1.md), approved as D103. The branch is `p2-integration`, from `origin/main` at
`479fd2f7`.

## Global constraints

- **Code limits.** Production files ≤ 300 counted lines (artefacts ≤ 350), functions ≤ 60 lines, complexity ≤ 8.
  Test `describe` blocks ≤ 400 lines, test files ≤ 800.
- **Code style.** No `eslint-disable`, no `any`, no inline object types. `I`-prefixed interfaces in `interfaces/`.
  Typed exceptions. Detailed JSDoc on new methods. A new diagnostic code goes into F4's table
  (`packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts`, with the generated catalogue) before any
  code uses it.
- **Never invent a Stainless key, default, diagnostic or output shape.**
  - Cite `wiki/03-stainless-reference/` or the recon notes, and label the rest UNCONFIRMED.
  - A file counts as Stainless evidence only under the provenance rule (design §3.4, D103 item 2).
  - Paraphrase sources and never copy them. Short identifiers are fine.
- **Network.**
  - Network reads happen only in the fetch and seed tools: tasks 302–303 and 324, pinned by SHA or hash (D97).
  - Builds and tests read no network.
  - Downloaded files are untrusted: they go in their own directory and are never executed.
- **Wiki edits.**
  - Spec pages get dated appends.
  - Never hand-edit `wiki/_exports/` or `wiki/99-method/raw/`.
  - After a wiki change, run `python tools/verify-wiki.py` and `python tools/generate-exports.py`.
- **Test runs.** Every vitest run uses `--maxWorkers=2`. Implementers run only the affected specs, eslint on changed
  files and one typecheck. The controller runs the full gates.
- **Commits.**
  - Local commits per task, with no trailers.
  - Never `--no-verify`, never `git stash`.
  - Only the controller pushes, and only on the user's say-so.
  - New names beyond D103 item 9 are proposed in the task report for the user to confirm.

## Review focus

1. **A Python or Go toolchain missing** on the machine gives `Toolchain/NotFound` with an install hint. It never
   gives a raw `ENOENT` or a hang: tasks 313 and 327 test this.
2. **The ruff WASM output is byte-identical on Windows and Linux** for the same input. CRLF input is normalised to LF
   (tasks 312 and 321).
3. **The `artefacts` inversion changes no TypeScript output byte.** The TS e2e, determinism manifest and parity suite
   are unchanged after tasks 316–319.
4. **The guard's allow-list admits exactly one path.** A hosted identifier anywhere else in `packages/` or `apps/`
   still fails (task 323).
5. **The seeds fail loudly offline** when a wheel or module is missing, with the seed command named. They never fall
   back to the network (task 324).

---

## Task index

| Task | Lane | Size | What |
|---|---|---|---|
| 300 | wiki | S | Stale pages (W7) |
| 301 | wiki | S | Build vs buy update (W1, D102) |
| 302 | code | M | Reference fetcher: gzip support, `test/reference/` layout |
| 303 | code | M | Pin the fixtures and the four new config fixtures |
| 304 | wiki | S | `reference-sdks-v1.md` |
| 305 | wiki | M | `python-output-observed-v1.md` |
| 306 | wiki | M | `go-output-observed-v1.md` |
| 307 | wiki | M | F22 and F23 corrections; the Rye/uv edition check |
| 308 | wiki | M | Carry-over verdicts onto F-pages and pending work; the `duplicateAuthHeader` provenance check |
| 309 | wiki | S | Phase 2 engineering standards: the provenance rule |
| 310 | wiki | S | `stack-decisions-v3.md` (S9–S12) |
| 311 | wiki | S | openai-python v2.54.0 surface read: webhooks, WebSockets, environments |
| 312 | code | S | Spike: ruff WASM format and fix, cross-OS bytes |
| 313 | code | M | `ToolchainKind`, `IToolchain`, `Toolchain/NotFound` |
| 314 | code | S | The check runner through `IToolchain` |
| 315 | code | M | The conformance runner and driver port through `IToolchain` |
| 316 | code | M | The `ILanguageProfile` port and the TS implementation |
| 317 | code | M | The readme services take `ILanguageProfile` |
| 318 | code | M | The api-md services, `artefacts.module`, TS test support moved, the dependency removed |
| 319 | code | S | `target-build` and `target-check` lose their TS-only branches |
| 320 | code | M | `IPythonTargetModel`, `IGoTargetModel`, the per-target query default |
| 321 | code | S | The ruff formatter adapter |
| 322 | code | S | The gofmt check helper (tests only) |
| 323 | code | S | The hosted-name guard allow-list |
| 324 | code | M | `seed-python-wheelhouse.mjs`, `seed-go-modules.mjs` |
| 325 | code | L | `packages/targets/python` skeleton, writer, driver, registration |
| 326 | code | L | `packages/targets/go` v2 skeleton, writer, driver, registration |
| 327 | code | S | `pnpm check` requires the toolchains; `check:matrix` |
| 328 | code | M | CI: setup-uv, setup-go, the shards, the seed caches |
| 329 | wiki | S | `pending-work` phase 2 rows; spec index |
| 330 | close | M | M4 proof, names page, the controller's gates, one CI run (asked first) |

**Order.**
- The wiki lane runs in sequence: 300, 301, then 302 and 303 (code, but on the evidence path), then 304–311.
- The code lane runs in sequence: 312, 313–315, 316–319, 320–324, 325–326, 327–328.
- The two lanes run in parallel worktrees. Task 329 waits for 308; task 330 waits for everything.
- The task briefs for 312–330 are on [M4 evidence plan, tasks 2](m4-evidence-plan-tasks-2-v1.md).

---

## Evidence and wiki lane

### Task 300: stale pages (S)
Fix each of the following, quoting the corrected text in the report:
- the `wiki/05-roadmap/pending-work.md` front-matter date, set to 2026-11-10;
- in `wiki/02-spec/f21-typescript-status.md`, `enable_treeshaking` "awaiting the user", which is settled by D96;
- the `wiki/02-spec/index.md` M3 status paragraph that still says F15, F20 and F21 "wait": add a dated note pointing
  to round 4;
- the `wiki/07-implementation/phase-1-plan-v1.md` status: "closed 2026-11-10 (D96)";
- the "draft" in `wiki/07-implementation/phase-1/m3-parity-report-v1.md`, which becomes "final (D96)";
- in `wiki/04-migration/output-parity.md`, api-extractor, which is now the TS compiler API (D86), and the openai SDK
  candidates, which are now generated by Castiron (R1 §0).

Commit: `docs(wiki): fix the stale pages found by the phase 2 recon`.

### Task 301: build vs buy update (S)
Apply R3 to `wiki/06-decisions/build-vs-buy.md` as a dated 2026-11-10 section. Keep the v1 text unchanged:
- the corrected stainful, Speakeasy (AGPL-3.0, reference-only watch item) and Forge rows;
- Ferrule as a new row;
- the Fern and liblab acquisitions;
- the Scalar and APIMatic notes;
- the fourth trigger;
- every source with its retrieval date and an archive link.

Cite D102. Commit: `docs(wiki): the phase 2 build vs buy re-check (D102)`.

### Task 302: reference fetcher (M)
Generalise `test/parity/pinned-source.ts` and `test/parity/fetch-spec.ts` into a reference fetcher that works for
any fixture:
- a gzip `Content-Encoding` response is decompressed before hashing (R1 §0: the archived Anthropic spec arrives
  gzipped);
- a fixture is `test/reference/<fixture>/reference.json`, with the same shape as `test/parity/anthropic-0.85.0/reference.json`:
  `specUrl`, `specSha256`, the repository, the commit, `include` patterns, and per-file `sha256`;
- the cache stays git-ignored under `test/reference/.cache/`;
- `pnpm reference:fetch [fixture]` runs it, and `parity:fetch` keeps working unchanged;
- unit specs cover a gzip response, a SHA mismatch (an error naming the expected and actual hashes) and a plain
  response.

Propose names in the report. Commit: `feat(test): a reference fetcher for phase 2 fixtures`.

### Task 303: pin the fixtures (M)
Write a `reference.json` for each fixture, from R1 §1–2:
- anthropic-sdk-python v0.90.0 `40155dac…`;
- isaacus-python `12b6674c…`;
- OneBusAway python-sdk v1.31.0 `b90fe1f1…`;
- anthropic-sdk-go v1.31.0 `80df704e…`;
- hypeman-go v0.21.0 `8dd4897f…`;
- OneBusAway go-sdk v1.16.0 `f279718b…`;
- knock-go v1.5.0 `4b86a0d6…`;
- openai-python v2.54.0, surface-only, with no `specUrl`. Resolve its commit SHA and record it.

Each includes the source tree (`src/` or the root `.go` files, `internal/`, `packages/`, `lib/`, `tests/`,
`scripts/`, `pyproject.toml`/`go.mod`, `.stats.yml`, `README.md`, `api.md`), excluding `examples/`.

Add four config fixtures under `test/fixtures/config/real/`, each with a `source.json` (url, commit, licence, date):
- `kernel/hypeman@ebac6953`, a new `kernel-hypeman-ebac6953` directory beside the existing one;
- `isaacus-dev/openapi@4d7631bd` (if byte-identical to the existing fixture, record that and add nothing);
- `OneBusAway/sdk-config@c42d3d0a`;
- `knocklabs/docs@7f0146cf`.

For each, verify that the config's MD5 equals the SDK's `config_hash` where one exists, and record the result. Run
`pnpm reference:fetch`: every hash must verify. F2 acceptance 1 must still pass on the enlarged corpus.

Commit: `test(reference): pin the phase 2 Python and Go reference fixtures`.

### Task 304: the reference fixtures page (S)
Create `wiki/03-stainless-reference/reference-sdks-v1.md`, and list it in that folder's `index.md`. It covers:
- the fixture table: pin, language and surface, role, spec, and config pairing evidence (MD5, or date only);
- the rejections with their reasons (R1 §3);
- the `.stats.yml` facts (`config_hash` is the MD5 of the raw config; stlc single-line files have no hashes);
- the UNCONFIRMED list (R1 §4).

Commit: `docs(wiki): the phase 2 reference SDKs page`.

### Task 305: Python observed output (M)
Turn R6 into `wiki/03-stainless-reference/python-output-observed-v1.md`:
- the 14 topics;
- citations as `repo path:line@sha7`;
- generated and hand-written files told apart by the banner rule;
- a drift table across the three repos (vintage);
- the UNCONFIRMED list.

Paraphrase, never paste a file. Re-check five citations at random against the pinned cache from task 303, and report
them. Commit: `docs(wiki): Python observed output (v1)`.

### Task 306: Go observed output (M)
Turn R7 into `wiki/03-stainless-reference/go-output-observed-v1.md`:
- v1 and v2 side by side;
- the fixed runtime set, with the licence of the vendored `encoding/json` fork recorded;
- the vintage differences between knock-go and OneBusAway;
- the initialisms observed;
- the UNCONFIRMED list.

Re-check five citations against the cache, as in task 305. Commit: `docs(wiki): Go observed output (v1)`.

### Task 307: F22 and F23 corrections (M)
Add a dated 2026-11-10 section to `wiki/02-spec/f22-python.md` and `f23-go.md`. In it, settle each UNCONFIRMED item
the observed pages answer, citing the observed page, and list the items that stay open:
- **F22:**
  - streaming is `stream=True` overloads, and `wiki/03-stainless-reference/targets/python.md` is corrected to match;
  - the default `python_version_range` (`>=3.9` observed);
  - the retry and timeout values;
  - the idempotency header, generated but not sent;
  - the query default (repeat and brackets);
  - the Rye/uv edition rule, checked against each fixture's edition where `.stats.yml` or the config names one; F22
    is corrected if a fixture contradicts it.
- **F23:**
  - v1 versus v2 is told by shape only;
  - no default timeout;
  - the retry values;
  - the module path, with no `/vN` observed even at v1.x;
  - the default `go` directive per fixture;
  - the query format is config-driven.

Commit: `docs(wiki): settle F22 and F23 from the observed output`.

### Task 308: carry-over verdicts (M)
For every row of design §3.4 and §5, add a dated note to its owning F-page:
- F7, F8, F11, F13, F14, F15, F19, F21, F34 and F37;
- `open_in_later_phase` entries are updated where the page has them.

Each note gives:
- the verdict;
- the citation (from R4 or R5, under the provenance rule);
- the new owner: an M5 lane row, or "phase 3, re-check on new evidence".

The three hand-written rows move to F37. **Provenance check:** read the openai-node `client.ts` that R5 cites for
`duplicateAuthHeader` at its SHA, and confirm its banner and release predate Castiron (2026-08-12). If they do not,
the row is re-owned.

`python tools/check-phase-gate.py` must still pass. Commit: `docs(wiki): the carry-over evidence verdicts (M4)`.

### Task 309: the provenance standard (S)
Add the provenance rule (design §3.4) as a dated appendix to `wiki/07-implementation/phase-2-plan-v1.md` §7, and link
it from `wiki/07-implementation/conventions/index.md`. Commit: `docs(wiki): the evidence provenance rule`.

### Task 310: stack decisions v3 (S)
Create `wiki/07-implementation/stack-decisions-v3.md`. It copies v2's S1–S8 by reference and adds:
- **S9:** uv, with uv-managed Pythons at the lowest declared version and 3.14;
- **S10:** `@astral-sh/ruff-wasm-nodejs` at the exact version from task 312, and pyright 1.1.399 (the Stainless pin,
  R6) from npm;
- **S11:** mypy 1.17, optional, from the wheelhouse;
- **S12:** Go, the fixture's directive version plus 1.27.3, with gofmt and `go vet`.

Mark v2 superseded in `wiki/07-implementation/index.md`. Never edit v2's text. Commit:
`docs(wiki): stack decisions v3 (S9-S12)`.

### Task 311: the openai-python surface read (S)
From the pinned openai-python v2.54.0 cache, apply the provenance rule (banner, and a release before 2026-08-12).
Record, as a dated section of `python-output-observed-v1.md`:
- the webhook unwrap/verify shape;
- the WebSocket client shape;
- the shape with multiple environments.

Where the rule fails, record "no evidence". Update F22's open list. Commit: `docs(wiki): Python webhooks, WebSockets
and environments from openai-python v2.54.0`.

---

## Self-review

| Design item | Task |
|---|---|
| W1 build vs buy | 301 |
| W2 fixtures, the gzip fetcher, the page, the new configs | 302, 303, 304 |
| W3 observed pages, F22/F23 settlement, openai-python | 305, 306, 307, 311 |
| W4 verdicts and the provenance check | 308, 309 |
| W5 seams 1–7 | 313–324, 310 |
| W6 CI, the hook, the skeleton | 325–328 |
| W7 stale pages | 300 |
| The §4 gate | 330 |
| The §6a builder calls: the `f10-acceptance-1` skeleton scenario, the full `artefacts` inversion, the ruff spike first, the guard allow-list only, the eighth reference, skeleton dependencies | 325/326, 316–318, 312, 323, 303/311, 324–326 |
