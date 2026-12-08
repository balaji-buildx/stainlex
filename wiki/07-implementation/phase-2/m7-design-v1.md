---
title: M7 design (v1) — migration, parity proof and close
version: 1
status: accepted 2026-11-10 by the controller on the user's overnight delegation (ON-13); pending the user's review
milestone: M7
---

# M7 design

This page sets out what milestone M7 of **stainlex** must deliver. Stainlex is the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. M7 is the last milestone of phase 2
([phase 2 plan](../phase-2-plan-v1.md) §6). It has two parts:
- **M7a** builds [F9 `stainlex init`](../../02-spec/f09-config-bootstrap.md) and
  [F46 Stainless migration](../../02-spec/f46-stainless-migration.md), then runs the parity proof on the pinned
  adoption fixtures;
- **M7b** closes phase 2.

The user delegated approval of this design to the controller overnight
([overnight decisions](../../06-decisions/overnight-decisions-2026-11-10.md)). That is why §6 gives a recommendation
and a cost-if-wrong for every open choice. The task table and the fixture matrix are in the
[M7 design appendix](m7-design-appendix-v1.md).

**What M7 consumes.** M7 builds on M5 (the Python and Go writers) and M6 (surface, F37–F41). Neither design exists
yet, so each interface is named "from M6, to be confirmed against the M6 design" (task 602):
- `ISurfaceReader` with the surface diff and classifier (`packages/surface`), and `ICompileCheck` (`tsc`, pyright,
  `go vet` plus `go test -run '^$'`);
- `IGitHost` (local git with `core.autocrlf=false`, GitHub REST, GitLab template), `IMergeChain` (F37: cherry-pick,
  AST merge, conflict PR), `IReleaseState` (F38: release-please manifest and config) and `IRegistryPublisher` (F39, as architecture v2 names it; the F40 workflow writer is whatever M6 names);
- the local fakes: a scripted GitHub API, local npm and PyPI registries, a file `GOPROXY`, and the workflow harness.

Today these exist only as `test/parity/surface-*.ts`, `compile-runner.ts`, `wire-runner.ts` and `recording-proxy.ts`.

---

## 1. Decisions already taken

- **D13:** LLM help exists only through the off-by-default `IAssistProvider`; M7 adds no adapter. **D15:** parity is
  judged on the public surface, and phase 2 measures conflict PRs against file structure.
- **D24, confirmed in M4:** `config_hash` is the MD5 of the raw config bytes and `openapi_spec_hash` the MD5 of the
  source spec, verified on isaacus, kernel/hypeman and knock ([reference SDKs](../../03-stainless-reference/reference-sdks-v1.md)
  §3). That narrows [repo adoption](../../04-migration/repo-adoption.md) §3's UNCONFIRMED for the hash-present case.
  Hypeman's `openapi_spec_url` SHA-256 is still unexplained.
- **D86:** Anthropic 0.85.0 against a derived config is not a migration; F21 acceptance 4 needs `adopt`.
- **D97:** pinned read-only fetches. **D101:** one design, one proof, one sign-off. **D103:** item 1, the fixtures,
  with **no wire parity claim** for the date-paired OneBusAway; item 2 and ON-1, provenance; item 6, a CI run costs
  about $1.50 or less.
- **Standing limits:** no push, PR, merge or paid CI run without the user's say-so; no `git stash`, no
  `--no-verify`; never invent a Stainless behaviour.

---

## 2. Goals and non-goals

**Goals.**
1. `stainlex init`: a deterministic config guess that meets F9 acceptance 1–4.
2. `stainlex migrate`, including `--check-export` and `--write`: a report and F46 acceptance 1.
3. `stainlex adopt <repo>`: the repo-adoption algorithm, the nine `Adoption/*` codes, and F46 acceptance 2, 4 and 5.
4. The parity proof per fixture and per language. It meets F46 acceptance 3, success metric M4 and M5, and F21
   acceptance 4 and F22 and F23 acceptance 3.
5. Success criterion 7 against local fakes. Then the phase 2 close.

**Non-goals.** LLM-drafted configs (D13); real pushes, PRs or publishes (only fakes); targets beyond TS, Python
and Go; docs-site and MCP hosting moves (F45, F31; listed in the handover, not performed).

**A correction to plan §8.** F22 acceptance 4 (Rye or uv) and F23 acceptance 4 (`go vet`) are M5 gates; "acceptance
3 and 4" is exact only for F21, whose acceptance 3 was met in M3. M7 closes F21 acceptance 4 and F22 and F23
acceptance 3, all of them output parity. M7b re-checks the rest at the phase gate.

---

## 3. Workstreams

### 3.1 W1 — F9 `stainlex init` (tasks 604–610)

**Input and output.** The raw spec, read through F1, with no transforms (there is no config yet). The output is the
config, the workspace file and a diagnostic pass. The heuristics live in one constants file as data tables, applied
by one service.

**Determinism (P3).** Operations are sorted by path (code-point order), then by method (`get`, `put`, `post`,
`delete`, `options`, `head`, `patch`, `trace`); schemas by component name. No map order, clock, locale or
environment variable reaches the output. One YAML emitter with fixed options: 2-space indent, LF, no folding.

**Rules.** F9's rules, made exact. Where F9 is silent, the rule is marked as stainlex's own choice.

| Area | Rule |
|---|---|
| Resources | Strip the longest literal path prefix that every operation shares (`/v1`, `/api`), *(stainlex choice)*. Group by the first non-parameter segment, snake_cased. Further literal segments become `subresources`. An operation left with no literal segment falls back to its first tag. With no tag either, it becomes a top-level method *(stainlex choice)* |
| Methods | A path ending in a parameter is an *item*, otherwise a *collection*. Then F9's table: `get` collection → `list`, `get` item → `retrieve`, `post` collection → `create`, `put`/`patch` item → `update`, `delete` → `delete`. Anything else uses the snake_cased `operationId`. With no `operationId`, it is `<method>_<last literal segment>` *(stainlex choice)* |
| Collisions | Two operations with one name in a resource both fall back to their `operationId`. Any duplicates left get `_2`, `_3` in sorted order. Each one raises `Name/Collision` (§6, decision 5) |
| Models | The `$ref` item schema returned by `retrieve`, else by `create`, becomes `<resource>.models.<component snake_case>`. Any component referenced from three or more distinct JSON-pointer locations is also declared. A component used by two or more resources goes to `$shared`. Inline schemas get no model; `Model/Recommended` reports them |
| Pagination | Only `list` methods. A response shape is matched against `offset`, `cursor`, `cursor_id`, `cursor_url` and `page_number` by the field- and parameter-name table in the constants file. That table is stainlex's own, because Stainless published no matcher. `fake_page` is never proposed, since its behaviour is UNCONFIRMED (F13). There is one named scheme per distinct shape, with its purposes filled. A shape that matches nothing gets no scheme, and the diagnostic pass reports it as `Method/PaginatedWithoutMatchingScheme` |
| Auth | Each `securitySchemes` entry becomes a client option with `auth.security_scheme`. Basic gets the `username`/`password` roles. OAuth2 client credentials gets `client_id`/`client_secret`. `read_env` is `<ORG>_<NAME>` |
| `<ORG>` | `--org`, else the whole `info.title` in upper snake case, alphanumerics only (`Swagger Petstore` → `SWAGGER_PETSTORE`) *(stainlex choice; §6, decision 10)* |
| Environments | One entry per `servers[]` URL, named from its `description` (snake_cased), else `environment_<n>`. The first server is the default |
| Editions | The newest top-level edition, and the newest edition of each enabled target, from the edition registry |

- **Comments and pass.** Every guessed block carries `# init: <rule id>`; `init` then runs the full diagnostic pass.
- **Never overwrite.** Where a config exists, `init` writes `stainlex.init.yml` beside it, prints a diff and exits 0.
  Where that file exists too, it refuses with exit 2. The workspace file goes through `WorkspaceFileWriterService`.
- **Assist.** `IAssistProvider` gets the finished guess and may only add name-suggestion comments, never change a
  value, so P3 holds with assist on. With no provider, the default, nothing is called. A test proves a fake provider
  changes no non-comment byte.

### 3.2 W2 — `stainlex migrate` (tasks 611–616)

**Discovery.** The rules in [compatibility mode](../../04-migration/compatibility-mode.md) §1. Today's
`WorkspaceDiscoveryService` has three steps (`ConfigDiscoveryStep`: `--config`, the workspace's `stainless_config`,
the current-directory fallback), and `workspaceFileNames` already lists the three workspace file names. Task 611
closes the gaps against rules 1–5: the order `stainlex.yml`, `stainless.yml`, exactly one `*.stainless.yml`; the spec
order `openapi.yml`, `openapi.json`; `Migration/AmbiguousConfigFile` (Fatal) on two candidates; and the workspace
`project` recorded. The report names the rule that matched.

**Classification.** Every config key and `x-stainless-*` extension gets one status (*honoured*, *honoured (local)*,
*renamed*, *unsupported*, *undocumented*, *not yet honoured*) and its owning feature, from the existing
`KeyOwnershipRegistryService`, the honoured-keys constant, `UnhonouredKeyReportService` and F8's catalogue. No new
table. Effective editions come from `EditionService` (missing means oldest, no cascade).

**Report.** Markdown, or JSON with `--format json`, in compatibility mode §6's six sections, ordered by severity,
file, line and code. Non-zero exit on any unsuppressed Error or Fatal. `--out <dir>` writes both files.
**`--write`** applies only compatibility mode's two opt-in rewrites (the `$schema` comment, `targets.node` →
`targets.typescript`) as `ConfigFixPatchService` patches. Nothing else is ever written.

**`--check-export [--repo <path>]…`.** It checks the [overview](../../04-migration/overview.md) export list. Items
X1, X2, X6, X7 and X12 are checked mechanically and raise `Migration/ExportIncomplete` (proposed, §3.6) as an
Error when missing. X3 and X5 raise it as a Warning, because their export form is UNCONFIRMED. X4 and X8–X11 are
listed as manual and never claimed. The table is in the [appendix](m7-design-appendix-v1.md) §B.

**F46 acceptance 1.** Run over all 17 configs in `test/fixtures/config/real/`. Each report lists every key with a
status and owner, and every config whose keys are all documented builds with zero Errors.

*Correction 2026-11-13 (task 616): the count is not 17. `test/fixtures/config/real/` held 19 configs before task 600 and holds 21 now; [`index.json`](../../../test/fixtures/config/real/index.json) lists them and is the count's source.*

### 3.3 W3 — `stainlex adopt <repo>` (tasks 617–628)

**Where it works (§6, decision 2).** `adopt` clones `<repo>` into `.stainlex/adopt/<repo-name>/` and does every git
operation there. The user's clone is never changed. Only `--push` writes to a remote, through `IGitHost`.

**Step 0 — detect the layout.** Read the signals in repo adoption §1, and pick a variant: plain, hashes present,
partly migrated, never linked, or **stlc** (one-line `.stats.yml`, `custom-code/<lang>/` snapshots; reference SDKs
§3). Refuse with `Adoption/NotStainlessLayout` or `Adoption/ForeignGenerator` (Fatal). The stlc snapshot's meaning is
UNCONFIRMED, so it only cross-checks C0, as a report line. Detail: [appendix](m7-design-appendix-v1.md) §C.

**Step 1 — preconditions.** Each one is checked.
1. **Stainless is frozen.**
   - `--frozen-at <ISO time>` is required. Any `stainless-app[bot]` commit on any branch after that time raises
     `Adoption/StainlessBotActive` (Error).
   - Whether the App still has write access cannot be read with a user token, because GitHub's installation
     endpoint needs the App's own credentials. That check is printed as a manual runbook step (runbook step 13).
2. **Every generated commit is integrated.** Otherwise `git cherry` raises `Adoption/GeneratedNotIntegrated` (Fatal).
3. **The inputs are pinned:** the ladder below.
4. **The tree is clean,** and the integrated tip contains the mirror's tip (`git merge-base --is-ancestor`).
   Otherwise adopt refuses with exit 2 and names the branch.

**Step 2 — pin S and C (the input pinning ladder).** The rungs are tried in this order. The first decisive rung wins,
and every rung tried is reported.

| Rung | Evidence | Outcome |
|---|---|---|
| 1 | `--spec` and `--config` given from the export (X2, X5) | Candidates. Rungs 2 and 3 still check them |
| 2 | G0's `.stats.yml` has `config_hash`/`openapi_spec_hash` | Raw-byte MD5 of each candidate. A match **pins**. A mismatch raises `Adoption/InputHashMismatch` (Error). The `openapi_spec_url` SHA-256 against the transformed spec is reported for information only, because it fails for hypeman |
| 3 | `configured_endpoints`, always | Must equal stainlex's count for (S, C). Otherwise `Adoption/InputHashMismatch` |
| 4 | stlc, no hashes: `--config-repo <path>` | The candidate is the last config-repo commit at or before G0's committer time that changes the workspace's `stainless_config` or `openapi_spec`. Exactly one such commit is allowed between the generated commit before G0 and G0 itself; otherwise the result is `Adoption/InputsUnpinned`. Rung 3 must pass. The result is **date-paired**: `Adoption/InputsUnpinned` (Error) stays raised until it is suppressed with a `reason` (repo adoption §3, P6) |
| 5 | Exported transformed spec (X3), where present | stainlex's transformed S must equal it semantically. Otherwise `Adoption/InputHashMismatch` |

With no candidate at all, adopt raises `Adoption/InputsUnpinned`. So does a hash-less repo where only rung 1 and rung 3 pass (explicit flags, no config repo): repo adoption §3 requires a reasoned suppression whenever the endpoint count is the only evidence. The ladder is pure: the same repo and flags give the
same rung trace.

**Step 3 — regenerate, then step 4 — classify the drift D = diff(G0, T1).**
- **Regenerate.** `stainlex build` at S and C writes T1 in the scratch clone. The manifest version is written into the
  release-managed paths (repo adoption §4).
- **Classify, in this order:**
  1. **Public surface.** Read with `ISurfaceReader` (M6) on G0 and T1, never from path patterns. Any breaking or
     additive item raises `Adoption/PublicSurfaceDrift` (Error), naming the item and the key that produced it.
  2. **Scaffolding.** Workflows, `scripts/`, `.stats.yml` and the mock-server wiring, by path. They are accepted and
     listed for review.
  3. **Cosmetic.** A hunk that is identical once both sides go through the pinned formatter and comments are
     removed. Accepted.
  4. **Internal.** Everything else. Accepted only if parity checks 1–3 pass on G0 against T1. A wire difference is
     public, even with no surface item.
- **When in doubt, a hunk is public** ([output parity](../../04-migration/output-parity.md) §6).

**Step 5 — commit G1 and integrate.**
- G1 is one commit on `generated`, a child of G0, with tree T1. It is authored by the identity given in
  `--bot-identity`.
- Its message is `chore(internal): adopt stainlex generator`, with a body giving the stainlex version, the rung trace
  and the drift summary.
- D reaches `next` through `IMergeChain` (M6). A conflict opens **one** adoption conflict PR. The result is N1.

**Step 6 — verify, and roll back.** Both checks must hold. A failure raises `Adoption/CustomCodeChanged` (Fatal).
- `diff(N0, N1)` equals D, apart from hunks resolved in the adoption conflict PR.
- The interdiff of C0 = diff(G0, N0) and C1 = diff(G1, N1) is empty, with release-managed paths excluded and hunk
  offsets normalised.

**Rollback.** Before `--push`, delete the scratch clone. After it, a revert commit restores G0's tree on `generated`
(a fast-forward), and the PR to `next` is closed or reverted. Never a force-push; release state is untouched,
because both commits are `chore`. Detail: appendix §C.

**Step 7 — release state.**
- `IReleaseState` (M6) reads the manifest and `release-please-config.json` verbatim. A field F38 does not implement
  raises F38's own code, to be confirmed with M6.
- An open release PR older than 60 days raises `Adoption/StaleReleasePr` (Warning). The open-PR table in repo
  adoption §5 applies as written.

**Step 8 — workflows (F46 acceptance 5).**
- **Generated workflows** change only through G1. They are stainlex output, so they hold no hosted name.
- **Workflows that are custom code** (outside the generated tree) cannot be rewritten without breaking the
  invariant. Any hosted identifier in them raises `Adoption/HostedReferenceInCustomCode` (Error, new). The fix is a
  customer commit before adoption.
- **The check.** `node tools/check-no-hosted-stainless.mjs --sdk-output --root <N1>/.github` finds nothing. Scoping it
  to `.github` keeps `CHANGELOG.md` history out.
- **Detection.** The hosted names are read from the one allowed `hosted-stainless-identifiers.constant.ts`
  (§6, decision 6).

**Step 9 — `--push`.** G1 goes to `generated` as a fast-forward (a PR would make it a merge commit and break "child
of G0"). N1 goes to `stainlex/adopt`, with a PR into the integrated branch, as F46 requires. Refused while an
unsuppressed Error remains. Without `--push`, the Markdown and JSON report and the scratch clone are the output.

**Tests** run on scripted local repos with the Stainless shape: F46 acceptance 2, 4 and 5, each of the nine codes
once, a scripted `.castiron.stats.yml` refusal, and every rollback path (appendix §C, §D).

### 3.4 W4 — the parity proof (tasks 629–643)

**The checks** ([output parity](../../04-migration/output-parity.md)):
1. **Check 1:** compile the baseline's old tests (`ICompileCheck`, M6), then run them on the mock.
2. **Check 2:** the classified surface diff (`ISurfaceReader`).
3. **Check 3:** wire recordings. `wire-runner.ts` and `recording-proxy.ts` are TS-only today. Task 630 generalises them
   so a baseline's Python and Go tests run twice through the proxy. Normalisation is exactly output parity §5.

**The baselines.** R0 is the release tag at the pin. G0 is used where a public `generated` branch exists.

**The fixture tiers.** The full matrix is in the [appendix](m7-design-appendix-v1.md) §A.

| Tier | Meaning | Fixtures (today) | Checks | Counts toward "≥3 per language" |
|---|---|---|---|---|
| A | Spec **and** config hash-verified | isaacus-python, hypeman-go | 1, 2, 3; adopt; M5 | Yes |
| B | Spec hash-verified, config derived by stainlex | anthropic TS 0.85.0, Python v0.90.0, Go v1.31.0 | 1, 2, 3 run; no adopt (D86). Checks 2 and 3 are measurements, not zero-failure claims (M3 found 1706 classed TS differences) | Toward success metric M4 only, and only if **check 1** passes (the success metric's own definition); labelled "derived config". Never toward F46 acceptance 3 |
| C | Date-paired (UNCONFIRMED) | OneBusAway Python v1.31.0, Go v1.16.0 | 1, 2; adopt with a reasoned `InputsUnpinned`; M5. **No check 3** (D103 item 1) | No |
| D | Config verified, spec UNCONFIRMED | knock-go | None. Surface reference only (F23 acceptance 2, M5b) | No |

**The shortfall.** Today's *eligible* counts (none has passed yet) are **TS 1, Python 2, Go 2**: below three in every language, so decision 1 currently means stop and ask in all three until task 600 lands. Task 600
pins more under D97 with the same hash rules: the TS SDKs of the verified configs (isaacus, kernel/hypeman, knock),
the lightspark grid JS SDK, and the unexplored real configs (lightswitch, three Hexlet, inbound, tambo). All are
UNCONFIRMED until hashed. If any language is still below three, M7 **stops and asks** (plan §10). It never redefines
the bar (§6, decision 1).

**Pairing probe (tier C).** Before any verdict, the endpoint count and the resource and method set of stainlex's
`api.md` must equal R0's. A failure demotes the fixture before any check runs, so selection never depends on the
outcome. Demotions are listed.

**Failures.** Each failing item raises `Parity/PublicSurfaceChanged`; a missing baseline `Parity/BaselineMissing`.
Fixes follow output parity §7 in order: a stainlex bug; a config fix (tier B only, since a real config is never
edited); a shim through config; a shim through custom code; never a forced major. Tasks 636–639 are fix rounds.

**The 1021 config-input rows** ([M3 parity report](../phase-1/m3-parity-report-v1.md)).
- No real Anthropic config is public, so those rows **cannot be closed on Anthropic**. Their owner, "the real
  Stainless config (phase 2, `stainlex adopt`)", is re-owned to "closed: no real config exists; measured instead on
  the real-config fixtures".
- The M3 classifier rules read TypeScript surfaces, so task 640 needs a **TS tier A pin from task 600**. With none, the rows stay open and M7 stops and asks.
- Task 640 runs the same rule set from `surface-classification.ts` (`api-md-name-without-component`,
  `undeclared-component-*`, `auth-headers` and the others) over the new TS tier A pins, with
  their real config.
- **Pass:** each config-input rule matches 0 rows there. A rule still matching becomes a *fix* row.
- The Anthropic Python and Go runs on the derived config are recorded as measurements. Their config-input rows are
  counted, not claimed as 0.

**M5: custom code survives.** Run on every adoption fixture: tier A, tier C and any new pin.
- **The run:** adopt, then 10 regenerations, with 0 custom lines lost.
- **Where the regenerations come from:**
  - **hypeman-go:** the real successive `kernel/hypeman` revisions after `ebac6953`. R1 read 28 of them. They are
    pinned in task 600.
  - **The others:** a fixed, committed list of 10 spec patches, each one marked *synthetic*: add an endpoint, add an
    optional parameter, add a model field, change a description, add an enum member, and so on.
- **Where the custom code comes from:** a fixture's real C0 where it is non-empty (hypeman's `lib/`). Where C0 is
  empty, a committed overlay: one `lib/` file, one generated-line edit and one README edit. It is labelled
  *synthetic*.
- **Where the branches come from:** where `generated` or `next` is not public, the layout is *constructed* (§6,
  decision 3) and labelled.

**Release continuation (F46 acceptance 4, F38 acceptance 3).** On every adopted fixture, the next release PR
continues from the manifest version.

**D15 measurement (task 643).** Across adoption and the 10 regenerations, M7 counts conflicted files per class
(README sections, `lib/` or `src/lib`, `examples/`, scripts, the rest). It is observational (§6, decision 8). The
table goes into parity report v2 with a note to F34 and F37; the parity bar does not change.

### 3.5 W5 — publishing handover and success criterion 7 (tasks 644–645)

**The handover.**
- The adoption report's "hosted services" section lists H1–H12
  ([publishing handover](../../04-migration/publishing-handover.md) §1). Each is marked *done by adopt* (workflows,
  H12 detection), *verified* (H5: the trusted-publisher workflow file names are unchanged) or *manual* (H1 App, H8
  docs, H9 MCP, H10 Studio, H11 key deletion).
- Publish workflow names are read from the repo, never assumed. Their names outside npm and PyPI are UNCONFIRMED.

**Success criterion 7, against the fakes.** On one adopted fixture per registry: a spec change, the stainlex action
in build mode, `generated` then `next`, the release PR and its merge, then the generated publish workflows run by M6's
harness against the local npm registry, local PyPI index and file `GOPROXY`. Each fake must show the new version,
using only the fixture's own workflows and secrets. Nothing real is published.

### 3.6 New diagnostics (F4 first, task 601)

F4's stainlex-only table already holds the nine `Adoption/*` codes, both `Parity/*` codes and the four `Migration/*`
codes, and the diagnostics constant mirrors them. M7 reuses `Name/Collision`,
`Method/PaginatedWithoutMatchingScheme`, `Model/Recommended`, `Config/NotYetHonoured`, `Config/UndocumentedKey` and
`Migration/AmbiguousConfigFile`.

F4 and the code catalogue are cross-checked (`diagnostic-catalogue.constant.spec.ts`). So the new codes below are
**proposed**. Task 601 adds them to F4's table and to the constant before any code uses them.

| Proposed code | Severity | Raised when |
|---|---|---|
| Migration/ExportIncomplete | Error; Warning for X3 and X5 | `migrate --check-export` finds an export item missing (§3.2) |
| Adoption/HostedReferenceInCustomCode | Error | A file outside the generated tree names a hosted Stainless identifier, which adoption may not rewrite (§3.3, step 8) |

The step that raises each of the nine `Adoption/*` codes is in the [appendix](m7-design-appendix-v1.md) §D.

---

## 4. Acceptance — the M7 gate

| Criterion | Proven by |
|---|---|
| F9 acceptance 1: Petstore builds with zero Errors and twice gives byte-identical files | `test/fixtures/openapi/petstore-swagger2/openapi3.yaml`, and the Swagger 2 file through `OAS/Swagger2Upgraded`. Task 610 |
| F9 acceptance 2: `accounts` list, retrieve, create and model; acceptance 3: the `cursor` scheme; acceptance 4: no overwrite | Inline specs, task 610 |
| F46 acceptance 1 | All 17 real configs (task 616). *Corrected 2026-11-13: 19 before task 600, 21 now; the count is the length of `test/fixtures/config/real/index.json`.* |
| F46 acceptance 2: the custom-code interdiff | Scripted repos (task 628), plus every adoption fixture (task 641) |
| F46 acceptance 3: zero public-API test failures | Checks 1–3 on every tier A fixture and every new tier A pin (tasks 633–635). Tier B is measured, not claimed |
| F46 acceptance 4: the release continues from the manifest | Tasks 628 and 642 |
| F46 acceptance 5: no hosted reference in workflows | Step 8 scan (tasks 625 and 628) |
| F21 acceptance 4; F22 and F23 acceptance 3 (output parity against the last Stainless build of a migrated SDK) | One **adopted** tier A fixture per language passing checks 1–3. TS depends on task 600 |
| Success metric M4 | ≥3 qualifying fixtures per language with check 1 at 0 failures (tier A also checks 2 and 3), or stop and ask (§6, decision 1) |
| Success metric M5 | 10 regenerations, 0 lines lost, every conflict a PR (task 641) |
| Success criterion 7, against the fakes | Task 644 |
| repo-adoption §8 | "Foreign generator refused" and "next release not a major" pass on scripted repos. The "Lithic baseline" bullet is re-owned (§5) |

**The M7b close.**
- The phase gate passes: `check-phase-gate`, every phase 2 F-page status, and pending work.
- `pnpm check` is green on Windows, and `pnpm check:matrix` records the runtime matrices: Node 20 and 22, Deno,
  Bun; Python lowest and highest × Pydantic v1 and v2; Go declared and latest × the v1 and v2 surfaces.
- **One** manual ubuntu CI run with the TS, Python and Go jobs is green.
- Two-OS byte identity holds for all three targets: the Windows local hashes against the ubuntu CI artefact, through
  `tools/compare-determinism.mjs`. It covers the fixture set and the F9 output.
- The parity report v2 is written, then the names page, the proof and the sign-off D-number.
- **The paid CI run needs the user's say-so** (the standing limit). Delegated design approval does not cover it.
  M7b's CI and two-OS items therefore close as "ready, awaiting say-so" until the user runs or approves it.

---

## 5. Re-owned (with a reason)

Five items, with reasons, in the [appendix](m7-design-appendix-v1.md) §E: repo-adoption §8's "Lithic baseline"
(spec unrecoverable; replaced by the tier A pair), the M3 1021 config-input rows (no real Anthropic config), the stlc
snapshot meaning, the `openapi_spec_url` SHA-256 rule, and checking the App's write access from a user token.

---

## 6. Decisions for the controller

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| 1 | What counts as "≥3 per language" while pairings are UNCONFIRMED | (a) hash-verified spec and config only: Python 1, Go 1, TS 0, so the gate fails now; (b) tiers A and B count, labelled, tier B on check 1 only; tier C never counts (D103 item 1); (c) also count a tier C fixture that passes the pre-registered probe | **(b) plus task 600's new pins. If any language is still under three, stop and ask** (plan §10). Offer (c) to the user as the fallback, never take it silently | Under (b), a tier B pass rests on a stainlex-authored config. It proves the generator can reproduce the surface, not that a customer config migrates. That gap is covered by requiring one adopted tier A fixture per language for F21, F22 and F23 |
| 2 | Does `adopt` mutate the real clone or a scratch copy? | (a) the user's clone, adding branches only; (b) a scratch clone under `.stainlex/adopt/`, with `--push` to publish; (c) report-only, with no commits | **(b)**. Rollback before a push is deleting a directory, and the user's clone can never be half-adopted | Low: disk use, and a later `--in-place` flag. **A deviation to accept:** `--push` writes G1 to `generated` directly (a fast-forward, as the bot did), not as a PR, because a PR merge would break "G1 is a child of G0"; only N1 is proposed as a PR. If F46's "proposed as a pull request" must cover `generated` too, G1 goes up as a PR merged by fast-forward from the command line, at the cost of a manual step |
| 3 | An adoption fixture with no public `generated`/`next` branches | (a) use only repos with public branches, possibly none; (b) a *constructed* layout: `generated` = the banner-carrying files plus the identical fixed runtime (the provenance rule), `next` = the full pinned tree; (c) drop M5 for that fixture | **(b), labelled.** The real-history checks (`git cherry`, the freeze, force-push) are proven on scripted repos | A constructed `generated` may misplace a bannerless generated file into custom code. That shows up as non-empty C0 noise and never as a pass |
| 4 | Where the 10 regenerations come from | Real revisions only; synthetic only; real where pinned, else synthetic | **Real where pinned (hypeman), synthetic elsewhere, each labelled** | Synthetic patches may miss real conflict shapes. hypeman's real revisions cover one language |
| 5 | F9 says a collision is a Note; F4 lists `Name/Collision` as a Warning | (a) a new stainlex Note code; (b) reuse `Name/Collision` at Stainless's Warning and amend F9 | **(b)**. A Stainless code keeps its Stainless severity | Trivial: one line in F9 |
| 6 | Where `hosted-stainless-identifiers.constant.ts` lives | `packages/migrate`, or whichever package M6 creates first. ON-3's glob covers `packages/*` only | **One file, in whichever package creates it first. Apps import it.** If M6's action needs it from `apps/action`, it imports the package; the guard is not widened | Low. A file move plus one import line |
| 7 | CI run budget for M7 | (a) one combined run at the M7b close; (b) one per M7a and M7b; (c) none, local only, so the gate fails | **(a)**, about $1.50 at most (D103 item 6), plus one retry if the failure is infrastructure. **Needs the user's say-so** | One more run is about $1–1.50 |
| 8 | The form of the D15 measurement | Observational counts per file class; an A/B run with a structure-varied writer | **Observational** | A/B would need a second writer mode written only to be measured. The observational table may be inconclusive, which is then recorded as such |
| 9 | Names (suggest and confirm) | — | `packages/bootstrap` (F9) and `packages/migrate` (F46, including adopt and the parity runner); `Migration/ExportIncomplete`, `Adoption/HostedReferenceInCustomCode`; the flags `--frozen-at`, `--config-repo`, `--bot-identity`, `--push`, `--out`; the comment `# init: <rule id>`; `parity-report-v2.md` | Renames before release are cheap |
| 10 | The `<ORG>` prefix for `read_env` in `init` | `--org` required; derived from `info.title`; a fixed `API` | **Derived from `info.title`, with `--org` overriding.** Petstore then gives `SWAGGER_PETSTORE_…`-style names without flags | A user renames one prefix. `init` is a draft, not a migration |

---

## 7. Plan shape and estimate

Tasks 600–660, with sizes and dependencies, are in the [appendix](m7-design-appendix-v1.md) §F. Five lanes:
**L0** enabling (600–603; task 600, the pins, starts at once); **L1** F9 (604–610) and **L2** migrate (611–616), both
free of M6 interfaces so they can start before M6 closes; **L3** adopt (617–628, needs `IGitHost`, `IMergeChain`,
`IReleaseState`); **L4** parity (629–646, needs `ISurfaceReader`, `ICompileCheck` and the M5 writers); **M7b**
(650–660).

**Critical path:** task 600, then M5 and M6 delivery, then 619–623, 633–635, the fix rounds 636–639 and 641, then M7b.

**Estimate:** 57 tasks (15 S, 28 M, 14 L, of which four are fix rounds with two expected), about **45–60
agent-hours** at S ≈ 0.3 h, M ≈ 0.75 h and L ≈ 2 h, calibrated on M4. The fix rounds are the main uncertainty.

---

## Related

- [M7 design notes v1](m7-design-notes-v1.md): dated results, including the runtime matrix (task 651), two-OS determinism (task 653) and the proof (task 657, 2026-12-08)
- [Phase 2 plan v1](../phase-2-plan-v1.md), [M4 design](m4-design-v1.md),
  [phase 2 decision log](../../06-decisions/decision-log-phase-2.md)
- [Repo adoption](../../04-migration/repo-adoption.md), [output parity](../../04-migration/output-parity.md),
  [compatibility mode](../../04-migration/compatibility-mode.md), [runbook](../../04-migration/runbook.md),
  [publishing handover](../../04-migration/publishing-handover.md)
- [Success metric](../../00-orientation/success-metric.md), [success criteria](../../05-roadmap/success-criteria.md)
