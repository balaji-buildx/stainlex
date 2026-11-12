---
title: M6 surface plan (v1) — tasks 530–549, the public surface and F41
version: 1
status: approved with the design 2026-11-10 (ON-15)
milestone: M6
---

# M6 surface plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section
> below or on the [M6 repo plan](m6-repo-plan-v1.md) pages; a brief is enough on its own. Read the
> [M6 design](m6-design-v1.md) section a brief cites when it needs the why. The new diagnostics and the five new
> exceptions are on [M6 design, tasks](m6-design-tasks-v1.md#new-diagnostics). Recon R2 (toolchains) is
> `.superpowers/sdd/m4-recon/r2-toolchain.md`.

**Goal.** Give **stainlex** its workflow milestone. M6a (this page) promotes the parity surface tools into
`@stainlex/surface`, adds a Python and a Go surface reader, and detects breaking changes by surface diff and baseline
compile check, through `stainlex diff --breaking` and a generated workflow (F41). M6b (the repo plan) carries custom
code through regeneration, releases, publishes and ships the CI action (F37–F40). Stainlex is the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration.

**Spec.** [M6 design](m6-design-v1.md) and [its task table](m6-design-tasks-v1.md), accepted by the controller as
ON-15 (delegated by the user overnight). The branch is `p2-integration`. Prerequisite: M4 task 303's pinned reference
fixtures (`test/reference/<fixture>/reference.json`, SHAs in
[reference SDKs](../../03-stainless-reference/reference-sdks-v1.md)) are on the branch before 537 and 539 start.

## Global constraints

- **Code limits.** Production files ≤ 300 counted lines (artefacts ≤ 350), functions ≤ 60 lines, complexity ≤ 8.
  Test `describe` blocks ≤ 400 lines, test files ≤ 800. A file moved out of `test/` falls under the production caps:
  count its lines and split it in the same task.
- **Code style.** No `eslint-disable`, no `any`, no inline object types. `I`-prefixed interfaces in `interfaces/`.
  Typed exceptions (`DomainException`, with `code` and `exitCode`). Detailed JSDoc on new methods. A new diagnostic
  code goes into F4's table (`packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts`, with the
  generated catalogue) before any code uses it: tasks 530 and 550 do this for all of M6.
- **Placement.** A new adapter role noun (`typescript.surface-reader.ts`, `github.review-request-host.ts`,
  `npm.registry-publisher.ts`, …) is a new `folderBySuffix` row in `tools/check-file-placement.mjs`, added by the task
  that first uses it. A new package is added to `tsconfig` references, the vitest `unit` project and `pnpm -r`.
- **Config keys.** A task that honours a key (`codeflow.detect_breaking_changes`, `codeflow.reviewers`,
  `codeflow.publish_packages`, `targets.*.keep_files`, `targets.*.production_repo`, `targets.*.publish.*`) adds it to
  the typed interface (`ICodeflowConfig` and siblings), the schema and `honoured-keys.constant.ts`, and runs
  `node tools/generate-key-ownership.mjs --check`. Ownership rows already exist; never move one.
- **Never invent a Stainless key, default, diagnostic or output shape.**
  - Cite `wiki/03-stainless-reference/` or the observed pages from tasks 531 and 551, and label the rest UNCONFIRMED.
  - A file counts as Stainless evidence only under the provenance rule (M4 design §3.4, D103 item 2).
  - Paraphrase sources and never copy them. Short identifiers are fine.
  - A value the design leaves open (a size cap, a group name, a version) is chosen in the named task and proposed in
    its report, never filled from memory.
- **Network.**
  - Network reads happen only in evidence tasks 531 and 551 (pinned by SHA, D97) and the dependency installs of spikes
    552–554.
  - Builds and tests read no network. Downloaded files are untrusted: they go in their own directory and are never
    executed.
- **No real forge, no real registry.** No test publishes a package, pushes to a real remote or opens a real PR or MR.
  Every remote is a bare local repo with `receive.denyNonFastForwards`; every forge and registry is a scripted
  in-process fake on `127.0.0.1` (tasks 567, 583, 593).
- **Git.** Every git call goes through `GitRepositoryService` (task 533): the process port, an isolated environment,
  `core.autocrlf=false` and a fixed identity. No push argument list ever holds `--force`, `--force-with-lease` or a
  `+` refspec.
- **The hosted identifiers** (`stainless_api_key`, `stainless-app[bot]`, `stainless-sdks`) live only in
  `packages/repo/src/constants/hosted-stainless-identifiers.constant.ts` (ON-3's one file). Action metadata naming
  them is generated into `apps/action/dist/`, which the guard skips.
- **Wiki edits.**
  - Spec pages get dated appends.
  - Never hand-edit `wiki/_exports/` or `wiki/99-method/raw/`.
  - After a wiki change, run `python tools/verify-wiki.py` and `python tools/generate-exports.py`.
- **Test runs.** Every vitest run uses `--maxWorkers=2`. Implementers run only the affected specs, eslint on changed
  files, and the repo-wide `pnpm typecheck`, specs included (ON-14). The controller runs the full gates.
- **Commits.**
  - Local commits per task, with no trailers.
  - Never `--no-verify`, never `git stash`.
  - Only the controller pushes, and only on the user's say-so.
  - New names beyond design decision 5 are proposed in the task report for the user to confirm.

## Review focus

Five failure modes the design implies but no acceptance row pins. Each is pinned by a named test in its owning task.

1. **An edited `merge` message drops the trailers.** A human edits the commit-message block; the integrated commit
   then lacks `Stainlex-Generated-Commit`, so the queue and the loop guard break. Pinned in task 590
   (`keeps the stainlex trailers under an edited message`).
2. **The conflict resolution merge has the wrong first parent.** If the `-s ours` merge's first parent is not the
   integrated tip, the first-parent queue and the changelog walk skip or repeat commits. Pinned in task 564
   (`the resolution merge's first parent is the integrated tip`).
3. **CRLF makes the invariant fail on Windows.** A user's global `core.autocrlf=true` would change bytes and so
   patch-ids, giving a false `Repo/CustomCodeChanged`. Pinned in tasks 533 (`ignores the user's global autocrlf`) and
   559 (`a CRLF custom file gives an empty interdiff`).
4. **The Python and Go readers are not byte-stable.** Path separators, dict order or `go/printer` spacing differ by
   OS, so CI and laptop surfaces differ (F41-4). Pinned in tasks 537 and 539 (`the canonical JSON matches the
   committed golden`, compared by SHA-256, with `\` never in a path).
5. **A half-done release is not repaired.** The tag was pushed but creating the forge release failed; a rerun must
   create the release and not re-tag. Pinned in task 576 (`a rerun after a failed release creates only the release`).

---

## Task index (M6a)

| Task | Lane | Size | What |
|---|---|---|---|
| 530 | diag | S | The four `Breaking/*` rows in F4; catalogue regenerated |
| 531 | evidence | M | `detect-breaking-changes` shapes and test layouts; a second (real-break) tag per reference SDK |
| 532 | code | M | `@stainlex/surface`: the neutral model, `ISurfaceReader`, the verdict enums |
| 533 | code | M | `@stainlex/repo`: read-only `GitRepositoryService`; the process port |
| 534 | code | L | `TypeScriptSurfaceReader`, moved out of `test/parity` |
| 535 | code | L | The generic diff and rename pairing; parity rewired, byte-identical gate |
| 536 | code | M | The breaking classifier and the TS rules |
| 537 | code | L | `read_surface.py` and the Python reader |
| 538 | code | M | The Python rules |
| 539 | code | L | The Go reader program and adapter |
| 540 | code | M | The Go rules |
| 541 | code | L | The baseline compile check, per language |
| 542 | code | M | The SDK-model diff and attribution |
| 543 | code | M | Acknowledgement: the surface-symbol location and the ignore reason |
| 544 | cli | M | `stainlex diff`; the result schema; the stub removed |
| 545 | code | M | The generated `detect-breaking-changes` workflow and script |
| 546 | proof | M | F41 acceptance 1, 2 and 4 (CLI side) on TS |
| 547 | proof | M | The Python and Go F41 tests on the reference pairs |
| 548 | wiki | S | F41, output parity §4 and F42 updates |
| 549 | close | S | M6a close |

**Order.** 530, 531, 532 and 533 start in parallel. Then 534 → 535 → 536; 537 → 538 and 539 → 540 run beside them;
541 and 542 after their inputs; 543 → 544 → 545 → 546; 547, 548, 549 last. Beyond the design table, 547 also needs
531 (its pinned pairs). M6a runs in parallel with M6b's
550–570. M6b's index is on the [M6 repo plan](m6-repo-plan-v1.md).

---

## M6a tasks

### Task 530: the `Breaking/*` diagnostics (S)
- **Files.** `wiki/02-spec/f04-diagnostics.md` (Stainlex-only table, dated append); regenerate
  `packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts` with `node tools/generate-diagnostic-catalogue.mjs`.
- **Rows** (owner F41): `Breaking/SurfaceChanged` Error; `Breaking/BaselineTestFailed` Error; `Breaking/BaselineMissing`
  Note; `Breaking/SurfaceUnreadable` Error. The "raised when" text is the task table's.
- **Tests.** `pnpm harness` passes (`--check` of the catalogue); `diagnostic-catalogue.constant.spec.ts` unchanged.
- **Commit:** `docs(wiki): the Breaking diagnostics in F4 (M6 task 530)`. **Depends on:** none.

### Task 531: evidence, breaking-change workflow shapes (M)
- **Read (D97), at the pinned SHAs** of [reference SDKs](../../03-stainless-reference/reference-sdks-v1.md):
  `scripts/detect-breaking-changes` and `.github/workflows/*breaking*` in anthropic-sdk-typescript 0.85.0,
  anthropic-sdk-python v0.90.0, anthropic-sdk-go v1.31.0 and openai-python v2.53.0 (ON-10); the public-API test
  layout of each (`tests/api-resources/`, `tests/api_resources/`, `*_test.go`).
- **Pin a second tag per reference SDK** whose diff from the pinned one has at least one real break (a removed or
  renamed method), as `test/reference/<fixture>-<tag>/reference.json` (task 302's layout), and record the break.
- **Output.** New page `wiki/03-stainless-reference/breaking-change-observed-v1.md` (listed in that folder's
  `index.md`): file names, triggers, job steps, the baseline ref, the test layout per language, each cited
  `repo path:line@sha7`.
- **What to pin.** Each workflow's action references with SHA and retrieval date; the script's check commands.
- **UNCONFIRMED looks like:** a file whose banner or release fails the provenance rule (openai-python's script is
  customer-owned) is listed under "UNCONFIRMED: no Stainless-origin evidence" with the reason, and task 545 then
  writes stainlex's own shape, labelled so.
- **Commit:** `docs(wiki): breaking-change workflow shapes observed (M6 task 531)`. **Depends on:** none.

### Task 532: `@stainlex/surface` (M)
- **Files.** `packages/surface/` (`package.json` as `@stainlex/surface`, `tsconfig*.json`, `src/index.ts`);
  `src/interfaces/i-public-surface.ts`, `i-surface-symbol.ts`, `i-surface-parameter.ts`, `i-surface-change.ts`;
  `src/enums/surface-symbol-kind.enum.ts`, `parameter-passing.enum.ts`, `surface-change-kind.enum.ts`,
  `compatibility-verdict.enum.ts`; `src/ports/surface-reader.port.ts`.
- **Produces** (design §3.1.1–2):
  - `IPublicSurface { target: string; symbols: ISurfaceSymbol[] }`, sorted by ordinal `path`;
  - `ISurfaceSymbol { path; kind: SurfaceSymbolKind; typeText; isOptional; isNullable; parameters: ISurfaceParameter[] }`;
  - `ISurfaceParameter { name; passing: ParameterPassing; isOptional }`, `ParameterPassing` = `positional`,
    `keyword`, `rest`;
  - `SurfaceChangeKind` = `added`, `removed`, `changed`, `renamed`; `CompatibilityVerdict` = `breaking`, `additive`,
    `neutral`;
  - `ISurfaceReader { readonly target: string; read(sdkDirectory: string): Promise<IPublicSurface> }`.
- **Tests.** A spec that the module exports each member; `pnpm typecheck`.
- **Commit:** `feat(surface): the neutral public surface model and the reader port`. **Depends on:** none.

### Task 533: `@stainlex/repo`, read-only git (M)
- **Files.** `packages/repo/` (`@stainlex/repo`); `src/services/git-repository.service.ts`;
  `src/exceptions/git-command-failed.exception.ts` (`gitCommandFailed`, exit 1),
  `revision-not-found.exception.ts` (`revisionNotFound`, exit 2). **The process port:** move `IChildProcessRequest`
  and `IChildProcessOutcome` from `packages/core/src/interfaces/` to `packages/writer-kit/src/interfaces/` (core
  re-imports them; no copy), and add `packages/writer-kit/src/ports/process-runner.port.ts`:
  `IProcessRunner { run(request: IChildProcessRequest): Promise<IChildProcessOutcome> }`. `ChildProcessService`
  implements it; `core.module.ts` binds it. (Repo cannot import core, which composes it.)
- **Produces.** `GitRepositoryService(runner: IProcessRunner, gitExecutable: string)`:
  `resolveRevision(repo, ref): Promise<string>`, `archiveRevision(repo, ref, targetDirectory): Promise<void>`,
  `findBaseline(repo): Promise<string | null>` (the `breaking-change-baseline` tag, else the release branch, else
  `null`). Every call sets `isEnvironmentIsolated`, `-c core.autocrlf=false` and a fixed author and committer.
- **Tests** (`git-repository.service.spec.ts`, a temp repo): resolves a tag and a branch; an unknown ref throws
  `RevisionNotFoundException`; archive writes the tree; the baseline order; **`ignores the user's global autocrlf`**
  (a `GIT_CONFIG_GLOBAL` with `core.autocrlf=true` leaves LF bytes LF).
- **Commit:** `feat(repo): a read-only git service and the process runner port`. **Depends on:** none.

### Task 534: `TypeScriptSurfaceReader` (L)
- **Files.** Move `test/parity/surface-extractor.ts`, `surface-export-walker.ts`, `surface-declaration.ts` and
  `surface-type-text.ts` (and the interfaces and enums only they use) to `packages/surface/src/services/`; add
  `src/services/typescript.surface-reader.ts` and a `folderBySuffix` row for `.surface-reader.ts`. `test/parity`
  imports from `@stainlex/surface`. Split any file over 300 counted lines.
- **Produces.** `TypeScriptSurfaceReader implements ISurfaceReader` (`target: 'typescript'`), mapping `ISdkSurface`
  to `IPublicSurface`: exports and members become symbols (`Message#role`), resource methods become
  `Client.messages.create` paths, parameters are `positional`.
- **Tests.** The moved `surface-extractor.spec.ts` and `surface-extractor-source.spec.ts` pass unchanged in place;
  a new spec reads `test/fixtures/parity-surface-ts` and asserts the symbol paths `Client.messages.create` and
  `Message#role` and the sorted order.
- **Commit:** `refactor(surface): move the TypeScript surface reader out of test/parity`. **Depends on:** 532.

### Task 535: the diff and rename pairing (L)
- **Files.** `packages/surface/src/services/surface-diff.service.ts`; `test/parity/surface-diff.ts`,
  `surface-diff-runner.ts` and `surface-classifier.ts` consume it. The parity triage classifier stays in `test/parity`.
- **Produces.** `SurfaceDiffService.diff(base: IPublicSurface, head: IPublicSurface): ISurfaceChange[]`;
  `ISurfaceChange { kind; path; renamedFrom: string | null; base: ISurfaceSymbol | null; head: ISurfaceSymbol | null }`.
  A removed and an added symbol under one parent with an identical member set pair as `renamed` (design §3.1.3).
- **Tests.** `surface-diff.service.spec.ts`: added, removed, changed; a rename of `messages.create` to
  `messages.send` with identical members gives one `renamed` change naming both; differing members give no pairing.
  **Gate:** `pnpm test:parity` writes `surface-differences.json` byte-identical to the committed
  `test/parity/anthropic-0.85.0/surface-differences.json` (compare SHA-256 before and after, in the report).
- **Commit:** `refactor(surface): the generic surface diff, used by the parity run`. **Depends on:** 534.

### Task 536: the breaking classifier and TS rules (M)
- **Files.** `src/services/breaking-classifier.service.ts`; `src/ports/compatibility-rules.port.ts`
  (`ICompatibilityRules { readonly target: string; judge(change: ISurfaceChange): CompatibilityVerdict }`);
  `src/services/typescript.compatibility-rules.ts` (a new `.compatibility-rules.ts` placement row).
- **Rules (TS).** Parameter names are not surface; a new optional member or parameter is `additive`; a removal, a
  rename, an optional made required or a narrowed type is `breaking`; a doc-only change is `neutral`.
- **Tests.** `typescript.compatibility-rules.spec.ts`: renamed parameter → `neutral`; new optional parameter →
  `additive`; renamed method → `breaking`; optional to required → `breaking`.
- **Commit:** `feat(surface): the breaking classifier and the TypeScript rules`. **Depends on:** 535.

### Task 537: the Python surface reader (L)
- **Files.** `packages/surface/readers/read_surface.py` (stdlib `ast` only); `src/services/python.surface-reader.ts`
  (runs it through `IToolchain` kind `python` and `IProcessRunner`); `Breaking/SurfaceUnreadable` on a parse failure.
- **Reads** (design §3.1.2): `__init__.py` re-exports and `__all__`; classes, methods with `@overload`s, TypedDict
  `Required`/`NotRequired`, Pydantic fields, `Literal` members; parameters with `keyword`/`positional`, keyword-only
  after `*`. Emits canonical JSON (sorted keys, ordinal symbol order, `/` paths, LF).
- **Tests.** Reads anthropic-sdk-python v0.90.0 and isaacus from the pinned cache; asserts
  `Anthropic.messages.create` exists with keyword parameters; **`the canonical JSON matches the committed golden`**
  (SHA-256 under `test/fixtures/surface/python/`); a syntax error file gives `Breaking/SurfaceUnreadable` naming it.
- **Commit:** `feat(surface): the Python surface reader (stdlib ast)`. **Depends on:** 532.

### Task 538: the Python rules (M)
- **Files.** `src/services/python.compatibility-rules.ts`.
- **Rules.** A renamed keyword is `breaking`; positional to keyword-only is `breaking`; `NotRequired` to `Required` is
  `breaking`; a removed `Literal` member is `breaking`, an added one `additive`; a removed overload is `breaking`.
- **Tests.** One spec case per rule, each from two hand-written `.py` fixtures read through 537.
- **Commit:** `feat(surface): the Python compatibility rules`. **Depends on:** 536, 537.

### Task 539: the Go surface reader (L)
- **Files.** `packages/surface/readers/go/main.go` (stdlib `go/parser`, `go/ast`, `go/printer`; no `go.mod`
  dependency); `src/services/go.surface-reader.ts` (`go run` through `IToolchain` kind `go`, `GOFLAGS=-mod=mod`, no
  module download).
- **Reads.** Exported types, functions, methods, struct fields, interface method sets (with whether an unexported
  method seals it), constants. Canonical JSON as in 537.
- **Tests.** hypeman-go v0.21.0 (v2) and knock-go v1.5.0 (v1) from the pinned cache; asserts a sealed interface is
  marked; **`the canonical JSON matches the committed golden`**; runs with an empty `GOPROXY=off`.
- **Commit:** `feat(surface): the Go surface reader (go/ast)`. **Depends on:** 532.

### Task 540: the Go rules (M)
- **Files.** `src/services/go.compatibility-rules.ts`.
- **Rules.** A method added to a sealed interface is `additive`, to an open one `breaking`; a new struct field is
  `additive`; a removed field or changed field type is `breaking`; a `param.Opt[T]` field changed to `T` is
  `breaking`. Cite apidiff's documented exemptions in JSDoc.
- **Tests.** One case per rule, from Go fixtures read through 539.
- **Commit:** `feat(surface): the Go compatibility rules`. **Depends on:** 536, 539.

### Task 541: the baseline compile check (L)
- **Files.** Generalise `test/parity/compile-runner.ts` into `packages/surface/src/services/baseline-compile-check.service.ts`;
  `ISurfaceReader` gains `readonly baselineTests: IBaselineTestLayout` (`directories`, `filePattern`) and
  `parseCheckFailures(output: string): IBaselineTestFailure[]` (`{ testFile; symbol: string | null; message }`).
  The parity `CompileRunner` keeps working through the service.
- **Steps.** Take the baseline's tests (`GitRepositoryService.archiveRevision`), lay them over the new output in a
  scratch directory, run the target's `checkCommands`. Layouts: TS `tests/` with `tsc --noEmit`; Python
  `tests/api_resources` and the client tests with pyright `--outputjson`; Go `*_test.go` with `go vet ./...` and
  `go test -run '^$' ./...`. Each failure raises `Breaking/BaselineTestFailed`; no baseline gives
  `Breaking/BaselineMissing` (Note).
- **Tests.** One parser spec per language on captured output; the TS case on a fixture rename fails naming the test
  file and symbol; the parity compile case is unchanged.
- **Commit:** `feat(surface): the baseline compile check, per language`. **Depends on:** 533, 534.

### Task 542: the SDK-model diff (M)
- **Files.** `packages/sdk-model/src/services/sdk-model-diff.service.ts`; `ISdkModelDiff` (`addedMethods`,
  `removedMethods`, `changedMethods`, `changedDefaults`, each with `configKeyPath: string | null`).
- **Tests.** Two models from `test/fixtures/sdk-model`: an added method; a removed method naming its
  `resources.*.methods.*` key; a changed timeout and retries default listed in `changedDefaults`; an equal pair gives
  an empty diff.
- **Commit:** `feat(sdk-model): the SDK-model diff with the config key responsible`. **Depends on:** 532.

### Task 543: acknowledgement (M)
- **Files.** `IDiagnosticLocation` gains `surface: ISurfaceLocation | null` (`{ target; symbol }`, null like its
  siblings; the interface lives in `packages/diagnostics/src/interfaces/`, so diagnostics never imports surface);
  `diagnostic.schema.ts`, and `cliResultSchemaVersion` 2 → 3 (a new key the closed v2 diagnostic schema refuses, as
  `patch` was for v2); `ISuppressionRule` gains `reason: string | null`, filled by
  `packages/config/src/services/diagnostic-ignore-rule.service.ts`; `diagnostic-suppression.service.ts` matches a
  `location` value of the form `<target>:<symbol>` against `location.surface`. F4: a dated note on the form.
- **Tests.** `typescript:Client.messages.create` suppresses that `Breaking/SurfaceChanged` and no other; the kept
  rule exposes its `reason`; a rule left unmatched once the baseline moves gives `Config/UnusedIgnore`; existing
  JSON goldens differ only by `"surface": null`.
- **Commit:** `feat(diagnostics): acknowledge a break by its surface symbol`. **Depends on:** 530, 536.

### Task 544: `stainlex diff` (M)
- **Files.** `apps/cli/src/services/command-registration.service.ts` (`diff <base> [head]`, `--breaking`,
  `--sdk-repo <dir>`, `--format json`); `apps/cli/src/interfaces/i-diff-command-options.ts`;
  `apps/cli/src/schemas/diff-result.schema.ts`, added to `result.schema.ts`'s `anyOf`; remove `diff` from
  `later-phase-commands.constant.ts`.
- **Behaviour.** Builds `base` and `head` (spec and config repo revisions; `head` defaults to the working tree) into
  scratch directories, never an output path; reads both surfaces; runs the classifier, the model diff and, with
  `--breaking`, the compile check (base build's tests, or the `--sdk-repo` baseline).
- **Tests.** `cli-program.diff.spec.ts`: the JSON validates against the schema; `stainlex diff` is no longer a stub;
  the output path is untouched.
- **Commit:** `feat(cli): stainlex diff`. **Depends on:** 541, 542, 543.
- **Dated 2026-11-11 (controller, after Task 543).** `stainlex diff --breaking` builds each classified change as a `Breaking/SurfaceChanged` diagnostic whose `location.surface` is `{ target, symbol: change.path }` (the reader's owner path), so Task 543's acknowledgements match it. `DiagnosticSuppressionService.apply` must also return each suppressed diagnostic with the rule that matched it, so the acknowledgement's `reason` reaches the output. Test: an acknowledged break does not fail the check and is listed with its reason.
- **Added 2026-11-11 (task 545 fix round 1).** 544 also wires `stainlex diff --breaking` into the generated
  `detect-breaking-changes` workflow and script (`BreakingChangeWorkflowService`, task 545), as the step that replaces
  Stainless's Python `griffe` script (F41, recorded divergence). Test: the generated workflow for each of TypeScript,
  Python and Go holds the `stainlex diff --breaking` step, asserted structurally.
- **Dated 2026-11-11 (controller, ruling ON-38).** Supersedes the dated line asking 544 to wire `stainlex diff --breaking` into Task 545's SDK-repo workflow: that workflow keeps the baseline compile check, and `stainlex diff --breaking` runs in the config repo's CI through the F40 action (M6b).

### Task 545: the generated breaking-change workflow (M)
- **Files.** `packages/artefacts/src/services/breaking-change-workflow.service.ts`; honour
  `codeflow.detect_breaking_changes` (Config-keys constraint). Per target: `.github/workflows/detect-breaking-changes.yml`
  and `scripts/detect-breaking-changes`, shaped from 531's page (or stainlex's own, labelled UNCONFIRMED).
- **Tests.** Off → neither file; on → both, YAML structurally asserted (job, baseline ref, action SHAs from 531);
  the script runs the compile check in the SDK's own toolchain on the TS fixture; `check-no-hosted-stainless
  --sdk-output` passes.
- **Commit:** `feat(artefacts): the detect-breaking-changes workflow`. **Depends on:** 531, 541.

### Task 546: F41 acceptance on TS (M)
- **Files.** `test/e2e/m6-f41-breaking.e2e.spec.ts`; fixtures under `test/fixtures/breaking/`.
- **Tests.** `f41-acceptance-1`: a config rename gives `Breaking/SurfaceChanged` (renamed, old and new named) and
  `Breaking/BaselineTestFailed`; `f41-acceptance-2`: a new optional parameter is `additive` with no diagnostic;
  `f41-acceptance-4` (CLI side): `diff --breaking --format json` output is committed as
  `test/fixtures/breaking/diff-result.golden.json`; task 587 asserts the action's bytes equal it.
- **Commit:** `test(e2e): F41 acceptance 1, 2 and 4 on TypeScript`. **Depends on:** 544.
- **Dated 2026-11-11 (controller, after Task 543).** F41 acceptance 5 end to end: an acknowledged break (a `diagnostics.ignored.Breaking/SurfaceChanged` entry with `location: '<target>:<symbol>'` and a `reason`) no longer fails `stainlex diff --breaking` and appears with its reason in the release-note input.
- **Dated 2026-11-12 (controller, after the Task 544 review, C1).** F41 acceptance 1 needs both the surface diff and the baseline compile check to catch a rename. A renamed model is caught only by the surface diff, because generated tests never name model types. Add a fixture whose baseline test imports the model type, so the compile check fails on the rename too.

### Task 547: Python and Go F41 tests (M)
- **Files.** `test/e2e/m6-f41-readers.e2e.spec.ts`, parameterised by target.
- **Tests.** On 531's pinned pairs: the known break is `breaking`; a known additive change is `additive`. The writer
  cases are `it.skipIf` until M5 registers `python` or `go`, so they re-run unchanged then.
- **Commit:** `test(e2e): F41 on the Python and Go reference pairs`. **Depends on:** 531, 538, 540, 541.
- **Dated 2026-11-12 (controller, after the Task 547 review, I2).** The cache holds only `api.md` for the second tags of 531's pairs, so 547 runs a pinned base and a scripted head (a rename, an optional parameter). Follow-up, unowned: cache the real second-tag sources (a `pnpm reference:fetch` of anthropic-sdk-python 0.40.0 and the Go second tag) and swap them in as the heads.

### Task 548: wiki updates (S)
- F41: status, and the surface read from emitted code (replacing "SDK model public surface"); output parity §4: stdlib
  `ast`, not griffe; F42: the `diff` row. Dated appends only. **Commit:** `docs(wiki): F41, output parity and F42
  after M6a`. **Depends on:** 546.

### Task 549: M6a close (S, controller)
- `pnpm check`, `verify-wiki`, the parity byte-identical gate from 535, and an M6a proof note on the design.
  **Commit:** `docs(wiki): the M6a proof notes`. **Depends on:** 530–548.
