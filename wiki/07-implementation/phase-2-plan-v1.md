---
title: Phase 2 implementation plan (v1)
version: 1
status: approved 2026-11-10 (D101); built, sign-off pending (2026-12-08, D127 draft)
phase: 2
---

# Phase 2 implementation plan (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Phase 2 is **Python, Go and migration** ([build order](../05-roadmap/build-order.md)).

**Phase 2 ends when** a Stainless customer with TypeScript, Python and Go SDKs runs `stainlex migrate` and
`stainlex adopt`, parity is proven, custom code survives, and the next release ships through their own CI.

**Features.**
- Targets: [F22 Python](../02-spec/f22-python.md), [F23 Go](../02-spec/f23-go.md).
- Workflow:
  - [F37 custom-code preservation](../02-spec/f37-custom-code-preservation.md);
  - [F38 versioning and release](../02-spec/f38-versioning-and-release.md);
  - [F39 publishing](../02-spec/f39-publishing.md);
  - [F40 preview builds and CI](../02-spec/f40-preview-builds-and-ci.md);
  - [F41 breaking-change detection](../02-spec/f41-breaking-change-detection.md).
- Platform: [F46 Stainless migration](../02-spec/f46-stainless-migration.md), [F9 `stainlex init`](../02-spec/f09-config-bootstrap.md).

**Phase 1 carry-over.** Phase 2 also takes about 60 items phase 1 moved to it:
- the `open_in_later_phase` entries of F20, F21 and F42;
- the phase 2 rows of the [M3 parity report](phase-1/m3-parity-report-v1.md): F7 569, F21 64, F37 50, F11 2;
- the phase 2 owners in [pending work](../05-roadmap/pending-work.md).

The plan argues from the [specification](../02-spec/index.md), the [principles](../01-principles/principles.md),
[architecture v2](architecture-v2.md), the [migration pages](../04-migration/index.md) and the
[conventions](conventions/index.md). Its inputs are D97–D101 in the
[phase 2 decision log](../06-decisions/decision-log-phase-2.md).

---

## 1. What the recon found (2026-11-10)

Three read-only surveys preceded this plan.

1. **No Python or Go reference SDK is pinned anywhere.**
   - No observed-output page exists for either language.
   - Every parity pin is TypeScript or spec only: `test/parity/anthropic-0.85.0`, `cloudflare-typescript` and
     `test/benchmark`.
   - The build order's rule is that reference fixtures come before any phase 2 code.
2. **The core still assumes TypeScript and Node.**
   - The check runner runs `process.execPath` on Node package bins only (`check-command-runner.service.ts`).
   - The conformance runner compiles with Node, and `listTypeRootArgs` is special-cased.
   - `packages/artefacts` imports `targets/typescript`. The README, `api.md` and package files are TS-only
     (`target-build.service.ts`, `target-check.service.ts`).
   - The SDK model has no per-target option models for Python or Go. `querySettings` has one default, while Go v1
     uses `indices`.
3. **Some pieces are ready.**
   - The conformance protocol is language-neutral: `IConformanceDriver` and `child-process.driver-runner.ts`.
   - The editions and the `Python/*` and `Go/*` diagnostics exist.
   - Registering a writer flips `Config/NotYetHonoured`.
4. **The F41 tools exist only as TS test code.** `test/parity/` holds `surface-extractor.ts`, `surface-diff.ts`,
   `surface-classifier.ts`, `compile-runner.ts`, `wire-runner.ts` and `pinned-source.ts`.
5. **Nothing exists for git, forges or releases.**
   - `apps/cli/src/constants/later-phase-commands.constant.ts` stubs `init`, `preview`, `diff`, `release`, `migrate`
     and `adopt`.
   - The architecture plans `IGitHost`, `IRegistryPublisher`, `ISurfaceReader` and `IAssistProvider`.
6. **A conflict.** `tools/check-no-hosted-stainless.mjs` bans the hosted identifiers with no allow-list. But `adopt`
   must detect `stainless-app[bot]`, and F40's action must accept `stainless_api_key`.
7. **Real configs.** There are 17 under `test/fixtures/config/real/`. Ten declare Python and six declare Go. Where
   their generated SDK repos are public, they become adoption fixtures with a real config.

---

## 2. Milestone shape

Phase 2 has four milestones. Each has one design, one proof and one sign-off (D101). Lanes run inside a milestone, in
parallel worktrees.

```
M4 evidence + seams ──┬─> M5 targets ────────────────┬─> M7 migration (F9, F46) + parity proof + close
   (blocks all code)   │   lanes: Python · Go · TS     │
                       └─> M6 workflow ───────────────┘
                           lanes: F41 surface · F37–F40
```

**Lanes.**
- M5 has three lanes: Python (F22), Go (F23: v2 then v1), and TS carry-over.
- M6 has two lanes: surface and F41, then repo workflow F37–F40, which needs F41.
- M5 and M6 run side by side after M4. M6 is proved on TypeScript first, then on Python and Go as M5's writers land.
- M7 needs both.
- TS carry-over items that need no new evidence start during M4: hygiene, the Node 20 run, the Deno driver fix,
  `enable_treeshaking` and `lint --watch`.

**Branches.** `p2-integration` is cut from `origin/main` at `479fd2f7`. Milestone and lane branches stack on it, and
nothing is built on `main`.

**Numbering.** Tasks are numbered from 300.

**Why M5–M7 are outlined, not designed.** Under the never-invent rule, their exact shapes depend on what M4's pinned
evidence shows. Each gets a full design, for approval, once M4 closes.

---

## 3. M4 — evidence and seams (about 30 tasks; blocks all code)

- **4a. Build vs buy re-check** ([build vs buy](../06-decisions/build-vs-buy.md)).
  - Re-retrieve each source with a date and an archive URL, and re-score N1–N6.
  - Test the three triggers: stainful past Python, Forge reading `stainless.yml`, and Stainless open-sourced.
  - Record the outcome as a D-number.
- **4b. Reference fixtures**, pinned by SHA with `test/parity/pinned-source.ts`'s mechanism.
  - At least three Python and three Go Stainless-generated SDKs. Each needs a public spec at the pinned version, real
    custom code and a licence that allows use.
  - Go covers both surfaces: at least one v1 (lithic-go style) and one v2 (openai-go style).
  - Adoption fixtures, whose real `stainless.yml` is already pinned, are preferred.
  - Rejections are recorded. For example, a `ForeignGenerator` repo is rejected.
  - **To check, not assume:** whether anthropic-sdk-python and anthropic-sdk-go have commits whose `.stats.yml` spec
    hash matches the recovered Anthropic spec. If so, one pinned spec serves all three languages.
  - Output: `test/reference/<sdk>/reference.json` plus a fixture page.
- **4c. Observed-output pages.** `python-output-observed-v1.md` and `go-output-observed-v1.md` (both Go surfaces)
  under [03-stainless-reference](../03-stainless-reference/index.md), each claim cited to file, line and SHA. They
  settle F22 and F23's UNCONFIRMED items and conflicts: separate streaming methods versus `stream=True`, the default
  Python range and Go version, the `enable_v2` and `code_style` mapping, `module_path`, and `use_eager_iterables`.
- **4d. Evidence tasks.** One for every carry-over item blocked on a missing source:
  - NDJSON bodies;
  - `webSocketPathParameter`;
  - `readme.example_types`;
  - `x-stainless-param`;
  - the WebSocket 401 replay;
  - `batch-params-type-reuse`;
  - the `X`/`XParam` pairs;
  - `param_model`;
  - `continue_on_empty_items`;
  - the default `style`/`explode`;
  - multipart `encoding.contentType`;
  - the UNCONFIRMED F21 rows.

  Each ends as a build row in an M5 lane, or is re-owned with a reason on its F-page.
- **4e. Core seams**, so that adding a target means registering one writer.
  - `IToolchain` resolves `node`, `python`/`uv` and `go` executables. The check and conformance runners run any
    toolchain.
  - A language profile port per target inverts `artefacts` → `targets/typescript`.
  - Per-target option models: `IPythonTargetModel` and `IGoTargetModel`, extending `ITargetPackageModel`. The
    `querySettings` default becomes per target.
  - `IFormatter` adapters for `ruff format` and `gofmt`.
  - One allow-listed, detect-only constants file for the hosted-name guard.
  - [stack decisions](stack-decisions-v2.md) v3: pinned toolchains.
  - Offline dependency seeds, the equivalent of D78 and `tools/seed-sdk-store.mjs`: a uv cache or wheelhouse, and a
    file-based `GOPROXY` module cache, each with a CI cache key.
  - Install Go locally (D98). CI gains pinned `setup-uv` and `setup-go` steps and Python and Go e2e shards. It stays on
    ubuntu and manual only (D87).
  - The pre-push hook runs one version per language. The full version × Pydantic × surface matrices become
    `pnpm check:matrix`, run at milestone closes. The M4 design measures the added minutes before any CI change.
- **4f. Walking skeleton.** `packages/targets/python` and `packages/targets/go` are registered in `core.module.ts`.
  Each emits a minimal client that passes one conformance scenario through its own driver.
- **4g. Stale-page fixes found by the recon:**
  - the `pending-work` front-matter;
  - `f21-typescript-status` (`enable_treeshaking`);
  - the spec index's M3 status paragraph;
  - the `phase-1-plan-v1` status;
  - the parity report's "draft";
  - `output-parity.md` naming api-extractor, which D86 replaced.

**M4 gate.**
- The fixtures are pinned and recorded.
- Both observed pages are written.
- F22 and F23 are settled.
- Every blocked item is resolved.
- The skeleton conformance is green for Python and Go.
- `pnpm check` is green, and CI is green with the new jobs.

---

## 4. M5 — targets (about 130 tasks, three lanes)

**M5a. Python, F22 (about 40 tasks).**
- Runtime files follow the observed Stainless shape: `_base_client.py`, `_client.py`, `_models.py`, `_response.py`,
  `_streaming.py`, `_exceptions.py`, `_qs.py`, `_files.py`, `_types.py` and pagination. `lib/` is never written. There
  are sync and async clients, with slot templates as in D71.
- Writers:
  - snake_case naming with `reservedTypeNames` (D46);
  - resources;
  - TypedDict params and Pydantic models (v1.9 to v3);
  - `Literal` enums and unions;
  - `NOT_GIVEN`/`omit`;
  - the F10–F19 runtime table.
- Artefacts:
  - `pyproject.toml` (hatchling), with Rye or uv chosen by `use_uv` or by edition;
  - `requires-python` from `python_version_range`;
  - the extras;
  - `scripts/`, the README, `api.md` and `.stats.yml`;
  - generated tests plus the mock.
- A Python conformance driver, sync and async. The matrix is the lowest and highest Python × Pydantic v1 and v2.
- **Gate:** F22 acceptance 1, 2, 4 and 5.

**M5b. Go, F23, the v2 surface then v1 (about 50 tasks; D99).**
- A shared Go core:
  - naming;
  - the module path, with `/vN` and an Error on conflicting keys;
  - option, requestconfig, apijson/apiquery/apiform, pagination, ssestream and errors (no 409 type);
  - **no default timeout** (F20 acceptance 4);
  - every `options.*` key;
  - edition strings taken verbatim.
- The v2 surface: `param.Opt[T]`, `omitzero`, `OfX` unions, `respjson`. The v1 surface: `param.Field[T]`, `F/Null/Raw`.
- A Go driver per surface. The matrix is the declared Go version and the latest.
- **Gate:** F23 acceptance 1, 2, 4 and 5, plus F20 acceptance 4.

**M5c. TS carry-over (about 40 tasks).** Every item that is only unbuilt, plus each one M4d found evidence for:
- **F7:**
  - the per-resource method-name scope (its own design, which changes D38);
  - `paginated-response-naming`;
  - `namingOverride`;
  - `paramVariantTypeNameClash`;
  - the sub-resource class-name clash diagnostic;
  - the union-merge Note.
- **F21:** Node 20 and Deno; `enable_treeshaking`; the refusal kinds; the parity rows with evidence.
- **F11:** `ApiKeySetter`, a cookie API key, `missingCredentialOption`.
- **F13:** the spec-schema overlay, T43-a.
- **F19:** path, header and cookie parameters; `+json`.
- **F35:** `testValue`.
- **F18:** the proofs.
- **F10:** the option kinds.
- **F6:** row 25.
- **F8:** `ConstantNotEmitted`.
- **F42:** `lint --watch`; `--fix`.
- **Hygiene:** the test files over the line cap; the composition-root duplicates; D51 UNC hardening.

**M5 gate.** Every lane gate passes, and every carry-over item is built or re-owned with a reason.

---

## 5. M6 — workflow (about 55 tasks, two lanes)

**M6a. Surface and F41 (about 15 tasks).**
- `test/parity/surface-*` and `compile-runner.ts` move into `packages/surface` behind `ISurfaceReader`, with one reader
  per language:
  - TypeScript: the compiler API;
  - Python: a pinned stdlib-`ast` script;
  - Go: `apidiff` or a `go/types` script.

  The readers work on emitted code, because a Stainless baseline has no SDK model.
- The compile check of baseline tests: `tsc`, pyright, and `go vet` plus `go test -run '^$'`.
- Classification, acknowledging a break with a reason, `stainlex diff --breaking`, and the generated workflow.
- The Anthropic parity gate moves onto the package unchanged.
- **Gate:** F41 acceptance 1–5. Offline output equals CI output.

**M6b. Repo workflow, F37–F40 (about 40 tasks).**
- `IGitHost`:
  - a local git adapter, with an isolated environment and `core.autocrlf=false`;
  - a GitHub REST adapter, using the user's token in the user's CI;
  - a GitLab CI template.

  There is no hosted service (P8).
- **Local fakes only.** No test publishes or opens a real PR. The fakes are a scripted GitHub API, a local npm
  registry, a local PyPI index and a file-based `GOPROXY`.
- **F37:**
  - the branch model and a commit trailer;
  - cherry-pick, then a per-file AST merge, then a conflict PR, with the build queue;
  - rerere and `keep_files`;
  - the invariant `generated..next` equals the custom code;
  - never force-push;
  - D37's output-folder rule relaxed.
- **F38:**
  - release-please file compatibility (S5) and one release PR;
  - Conventional Commits, and the version override by editing the PR title;
  - first version `0.1.0-alpha.1`;
  - the CHANGELOG;
  - deterministic commit messages from the SDK model diff.
- **F39:**
  - npm (OIDC), PyPI (trusted publishing) and Go (tag) workflows;
  - release-doctor;
  - idempotent re-publish;
  - `publish_packages: false`;
  - later-phase registries give `NotYetHonoured`.
- **F40:**
  - `apps/action` with `build`, `preview` and `merge` modes, accepting the Stainless action's inputs (the hosted ones
    are ignored with a Note);
  - preview branches and one PR comment;
  - fork safety;
  - spec polling and the GitLab template;
  - the `preview`, `diff` and `release` commands.
- **Gate:** every F37–F40 criterion (§8) passes on local fixture repos and the fakes.

---

## 6. M7 — migration, parity proof and close (about 35 tasks)

**M7a. F9 and F46 (about 25 tasks).**
- **F9 `stainlex init`.** A deterministic heuristic guess:
  - resources;
  - REST method names;
  - models;
  - the six pagination schemes;
  - `securitySchemes` to client options;
  - `servers[]` to environments.

  It never overwrites, and an LLM is used only through the off-by-default `IAssistProvider` (D13).
- **F46.**
  - `migrate --check-export`, and `migrate` with its report and `--write`.
  - `adopt <repo>`, per [repo adoption](../04-migration/repo-adoption.md): preconditions, C0, regenerate, drift
    classes, G1, integrating through F37, the empty interdiff, the release state, and the `Adoption/*` codes.
  - The publishing handover.
- **The parity proof** on at least three adoption fixtures per language ([success metric](../00-orientation/success-metric.md)
  M4 and M5):
  - old tests compile with 0 failures and run on the mock;
  - the surface diff is classified;
  - wire recordings are equal;
  - 0 custom lines are lost over 10 regenerations;
  - the release continues from the manifest version.

  This closes F21, F22 and F23 acceptance 3 and 4. The config-input rows are re-run wherever a real config exists.
- **D15:** measure whether matching commonly edited file structure reduces conflict PRs.

**M7b. Close (about 10 tasks).**
- The phase gate passes.
- CI is green for TS, Python and Go.
- Two-OS byte identity holds for all three targets.
- The runtime matrices are recorded.
- The parity report v2 is written.
- Then names, proof and the sign-off D-number.

---

## 7. Engineering standards

[Phase 1 §7](phase-1-plan-v1.md) applies unchanged. Phase 2 adds four rules:
- **Python and Go runtime files follow the observed Stainless shape** at the pinned SHAs.
- **Toolchain and formatter versions are pinned.** Output bytes must not depend on the user's install (P3). Builds
  and tests read no network: dependencies come from the seeded caches, and the M4 pinned fetch is the only read
  (D97).
- **No test publishes a package or opens a real PR.**
- **Git and forge adapters run only locally or in the user's CI.** No telemetry (P8).

---

## 8. Verification and acceptance coverage

**Per milestone:**
- named `<feature>-acceptance-<n>` tests;
- conformance green per target;
- `pnpm check` green on Windows through the pre-push hook;
- a manual ubuntu CI run at each milestone close, asked for first (about $1 each);
- `verify-wiki` and `check-phase-gate`.

| Criterion | Gate |
|---|---|
| F22 acceptance 1 (F20, sync and async, lowest and highest Python, Pydantic v1 and v2), 2 (checklist), 4 (Rye or uv by edition), 5 (pyright and mypy) | M5a |
| F23 acceptance 1 (both surfaces, declared and latest Go), 2 (v1 and v2 checklists), 4 (`go vet` and `go build`), 5 (module-path conflict); F20 acceptance 4 | M5b |
| F21 acceptance 1 (Node 20, Deno); carry-over items | M5c, or re-owned at M4d |
| F41 acceptance 1–5 | M6a |
| F37 (10 regenerations, conflict queue, `keep_files`, rerere, no force-push); F38 (five version and changelog cases, title override, `0.1.0-alpha.1`); F39 (OIDC without `NPM_TOKEN`, release-doctor names `PYPI_TOKEN`, dist-tags, idempotent re-publish, no `STAINLESS_API_KEY`); F40 (preview comment, edited messages reaching `next`, fork safety, merge mode, GitLab) | M6b |
| F9 (Petstore, accounts, cursor, no overwrite); F46 acceptance 1–5; F21, F22, F23 acceptance 3 and 4; success metric M4 and M5 | M7a |
| Success criterion 7 (spec change to npm, PyPI and the Go proxy), against the fakes | M6b + M7a |
| Phase gate, CI, two-OS determinism for three targets | M7b |

---

## 9. Decisions each milestone design settles

| # | Decision | Recommendation |
|---|---|---|
| 1 | Reference and adoption fixtures | Prefer repos whose real `stainless.yml` is already pinned |
| 2 | Python toolchain | uv-managed lowest and highest Python; ruff, pyright and mypy pinned |
| 3 | Go versions | 1.22 (the declared default) plus the latest stable |
| 4 | Surface readers | TS compiler API; Python stdlib `ast`; Go `apidiff` |
| 5 | F37 merge technique | git 3-way first; tree-sitter WASM grammars only on a conflict; else a conflict PR |
| 6 | release-please | Embed as a pinned dependency (S5) |
| 7 | Forges | A GitHub adapter plus a GitLab CI template |
| 8 | The hosted-name guard | One allow-listed, detect-only constants file |
| 9 | F42 acceptance 1 against D36 | Keep D36 (no default output path); amend F42 |
| 10 | Names | M4–M7, lanes M5a/b/c, M6a/b, M7a/b; tasks from 300 |
| 11 | Who supplies `ruff` and `gofmt`, at what version | Pin an exact version per edition; `Toolchain/VersionMismatch` (added to F4 first) on a mismatch; check for an npm/WASM ruff to bundle; formatter configs pin LF |
| 12 | Offline Python and Go dependencies | A seeded uv cache and a file-based `GOPROXY` |

---

## 10. Risks

- **Evidence gaps.** Repos change and hosted spec URLs are gone. Pin by SHA and archive. If fewer than three SDKs per
  language qualify, stop and ask.
- **Go doubles.** Two surfaces cost about 1.6× the work. Build a shared core, v2 first.
- **AST merge.** Stainless never published its language coverage. Merge lines first, and use the AST merge only on a
  conflict.
- **Machine limits.** Use `--maxWorkers=2`, at most three or four heavy agents, and check RAM before each spawn.
- **CI cost.** Each run is about $1. Run only at milestone closes, and ask first.

---

## Related

- [Phase 1 plan v1](phase-1-plan-v1.md), [build order](../05-roadmap/build-order.md),
  [success criteria](../05-roadmap/success-criteria.md), [pending work](../05-roadmap/pending-work.md)
- [Phase 2 decision log](../06-decisions/decision-log-phase-2.md), [phase 2 milestone pages](phase-2/index.md)

## Appendix A (2026-11-10): the evidence provenance rule

An addition to §7, appended because versioned pages are never overwritten: [M4 design](phase-2/m4-design-v1.md) §3.4,
[D103](../06-decisions/decision-log-phase-2.md) item 2. A file or line counts as Stainless evidence only when it comes from a release made before any
generator switch, and: Python and TypeScript files carry the generated-file banner (commit author is not enough, because Stainless re-commits human
patches as the bot) or, for the fixed runtime files, are identical across two independent same-vintage SDKs, as for Go (controller ruling 2026-11-10,
task 305; to be confirmed with the M4 sign-off); Go files carry either the banner, or membership of the fixed runtime set (design §3.3.1) identical
across two independent same-vintage SDKs; a single line inside a generated file arrived in a `stainless-app[bot]` codegen commit, not a human PR (R4's
method), per `git log -S`. Castiron files (OpenAI since 2026-08-12) never count.
