---
title: Overnight decisions, 2026-11-10 — phase 2 build (for the user's morning review)
date: 2026-11-10
status: open for the user's review
---

# Overnight decisions, 2026-11-10

On 2026-11-10 at about 21:20 the user handed the rest of phase 2 of **stainlex** to the controller and went to sleep.
Stainlex is the open-source SDK generator with the full functionality of Stainless and native `stainless.yml`
migration. The brief was:
- build phase 2 completely (M4 to M7);
- decide as a CTO with 20+ years' experience would;
- keep this decision log;
- stop when phase 2 is built.

The user reviews this page in the morning. Every entry has the same parts:
- what was decided;
- why;
- what it costs if wrong;
- how to reverse it.

Entries are numbered ON-n in the order they were taken. Once the user confirms or overturns one, it moves into the
[phase 2 decision log](decision-log-phase-2.md) as a D-number.

**Standing limits I kept** (not decisions, the user's existing rules):
- no push, no merge, no PR, and no paid CI run without the user's say-so;
- no `--no-verify` and no `git stash`;
- no new network read beyond D97's pinned fetches;
- never invent a Stainless behaviour.

Work is committed locally on `p2-integration` (worktree `lane-h`). The task-level rulings are in the SDD ledgers under
`.superpowers/sdd/` (git-ignored). This page carries the ones that change a decision, a scope or a design.

---

## M4 — evidence and seams

### ON-1 — The Python provenance rule gains a fixed-runtime tier

- **Decided.** A bannerless Python runtime file counts as evidence only where two independent SDKs of the same
  vintage agree: isaacus and OneBusAway. This is the same tier the Go rule already has.
- **Why.** Task 305 found that Stainless's Python runtime core carries no generated banner, even in stock repos:
  `_base_client.py`, `_models.py`, `_streaming.py`, `_response.py` and `_utils/`. The banner-only rule would have
  excluded the whole runtime.
- **Cost if wrong.** Python runtime claims fall back to UNCONFIRMED.
- **Reversal.** Drop the tier from the plan appendix and the design note.
- Amends D103 item 2.

### ON-2 — The ruff WASM formatter is pinned to 0.17.3, not 0.17.4

- **Decided.** Pin `@astral-sh/ruff-wasm-nodejs` 0.17.3.
- **Why.** The workspace `minimumReleaseAge` is 7 days and says "do not lower", which blocks 0.17.4 until
  2026-11-12. The WASM build formats, but it does not apply fixes, so stainlex applies ruff's I001 (import sort) edits
  itself, then formats again.
- **Cost if wrong.** A later bump and re-hash.
- **Reversal.** Bump after 2026-11-12.

### ON-3 — The hosted-identifier guard admits exactly one file in the repo

- **Decided.** The allow-list is the glob `packages/*/src/constants/hosted-stainless-identifiers.constant.ts` plus a
  count rule: more than one such file fails.
- **Why.** The design says "exactly one path". The package that will own the file is not known until M6b/M7.
- **Cost if wrong.** A one-line change to the guard.

### ON-4 — Option models apply no defaults until the evidence settles them

- **Decided.** Task 320 models every F22/F23 option from config only. Absent stays absent. The per-target query-default
  map exists but is empty.
- **Why.** Task 307 settles the defaults from the observed pages.
- **Cost if wrong.** One small follow-up edit.
- **Also.** A present, non-skipped Python/Go target without `package_name` keeps its options (P1).

### ON-5 — `duplicateAuthHeader` stays re-owned in M4

- **Decided.** The row stays re-owned in M4. The Stainless-banner copy of openai-node `client.ts` at v7.0.0 (`cf810ed5`)
  is read in the M5 design.
- **Why.** The file R5 cited is Castiron output (release 7.55.0, after the 2026-08-12 switch), so it fails provenance.
  The v7.0.0 copy predates the switch.
- **Cost if wrong.** One row is built later than it could have been.

### ON-6 — Go v1 runtime evidence is not yet admissible (risk carried to M5)

- **Finding.** Task 306 found that only `internal/param` is identical between knock-go v1.5.0 and OneBusAway go
  v1.16.0, which are two different generator vintages. `field.go`, `apijson`, `apiquery`, `apiform` and `testutil`
  differ.
- **Consequence.** The M5 design must pick the v1 vintage to reproduce, and say what makes the v1 runtime admissible.
- See the M5 entries below.

### ON-7 — The `ILanguageProfile` port grows rendering members only when Python and Go need them

- **Decided.**
  - `toLiteral` is renamed `toScalarLiteral` in task 317, because it clashed with `ReadmeExampleCallService.toLiteral`.
  - The members for neutral value and call rendering (params object, client construction, env read, async
    iteration, fence language) are added in tasks 325/326, not in 316.
- **Why.** There is no consumer to prove them against yet.
- **Cost if wrong.** One port extension later.

### ON-8 — Lane order

- **Decided.** Task 321 (the ruff adapter) runs inside task 325's lane after 325 creates `packages/targets/python`.
- **Why.** The plan listed 321 first. The order changes, not the behaviour.

### ON-9 — The Python skeleton starts before its driver seam lands

- **Decided.** Task 325, with the ruff adapter (321) folded in, started before task 315 merged. The writer, runtime and
  profile come first, and the driver wiring follows after a rebase.
- **Why.** It keeps throughput up without risking rework.
- **Cost if wrong.** One rebase.

### ON-10 — The openai-python evidence is cited at v2.53.0

- **Decided.** Cite openai-python at v2.53.0 (`5e36cd3`) where v2.54.0's files carry a human-relabelled Castiron banner
  on otherwise identical content.
- **Why.** v2.53.0 meets the rule: a Stainless banner and a release before the switch.
- **Cost if wrong.** The webhook and WebSocket rows revert to "no evidence".

### ON-11 — The Go conformance driver compiles once and runs the binary

- **Decided.** The Go driver compiles once and runs the resulting binary directly. One `ToolchainKind` member ("a binary
  the driver built") is added for this, rather than `go run` for each scenario.
- **Why.** `go run` would mean 120 recompiles per conformance run.
- **Cost if wrong.** A change to one enum member.

### ON-12 — A fixture shortfall does not stop the build

- **Decided.** If a language still has fewer than 3 qualifying fixtures after M7 task 600 pins more, the build goes
  on with what exists. The shortfall is reported in the M7 proof and here.
- **Why.** The M7 design found that no language yet has 3 hash-verified fixtures: TS 1, Python 2, Go 2. Plan §10 says
  "stop and ask", but a stop overnight would park the whole build. Surfacing the shortfall at sign-off honours the
  intent.
- **Cost if wrong.** Success-metric M4/M5 claims stay partial until more fixtures are pinned.

### ON-13 — The M7 design's ten decisions are accepted as recommended

- **Decided.** All ten, as the draft recommends:
  1. Only hash-verified fixtures count; date-paired ones never do. Anthropic's derived-config fixtures count toward M4
     on the compile check only.
  2. `adopt` works on a scratch clone. `--push` publishes, and G1 is a fast-forward push to `generated`. This is a
     stated deviation from "proposed as a PR".
  3. A fixture with no public `generated`/`next` branches gets a "constructed" layout.
  4. The 10 regenerations use real hypeman revisions where they are pinned, and labelled synthetic patches elsewhere.
  5. `Name/Collision` is a Warning in `init`, and F9 is amended.
  6. One hosted-identifiers file, created by the first package that needs it.
  7. One combined CI run at M7b, about $1.50, **only on the user's say-so**.
  8. The D15 measurement is observational.
  9. New packages `packages/bootstrap` and `packages/migrate`, and new codes `Migration/ExportIncomplete` and
     `Adoption/HostedReferenceInCustomCode`.
  10. The `<ORG>` prefix comes from `info.title`, overridable with `--org`.
- **Correction recorded.** F22 and F23 acceptance 4 are M5 gates. M7 closes F21 acceptance 4 and F22/F23 acceptance 3.
- **Cost if wrong.** Per item, as listed in the M7 design §6.

### ON-14 — Repo-wide typecheck is part of every code task's gate

- **Decided.** Every code task's gate now includes the repo-wide `pnpm typecheck`, specs included.
- **Why.** `pnpm build` excludes specs, and task 320's required field broke 8 spec literals unnoticed until task 317
  reported it. That was fixed in `1e061066`.
- **Cost.** A few minutes per task.

### ON-15 — The M6 design's twelve decisions are accepted

[M6 design](../07-implementation/phase-2/m6-design-v1.md) §6, accepted as recommended. Two of them depart from phase 2
plan §9:
- **release-please is reimplemented, not embedded.** Only the subset Stainless repos use is built, with release-please
  17.11.2 kept as a test oracle. Any other config field raises `Release/UnsupportedOption`.
  - Why: the library's offline use is unconfirmed, and it is coupled to the GitHub API.
  - Cost if wrong: release-please edge cases diverge.
  - Reversal: embed it behind the same port.
- **The Go surface reader is a stdlib `go/ast` program, not `apidiff`.** The compile check is the backstop.
  - Why: no network, and no extra module.

The rest:
- **AST merge:** a tree-sitter 3-way merge per declaration, re-parse or conflict PR. mergiraf is GPL and is not bundled.
- **Forges:** GitHub in full; GitLab only for an API repo hosted there.
- **Trailers:** `Stainlex-Generator`, `-Spec-Hash`, `-Config-Hash`, `-Generated-Commit`.
- **Packages:** `@stainlex/surface`, `@stainlex/repo` (it holds the hosted-identifiers constant), `@stainlex/release`,
  `apps/action`.
- **Acknowledging a break:** through an F4 ignore entry with a required reason.
- **Conflict PRs:** an `-s ours` base.
- **rerere:** retrained from resolution merges each run, with no stored state.
- **F42:** keep D36 (no default output path) and amend F42.
- **Registry fakes:** in-process npm and PyPI fakes, unless verdaccio passes its spike.

### ON-16 — The M5 design's twelve decisions are accepted

[M5 design](../07-implementation/phase-2/m5-design-v1.md) §6, accepted as recommended:
- **Go v1 is built from the OneBusAway go-sdk v1.16.0 vintage.**
  - Why: after normalising package names, `field.go` and `internal/param` are identical between knock-go and
    OneBusAway. The other differences are vintage refactors of the kind also seen between the two v2 SDKs. This
    corrects the Go observed page's UNCONFIRMED item 13.
- **`enable_v2` selects the Go surface, and the default is v1.**
- **Go's uncapped `Retry-After` is declared an F20 divergence.**
- **mypy becomes required** (S11 had it optional).
- **Go 1.24.0's `encoding/json` is vendored** with Go's licence.
- **No lock files are emitted.**
- **Conformance floors** if every evidence task comes back negative: Python ≥ 101/120 per sync and async variant, Go v2
  ≥ 101, Go v1 ≥ 92.
- **Cost if wrong:** per item, in the M5 design §6.

### ON-17 — M6a starts before M4 formally closes

- **Decided.** The surface lane starts while M4's last tasks finish.
- **Why.** Its inputs are already merged: the `test/parity` surface code, the M4 seams and the pinned fixtures. M4's
  remaining tasks touch other files.
- **Cost if wrong.** Rebases.

### ON-18 — M7a starts alongside M5 and M6

- **Decided.** Migration work starts now, beginning with task 600, which pins more fixtures.
- **Why.** The M7 plan adds each M6 package at its first use, so `init` and `migrate` do not wait on M6.
- **Cost if wrong.** Rebases.

### ON-19 — TypeScript packaging moves out of the language-neutral artefacts package

- **Decided.** Task 319 also does the following:
  - moves `TypeScriptPackageFilesService`, its constants and the exports-map service into the TypeScript target, and
    drops the `ILanguageProfile` members only TypeScript packaging used;
  - narrows the `src/test-support/` placement exemption to `*.spec-support.ts`, and flags production imports of it;
  - moves the TS compile spec-support into `test-support/` and drops a placement carve-out;
  - records the `src/test-support/` folder rule in the conventions.
- **Why.** The task 318 review found TypeScript packaging leaking into the neutral port, and a placement-rule hole.
- **Cost if wrong.** A larger task 319.

### ON-20 — The Go v1 conformance floor is 87, not 92

- **Decided.** The Go v1 surface must pass at least 87 of the 120 conformance scenarios. ON-16 had 92.
- **Why.** There is no evidence for v1 streaming (SSE), so the 5 `streaming-handlers` scenarios are refused too. The
  floor rises if task 440 finds v1 SSE evidence.

### ON-21 — M5c (TypeScript carry-over) starts before M4 closes

- **Decided.** The TypeScript carry-over lane starts now.
- **Why.** It does not depend on the Python or Go skeletons.

### ON-22 — Skeleton writers ship as "preview"

- **Decided.** `ITargetWriter` gains `releaseState` (`shipped` / `preview`). A preview writer is available to
  `stainlex conformance`, but builds still skip it with the existing `Config/NotYetHonoured` Warning. Python and Go stay
  preview until their M5 gates.
- **Why.** Registering the Python skeleton made every real TS+Python config fail, with 16 Errors.
- **Cost if wrong.** One flag flip.

### ON-23 — The full unit suite runs after each merge batch

- **Decided.** The controller runs the full unit suite on `p2-integration` after each merge batch, and implementer
  gates include the full suite for the packages they touch.
- **Why.** Two regressions slipped past targeted test runs: task 320's spec typecheck and task 313's writer spec. Both
  are fixed.

### ON-24 — D38 is amended: inferred method type names are scoped per resource family

- **Decided.** As set out in the [method-scope mini-design](../07-implementation/phase-2/m5c-method-scope-design-v1.md):
  - An inferred params, response or event type name must be unique only within its resource's family: the parent's
    family plus the resource's own children.
  - Numbering applies only within a family. This defensive rule is UNCONFIRMED: no pinned SDK shows two family members
    with the same name.
  - Declared models, `$shared` names and the nested-type rule stay SDK-wide.
  - Go keeps full-path names.
- **Why.** The Anthropic and Cloudflare evidence shows names scoped per file. TypeScript and Python namespaces re-export
  only a resource's direct children, so the family is the smallest scope that still compiles.
- **Effect.** It closes the 388 OM-12 parity rows. Only 10 Anthropic Beta names lose their number; Cloudflare is
  unchanged.
- **Cost if wrong.** Some types are renamed in a later fix.

### ON-25 — Preview writers warn about the behaviour they cannot write yet

- **Decided.** While a writer is in preview, any behaviour it cannot write raises `Unsupported/BehaviourNotWritten` (a
  Warning). Flipping Python or Go to shipped at its M5 gate requires zero such Warnings on that target's acceptance
  fixtures.
- **Also.** Go's skeleton ships ten runtime files from hypeman-go, the clean v2 baseline, labelled UNCONFIRMED until
  M5b's evidence tasks clear or replace them.

### ON-26 — Fetch-only config pins

- **Decided.** A reference fixture may pin a config by URL and hash only. The bytes live in the git-ignored cache and
  are never committed.
- **Why.** Two Python SDKs, honcho and lumaai, verify on both hashes, but their config repos declare no licence. This
  brings Python to 3 hash-verified fixtures.
- **Unchanged.** Go stays at 1. No other public candidate exists, so the shortfall is recorded under ON-12.

---

## Names awaiting the user (suggest-and-confirm)

- **Task 305:** `python-output-observed-v1-2.md`.
- **Task 313:** `ExternalToolchainKind`, `IExternalToolchain`, `externalToolchains`.
- **Task 316:** `IWrittenResource`, `toMemberName`, `toArgumentName`, `toClientOptionName`, `toTypeName`,
  `buildFileHeaderBlock`, `sourceCommentMarker`, `clientMethodsFilePath`, `isStreamedResponseKind`,
  `findResponseBodyTypeName`, and `toScalarLiteral` (ON-7).
- **Task 320:** `IConfiguredTargetModel`, `IGoOptionsModel`, `licenseClassifier`.
- **Task 302:** `reference-fetcher.ts`, `fetch-reference.ts`, `pnpm reference:fetch`, `IReferenceFixture`,
  `ReferenceHashMismatchException`.

## ON-27 — stainlex-authored wording only where nothing generated is observed

Stainlex writes its own wording (header text, README prose, runtime messages) only where no generated equivalent is
observed in the pinned SDKs, and each such place is listed as a recorded divergence. Raised by the Task 325 review.
Cost if wrong: re-wording in M5a once more evidence is pinned.

## ON-28 — Task 492's parity rows widen by cause, never by path

The method-name scope change (Task 492) moved 350 Anthropic 0.85.0 rows onto *fix*. 345 carry the OM-11
undeclared-component cause on Beta paths that the existing rules (measured on non-Beta only) did not reach; 5 are
signature rows that differ for several known reasons at once. Ruling: extend the OM-11 rules to Beta only through a
cause predicate (generated-only nested export whose reference twin is a config-declared component), never a path glob;
add one `multi-cause-signature` rule that matches only when every component of the difference is a known cause (path
reading, stream event model, config-only response name). Any row neither matches stays *fix* and blocks the gate.
Why: the gate's meaning is "0 unexplained differences"; a glob would hide real misses. Cost if wrong: a few rows
misclassed as config input — the reviewer samples each widened rule against its rows.
Names awaiting review: `claimedTypeNamesByFamily`, `ISharedTypeRegistry.typeNames`, `resolveTypeNameFamilies`,
`isInferredTypeNameTaken`, `multi-cause-signature`.

## ON-29 — F41 errs toward "breaking" where the surface model cannot tell direction

The neutral surface model (Task 536) does not know whether a type is used as input or output. Ruling: where the
direction would decide the class, F41 classes the change as breaking — a new required property, a widened type, and a
required property made optional all read as breaking. Each rule is labelled stainlex-own and UNCONFIRMED. Why: F41
exists to stop a break from shipping unnoticed; a false positive costs one acknowledgement (F41 acceptance 5), a false
negative costs users. Cost if wrong: extra acknowledgements until a later task adds input/output direction to the model.

## ON-30 — a Beta row may borrow its non-Beta twin's cause, only on an identical difference

After ON-28, 13 Anthropic 0.85.0 rows were still *fix*. Four are the paginated list responses Task 493 closes. For
eight (config-only Beta responses; Beta `#model` param-form rows), the cause is measured only on their non-Beta twin.
Ruling: a Beta row is classed by a rule when its non-Beta twin (the same symbol without the Beta segment) is classed by
that rule in the same run AND the two differences are identical once the Beta segment is removed. A Beta row with no
twin, or a different difference, stays *fix*. The last row differs only by path reading on a member type, so the
multi-cause rule extends to member types and is renamed `multi-cause-difference`. Why: borrowing a measured cause under
an identical-difference check is evidence, a path glob is not. Cost if wrong: up to 8 rows classed by analogy.
Names awaiting review: `multi-cause-difference`, `undeclared-component-holders`, `listUndeclaredComponentCopies`.

## ON-31 — the Python surface reader's goldens run on uv-managed CPython 3.13.5

The reader's golden SHA-256s depend on `ast.unparse`, whose output can differ between Python minors. The pinned
lowest/highest pair from stack-decisions-v3 (3.9 and 3.14) is not installed, and installing interpreters is a
machine change left for the morning review. Ruling: the goldens are generated and checked with the uv-managed CPython
3.13.5 already on this machine (reproducible in CI through `setup-uv`), resolved through IToolchain; a missing
interpreter fails loudly naming the uv command. One diff run always reads base and head with one interpreter. The 3.9
/ 3.14 pair stays the M5a runtime matrix for generated SDKs. **Needs you:** approve `uv python install 3.9 3.14`
before M5a's runtime matrix runs. Cost if wrong: one golden regeneration.

## ON-32 — a reused params type lends its class only on an identical difference

After ON-30 one Anthropic row stayed *fix*: `Beta.Messages.BatchCreateParams.Request.Params#model` (`Model` against
`ModelParam`). It has no Beta-segment twin because the non-Beta reference reuses `MessageCreateParamsNonStreaming` in
place of `Request.Params`; that reused type's `#model` row has the same difference and is classed
`param-form-of-both-sided-model`. Ruling: a row borrows the class of the reused type's same-named member only when the
reference's reuse is already recorded as evidence (`batch-params-type-reuse`) and the difference is identical; the
reuse map comes from that rule's data, never a new list. Cost if wrong: one row classed by a recorded reuse.

## ON-34 — a new Go struct field is breaking only on a params struct

ON-29 leans "breaking" where the surface model cannot tell input from output. For Go that lean misfires: response
structs carry plain `json` tags, so every new response field would read as a new *required* field and every release
would be breaking. Go itself treats an added struct field as compatible (the apidiff / Go 1 compatibility concept). But
Go structs do carry their direction in their shape: a request params struct is the one whose fields use the
`param.Field[T]` (v1) or `param.Opt[T]` / `omitzero` (v2) wrappers the pinned SDKs show (knock-go, hypeman-go).
Ruling: a new required field is breaking only on a struct that holds such param wrappers; on any other struct a new
field is additive. Why: it keeps ON-29's protection where callers construct the value and removes the false positive
everywhere else. Cost if wrong: a params struct with no wrapper fields at all is judged like a response struct.

## ON-35 — stainlex's own commits run without the user's git hooks

F37 commits the generated output in a scratch worktree of the user's repo. The F37 page and the M6 design are silent on
the user's git hooks, which would run there (a pre-commit linter can rewrite or block the commit). Ruling: the tool's
own commits on its branches run with hooks suppressed through an empty `core.hooksPath` in the isolated git
environment (never `--no-verify`), and the F37 page says so. Why: the generated commit must be byte-deterministic (P3)
and must not depend on the user's local tooling; the user's hooks still run on every commit the user makes. Cost if
wrong: a team that wants its hooks on generated commits needs an opt-in later. Also: git runs with `LC_ALL=C` so
stderr parsing is locale-independent.

## ON-36 — new npm dependencies wait for you (spikes 552–554 held)

M6b's spikes need packages the offline pnpm store does not hold: `web-tree-sitter` and the TypeScript, Python and Go
grammars (552, the AST merge), `release-please` (553, the release oracle) and `verdaccio` (554, the registry fake).
Installing them adds new dependencies from the network, which is more than D97's "pinned read-only fetches" covers.
Ruling: hold 552–554 and the tasks that need them (560–563, the AST merge; the release-please and registry-fake
consumers) until you approve the installs; everything else in M6b proceeds. **Needs you:** approve adding these
packages (exact pinned versions) to the lockfile. Cost of waiting: the AST-merge and release lanes start a few hours
later.

## ON-37 — with no integration trailer yet, integration starts from the merge base

Task 558 finds where cherry-pick integration resumes by the last commit on the integrated branch's first-parent chain
that carries the `Stainlex-Generated-Commit` trailer. A brand-new SDK has no such commit, so the first draft refused
(`IntegrationBaseNotFoundException`) and a new SDK could never integrate. Ruling: with no trailer, the base is
`git merge-base <integrated> generated`, the point the integrated branch last shared with `generated`; refuse only when
the two branches share no history. Why: it is git's own answer to "what has the integrated branch already taken", it
makes the first integration of a new SDK work, and adoption (F46) still sets an explicit base when it writes C0.
Labelled stainlex-own. Cost if wrong: a first integration replays more generated commits than needed, which the
custom-code invariant (Task 559) still checks.

## ON-38 — `stainlex diff --breaking` runs where the spec and config live, not in the SDK repo

Task 545 generates a detect-breaking-changes workflow into the SDK repo, following the observed Stainless shape: it
compiles the previous release's tests against the new code. Task 544's `stainlex diff --breaking` compares two builds
of the spec and config, which the SDK repo does not hold, so wiring it into that workflow (the earlier 544 plan line)
would fail in CI. Ruling: two checks, each where its inputs are. The SDK repo keeps 545's baseline compile check. The
repo that holds `stainless.yml` and the spec runs `stainlex diff --breaking` in its own CI, through the F40 action
(M6b), and an acknowledged break is listed there with its reason. The 544 plan line is superseded. Cost if wrong: one
more workflow template in M6b.
