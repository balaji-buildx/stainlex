---
title: M3 close plan (v1) — tasks 200–241 to close phase 1
version: 1
status: approved with the design 2026-11-10 (D86)
milestone: M3
---

# M3 close plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section
> below; read the [M3 design](m3-design-v1.md) once for context. Recon notes with file:line detail are in
> the SDD workspace `.superpowers/sdd/m3-recon/` (A parity, B determinism and CI, C feature rows, D statuses
> and hardening); a brief names the note to read.

**Goal.** Close phase 1 of **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration: the Anthropic surface parity check, two-OS determinism and
CI, the M3 feature rows, hardening, and a real phase gate.

**Spec.** [M3 design](m3-design-v1.md), approved as D86. The branch is `m3-close`, from `main` at
`f588f8d4`.

## Global constraints

- Production files ≤ 300 counted lines (artefacts ≤ 350), functions ≤ 60 lines, complexity ≤ 8; test
  `describe` ≤ 400 lines and test files ≤ 800. No `eslint-disable`, no `any`, no inline object types,
  `I`-prefixed interfaces in `interfaces/`, typed exceptions, detailed JSDoc on new methods.
- Never invent a Stainless key, default, diagnostic or output shape. Cite `wiki/03-stainless-reference/` or
  `wiki/99-method/raw/`; label the rest UNCONFIRMED. No new network read (D86). CI may install packages and
  run `pnpm parity:fetch` against its pinned, hash-checked sources.
- Wiki edits are dated appends on spec pages; never edit `wiki/_exports/` by hand or `wiki/99-method/raw/`.
  Run `python tools/verify-wiki.py` and `python tools/generate-exports.py` after wiki changes.
- Every vitest run uses `--maxWorkers=2`; implementers run only the affected specs, eslint on changed files
  and one typecheck. The controller runs the full gates.
- Local commits per task, no trailers, never `--no-verify`, never `git stash`. Only the controller pushes,
  and only `m3-close` (D86). New names are proposed in the task report for the user to confirm.

## Review focus

1. A Linux-only failure in writer output (path separators, sort order, line endings) shows up as a
   determinism divergence: it is fixed in the writer, never by excluding the file from the manifest.
2. The surface diff must compare names, optionality and normalised type text, not printed formatting, or it
   reports noise as differences.
3. The auth-block change (task 222) must not change any M2 parity, conformance or compile result except the
   ones it targets.
4. The no-writer typo fix (task 230) must not add Warnings to valid configs: the `kotlin-target.yml` case
   stays clean.
5. The phase-gate script must fail on a page whose open criterion names no later-phase owner.

---

## Foundation

### Task 200: page splits and doc-only ticks (S)
Move the dated status notes of F21 (`f21-typescript.md`), F35 (`f35-tests-and-mock-server.md`) and F14
(`f14-streaming.md`, check its file name) onto sibling pages `f21-typescript-status.md`,
`f35-tests-and-mock-server-status.md` and `f14-…-status.md`, leaving a one-line link where they were. Front
matter and `stainless_keys` stay on the main page. Tick the F21 `open`/`ping`/`close` wording (done in M2c
task 119) and the OD-9 parity-tally row in pending work if §14 and §15 of the parity gate plan carry the
tallies. Update `wiki/02-spec/index.md` if it lists pages. Commit `docs(wiki): split the F14, F21 and F35
status notes`. Recon D §3d–3f.

### Task 201: the phase-gate script (M)
`tools/check-phase-gate.py` (Python 3, standard library only, like `verify-wiki.py`). It reads every
`wiki/02-spec/f*.md` front-matter and `wiki/02-spec/index.md`, and fails with one line per problem when:
(1) a page's `status` differs from its index row; (2) a `phase: 1` page is `specified`; (3) a `phase: 1`
page that is not `built` lacks an `open_in_later_phase` list, or an entry in it names no owner of phase 2 or
later (each entry: `criterion`, `owner`, `reason`). `verify-wiki.py` must accept the new optional key.
Add a `--self-test` mode over three tiny fixture pages under `tools/fixtures/phase-gate/` (pass, status
mismatch, open criterion with an M3 owner). Add `"phase-gate": "python tools/check-phase-gate.py"` to
`package.json`. It is expected to fail on `main` until task 240. Recon D §1.

## W2 — CI and determinism (controller-pushed; one lane, in order)

### Task 210: setup and stage 1 (M)
`.nvmrc` = `24.22.2`. `.github/actions/setup-workspace/action.yml` (composite): pnpm via
`pnpm/action-setup` (reads `packageManager`), Node via `actions/setup-node` with `node-version-file` and
`cache: pnpm`, `pnpm install --frozen-lockfile` with `HUSKY=0`, `shell: bash`, and on Windows Git's `bin`
first on `PATH`. `.github/workflows/ci.yml` shaped like `C:\AtoaWorkspace\Amethyst\.github\workflows\ci.yml`
(triggers, concurrency cancelling PR runs only, `permissions: contents: read`, actions pinned by SHA with a
version comment): stage 1 on ubuntu, `precheck` (`pnpm harness`, `pnpm format:check`,
`python tools/verify-wiki.py`), `lint`, `typecheck`; an aggregate `ci` job with `if: always()` that fails on
any `failure` or `cancelled` need. Check `format:check` and `verify-wiki` are green locally first. Update the
CLAUDE.md and pre-push hook wording that says there is no CI. Recon B §4.

### Task 211: stages 2 and 3 on both operating systems (L)
Matrix `os: [ubuntu-latest, windows-latest]`, `fail-fast: false`: `build-and-unit` (`pnpm build`,
`pnpm test`), then `e2e` sharded across runners (shard 1 `m2-typescript-target`; shard 2 `m2a-conformance`
with the runtime matrix; shard 3 the rest), each with `timeout-minutes`. Triage first-run failures to their
root cause (the POSIX process-group kill, case-sensitive imports, `bash` resolution, timing specs). No blind
retries and no skipped tests without a recorded reason. Recon B §2, §4 risks.

### Task 212: f34-acceptance-5 seed (M)
`tools/seed-sdk-store.mjs`: build the readme fixture SDK to a temp directory and run one online
`pnpm install` there, so the store and its metadata hold what the offline clone install needs; CI caches it
by `hashFiles('pnpm-lock.yaml', 'packages/artefacts/src/constants/sdk-dev-dependencies.constant.ts')` per OS.
The test fails with a precondition hint naming the seed step when pnpm reports an offline miss
(`ERR_PNPM_NO_OFFLINE_*`). Recon B §4.

### Task 213: determinism manifest and compare (M–L)
`tools/hash-build-output.mjs` builds, with the built CLI and `--skip-tests`, the fixtures `acme/m0`,
`acme/m1`, `readme`, `endpoints-30` and the 16 conformance fixtures, and writes `determinism-<os>.json`:
per fixture a tree hash and a POSIX-path → SHA-256 map, nothing machine-specific. A pure compare function
(with a unit spec) reports every diverging or missing path. CI: a `determinism` job per OS uploads the
manifest; `determinism-compare` (ubuntu) diffs them. A divergence is fixed in the writer (Review focus 1).
Check placement rules in `tools/check-file-placement.mjs`. Recon B §3.

### Task 214: runtime matrix on CI (M)
`test/e2e/e2e-runtime-matrix.ts`: take the Node 22 and Node 18 executables from environment variables
(`STAINLEX_MATRIX_NODE22`, `STAINLEX_MATRIX_NODE18`, names to confirm) as well as nvm-windows, and add a
Node 18 candidate; unit specs for discovery. A non-gating CI job (`continue-on-error`) installs Bun, Deno,
Node 22 and Node 18 and runs the matrix. Record the results, including the Bun `f15-acceptance-5` stall, on
the F20 and F21 status pages. Recon B §2.

### Task 215: parity in CI (S–M)
An ubuntu job runs `pnpm parity:fetch` (pinned, hash-checked) and `pnpm test:parity`, cached by the pinned
hashes; it is part of the aggregate `ci` job (D86). Confirm the fetch is hash-checked before relying on it.

### Task 216: parallel e2e, OD-68 option b (L, after 211 is green)
A unique `packages/conformance/.fixtures/<runId>/` per conformance run (inside the workspace, as D78 needs),
cleaned after the run, through the existing `builtFixturesDirectory` seam (`IConformanceDirectories`) and a
CLI option or environment hook; a per-run mock port where a scenario starts its own mock. Then the e2e
project may run files in parallel again. Amend D78 in the decision log. Recon B §4.

## W1 — the parity check (one lane, in order)

### Task 220: surface extractor (M–L)
`test/parity/surface-extractor.ts` (+ interfaces in the parity folder's convention): `ts.createProgram` over
an SDK's entry `.d.ts`/`index.ts` → a normalised surface model (design §3.1). Handles re-exports, merged
class and namespace, `export import`, overloads. Unit spec over a tiny two-file fixture SDK. Recon A §3.

### Task 221: the diff and `surface.check-2-diff` (M)
Build the generated SDK from `test/parity/anthropic-0.85.0/compile.stainless.yml` via the compile-case
workspace (`compile-runner.ts` `buildCompileSdk`), extract both sides, diff them, and classify every row
through `test/parity/anthropic-0.85.0/surface-classification.ts` (reason and owner per entry; hand-written
reference code classed phase 2 by rule). Turn the planned `surface.check-2-diff` case into a real one: it
passes when the diff equals the committed classified list and no *fix* row remains. Record the six
acceptance 3 checklist rows. Recon A §3.

### Task 222: the auth block and the auth-scheme header rule (M–L)
Give the derived parity configs an auth block as F11 allows, and make a header sent through an auth scheme
(`x-api-key`) client-managed like `default_headers` (OD-59 follow-up). Settle from F11 whether the adapted
spec needs `securitySchemes` (record the evidence). The compile case stays at 0 errors; unskip the parity
cases the derivation log ties to it if they now pass. Review focus 3. Recon A §1, §3.

### Task 223: triage and the parity report (M–L)
Fix the cheap *fix* rows (likely naming: inline and nested names, F7) in their owning services; reclass
the rest with reasons. Write `wiki/07-implementation/phase-1/m3-parity-report-v1.md`: the checklist, the
classified list with counts and owners, the naming-gap measurement, UNCONFIRMED items. Update the F21 status
page (acceptance 3 met; acceptance 4 re-owned per D86) and the parity gate plan tally (M3 expected failures
2 → 1).

## W3 — feature rows (independent lanes)

### Task 230: F20 typo and acceptance 3 (S)
Red test first: an enabled `python` target with `targets.python.optoins` yields the block's
`Config/NotYetHonoured` Warning plus `Config/UndocumentedKey` with a suggestion. Fix at
`packages/config/src/services/unhonoured-key-report.service.ts` (`inspectTargetName` returns false for an
enabled unshipped target): walk the children and widen `isInSkippedUnshippedTarget` to "not shipped". The
`kotlin-target.yml` case stays clean (Review focus 4). Add `packages/conformance/scenarios/retries/
f20-acceptance-3.yml` (409 then 200, modelled on `f20-acceptance-2.yml`). On the F20 page, reword
acceptance 3 to TypeScript in phase 1 and re-own acceptance 4 to F23 (D86). Recon C §F20.

### Task 231: F4 machine-applicable patch (M)
An optional patch on a diagnostic's `fix`: a list of config key-path operations (set, remove) applied
through the `yaml` Document API so comments and order survive; filled only where the fix is mechanical
(start with the diagnostics recon C names); additive in the `--format json` result schema. A round-trip
acceptance test: apply the patch, re-lint, the diagnostic is gone and nothing else changed. Names to
confirm. Stainlex-only ("Beyond Stainless"). Recon C §F4.

### Task 232: F14 WebSocket name clash and event skip (M)
`webSocketTypeNameClash` in the existing `…TypeNameClash` family; the documented event-skip part of
`webSocketEventShape` (cite the source); the remaining shapes and `webSocketPathParameter` re-owned to phase
2 on the F14 status page. Recon C §F14.

### Task 233: F34 `response_property` and `streaming.assign_to` (M)
Validate `docs.response_property` before build and raise the catalogued `ReadmeExample/UnknownResponseProperty`;
honour `readme.streaming.assign_to` as the stream variable's name (default `stream`; slot meaning
UNCONFIRMED, recorded). Mark both honoured in `packages/config/src/constants/honoured-keys.constant.ts`;
`readme.example_types` stays `Config/NotYetHonoured`, re-owned to phase 2. Recon C §F34.

### Task 234: F13 wording, F3 and F6 tests (S–M)
F13: reword the OD-7 Note to "config placement only" and re-own the spec-schema overlay to phase 2. F3: an
`f3-acceptance-1` test for the yarn output of `typescript.2025-10-08` (cite F21's default). F6: a test that
ratifies the followed-`$ref` response-kind heuristic, or a re-own if a source contradicts it. Recon C §F13,
recon D §2.

### Task 235: F8 `x-stainless-param` and the F11 per-endpoint refusal (M, after 222)
Build `x-stainless-param: false` and a string naming nothing if the F8 page cites a source for their
behaviour; otherwise re-own them. Lift the F11 per-endpoint-security refusal (OD-43) if task 222's auth block
makes the form evident; otherwise re-own it with the reason. Recon D §2.

### Task 236: hardening (S–M)
F6/F21: a renamed positional path field through `renderPath`
(`packages/targets/typescript/src/services/request-entry.service.ts:159`), compiled and run, with the rename
semantics read from the reference first. F18: `runtime/src/internal/utils/log.ts` redaction walks nested
plain objects and arrays in a body (depth-guarded) and matches the percent-encoded name in message text; new
cases in `log.spec.ts`; regenerate any generated copies rather than editing them. Recon D §3b–3c.

## Close

### Task 240: statuses and the gate (M, after the W1 and W3 tasks)
For every `phase: 1` feature: flip to `built` where every criterion it owns passes, or record each open
criterion in `open_in_later_phase` with its phase 2+ owner and reason (D86 re-owns, task outcomes). Includes
F42 acceptance 1 (phase 2) and F35 (its rest is phase 2). Update `wiki/02-spec/index.md`. `pnpm phase-gate`
passes; add it to the CI `precheck` job.

### Task 241: the M3 proof and sign-off records (S, stops for the user)
Full local gates; CI green on both operating systems with the determinism compare clean and the runtime
matrix recorded; the M3 proof record (a dated section on the M3 design page); an M3 names-to-confirm page;
the pending-work §3 rows ticked; a draft "phase 1 closed" decision for the controller to number after the
user approves. Nothing merged without the user's say-so.

## Execution order

1. Tasks 200 and 201 first (doc lane and tools lane).
2. In parallel: W1 (220 → 221 → 222 → 223), W2 (210 → 211 → 212, 213, 214, 215 → 216), and W3/W4 (230, 231,
   232, 233, 234, 236 in separate lanes; 235 after 222).
3. Then 240, then 241.
