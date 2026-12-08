---
title: M7 migration plan (v1) — tasks 600–660, enabling work and `stainlex init`
version: 1
status: accepted with the design 2026-11-10 (ON-12, ON-13; approval delegated to the controller overnight)
milestone: M7
---

# M7 migration plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below or on
> the continuation pages. Read the [M7 design](m7-design-v1.md) and its [appendix](m7-design-appendix-v1.md) once for
> context, then the [M6 design](m6-design-v1.md) §3.2 for the interfaces M7 consumes. The pages are:
> - this page: the constraints, the review focus, the consumed interfaces, the task index, and tasks 600–610;
> - [tasks 2](m7-migration-plan-tasks-2-v1.md): `migrate` and `adopt`, tasks 611–628;
> - [close plan](m7-close-plan-v1.md): the parity proof and the handover (629–646), the M7b close (650–660), and the
>   self-review.

**Goal.** Give **stainlex** its migration path and close phase 2: `stainlex init` (F9), `stainlex migrate` and
`stainlex adopt` (F46), the parity proof per fixture and per language, success criterion 7 against local fakes, and
the phase 2 close. Stainlex is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration.

**Spec.** [M7 design](m7-design-v1.md) and [appendix](m7-design-appendix-v1.md), accepted overnight as ON-13 with
ON-12 ([overnight decisions](../../06-decisions/overnight-decisions-2026-11-10.md)). The branch is `p2-integration`.
**ON-12 replaces every "stop and ask" on fixture counts in the design:** a shortfall after task 600 is recorded, the
build goes on, and the proof (task 657) reports it.

## Global constraints

- **Code limits.** Production files ≤ 300 counted lines (artefacts ≤ 350), functions ≤ 60 lines, complexity ≤ 8.
  Test `describe` blocks ≤ 400 lines, test files ≤ 800.
- **Code style.** No `eslint-disable`, no `any`, no inline object types. `I`-prefixed interfaces in `interfaces/`.
  Typed exceptions. Detailed JSDoc on new methods. A new diagnostic code goes into F4's table
  (`packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts`, with the generated catalogue) before any
  code uses it.
- **Never invent a Stainless key, default, diagnostic or output shape.**
  - Cite `wiki/03-stainless-reference/` or the M7 design, and label the rest UNCONFIRMED.
  - A file counts as Stainless evidence only under the provenance rule (D103 item 2, ON-1).
  - Paraphrase sources and never copy them. Short identifiers are fine.
- **Network (D97).**
  - Network reads happen only in pinned, read-only fetches: task 600 and `pnpm reference:fetch`, pinned by SHA or hash.
  - Builds and tests read no network. A test that needs a remote uses a bare local repo or M6's scripted API.
  - Downloaded files are untrusted: they go in their own directory and are never executed.
- **No real publish, PR or push in any test.** Forge calls go to M6's scripted GitHub API, registry calls to M6's
  in-process npm and PyPI fakes or the file `GOPROXY`, and every remote is a bare local repo with
  `receive.denyNonFastForwards`. A test that reaches a real host fails.
- **Wiki edits.** Spec pages get dated appends. Never hand-edit `wiki/_exports/` or `wiki/99-method/raw/`. After a wiki
  change, run `python tools/verify-wiki.py` and `python tools/generate-exports.py`.
- **Test runs.** Every vitest run uses `--maxWorkers=2`. Implementers run the affected specs, eslint on changed files,
  and the repo-wide **`pnpm typecheck`** (specs included; ON-14) in every code task's gate. The controller runs the
  full gates.
- **Commits.** Local commits per task, with no trailers. Never `--no-verify`, never `git stash`. Only the controller
  pushes, and only on the user's say-so; no paid CI run without it (task 654). New names beyond ON-13 item 9 are
  proposed in the task report for the user to confirm.

## Review focus

1. **`init` is byte-deterministic.** No map order, clock, locale or environment variable reaches the output; two runs
   give identical bytes, and the fake `IAssistProvider` changes no non-comment byte (tasks 609, 610).
2. **`adopt` never touches the user's clone and never force-pushes.** Every git write happens in
   `.stainlex/adopt/<repo-name>/`; `--push` goes through `IGitHost` as a fast-forward (tasks 620, 623, 626).
3. **Selection never depends on the outcome.** The fixture matrix and the tier C pairing probe are committed before any
   parity verdict (task 632), and a demotion is listed, never dropped.
4. **Tier B is measured, never claimed.** A derived-config fixture counts toward success metric M4 on check 1 only, is
   labelled "derived config", and never counts toward F46 acceptance 3 (tasks 633–635, 655).
5. **One hosted-identifiers file.** `adopt` imports M6's constant from `@stainlex/repo`; a second copy fails the
   guard (tasks 618, 625).

## Consumed interfaces (from M6, exact names)

The M7 design named its inputs before the M6 design existed. [M6 design](m6-design-v1.md) §6 decision 5 fixed the
names, and this plan uses only M6's. The design's `IMergeChain`, `IReleaseState` and `ICompileCheck` are **not** M6
ports: M7 consumes the M6 services below by package. Task 602 records each exported class name and file once M6 code
exists.

| M7 design said | M6 provides (use exactly) | M6 task |
|---|---|---|
| `ISurfaceReader`, diff, classifier | `@stainlex/surface`: `IPublicSurface`, `ISurfaceSymbol`, `ISurfaceReader`, the generic diff, the breaking classifier | 532–540 |
| `ICompileCheck` | The baseline compile check (the generalised `compile-runner.ts`, per-language layouts and failure parsers) | 541 |
| `IGitHost` | `IGitHost` = `IReviewRequestHost` + `IReleaseHost`; `LocalGitHost`; the GitHub REST adapter; `GitRepositoryService` in `@stainlex/repo` | 533, 555, 566, 568 |
| `IMergeChain` | The merge chain in `@stainlex/repo`: cherry-pick with rerere, AST merge, conflict PR, queue | 558, 560–564 |
| (invariant) | The invariant service in `@stainlex/repo`, "shared with M7's adopt" | 559 |
| `IReleaseState` | The release engine in `@stainlex/release`: config and manifest reader, `Release/UnsupportedOption` | 571–577 |
| `IRegistryPublisher` | `IRegistryPublisher` with the npm and PyPI adapters; Go is tag-only | 579–581 |
| F40 workflow writer | `apps/action` (modes `build`, `preview`, `merge`, `sync`, `release`) | 585–592 |
| Hosted-identifiers constant | `packages/repo/src/constants/hosted-stainless-identifiers.constant.ts` (ON-3's one file); M6 names no creating task, so task 602 records which | — |
| Local fakes | The scripted GitHub API, the npm and PyPI fakes and the `GOPROXY` helper, bare remotes | 567, 583 |
| Generated-commit marking | Trailers `Stainlex-Generator`, `Stainlex-Spec-Hash`, `Stainlex-Config-Hash`, `Stainlex-Generated-Commit` | 556, 558 |

**Three resolutions this plan applies:**
- **G1 is a generated commit, so it carries M6's trailers:** `Stainlex-Generator: <version>`,
  `Stainlex-Spec-Hash: <md5 of S>`, `Stainlex-Config-Hash: <md5 of C>`. N1 carries `Stainlex-Generated-Commit:
  <G1 sha>`. M6's queue and idempotent no-op then work on the first build after adoption (tasks 622, 641).
- **`Adoption/CustomCodeChanged` reuses M6's invariant service** for the interdiff and adds only the second condition,
  diff(N0, N1) = D (task 623). Adopt never raises `Repo/CustomCodeChanged`.
- **Design step 7's "F38's own code" is `Release/UnsupportedOption`** (Error, M6 task 572).

---

## Task index

| Task | Lane | Size | What |
|---|---|---|---|
| 600 | L0 | L | Fixture expansion and pins (pinned network) |
| 601 | L0 | S | F4 first: the two codes; F9 collision severity; the Lithic re-own note |
| 602 | L0 | S | The consumed interfaces confirmed against M5 and M6 |
| 603 | L0 | S | Scaffold `packages/bootstrap` and `packages/migrate` (no M6 dependency) |
| 604 | L1 | M | `init`: spec walk, prefix strip, resources, ordering |
| 605 | L1 | M | `init`: method names, `Name/Collision` |
| 606 | L1 | M | `init`: models |
| 607 | L1 | M | `init`: pagination matchers |
| 608 | L1 | M | `init`: auth, `<ORG>`, environments, editions |
| 609 | L1 | M | `init`: emitter, write path, assist seam, command |
| 610 | L1 | S | F9 acceptance 1–4 |
| 611 | L2 | M | `migrate`: discovery rules 1–5 |
| 612 | L2 | M | `migrate`: key and extension classification |
| 613 | L2 | M | `migrate`: report writers and command |
| 614 | L2 | S | `migrate --write` |
| 615 | L2 | M | `migrate --check-export`; the scripted-repo builder |
| 616 | L2 | M | F46 acceptance 1 |
| 617 | L3 | M | `adopt`: layout and refusals |
| 618 | L3 | M | `adopt`: preconditions 1–4 |
| 619 | L3 | L | `adopt`: input pinning ladder |
| 620 | L3 | M | `adopt`: scratch clone and T1 |
| 621 | L3 | L | `adopt`: drift classification |
| 622 | L3 | M | `adopt`: G1 and integration |
| 623 | L3 | M | `adopt`: invariant and rollback |
| 624 | L3 | M | `adopt`: release state |
| 625 | L3 | M | `adopt`: workflows, hosted references |
| 626 | L3 | M | `adopt --push` |
| 627 | L3 | S | `adopt` reports |
| 628 | L3 | L | `adopt` acceptance on scripted repos |
| 629 | L4 | M | Python and Go sections of the Anthropic derived config |
| 630 | L4 | L | Wire recording for Python and Go |
| 631 | L4 | M | The parity runner |
| 632 | L4 | S | The fixture matrix and the tier C probe |
| 633 | L4 | L | TS parity proof |
| 634 | L4 | L | Python parity proof |
| 635 | L4 | L | Go parity proof |
| 636–639 | L4 | L each | Fix rounds 1–4 (two expected) |
| 640 | L4 | M | The config-input rules re-measured |
| 641 | L4 | L | Adopt plus 10 regenerations |
| 642 | L4 | M | Release continuation |
| 643 | L4 | S | D15 measurement |
| 644 | L4 | L | Success criterion 7 against the fakes |
| 645 | L4 | S | Publishing-handover verification |
| 646 | L4 | M | Wiki updates |
| 650 | M7b | M | Phase gate (`--closing 2`, phase 3 entries) |
| 651 | M7b | M | Runtime matrices |
| 652 | M7b | S | CI preparation and the three-target manifest |
| 653 | M7b | S | Two-OS byte identity |
| 654 | M7b | S | The one CI run (awaits say-so) |
| 655 | M7b | M | Parity report v2 |
| 656 | M7b | S | Phase 2 names page |
| 657 | M7b | M | Proof section |
| 658 | M7b | S | Sign-off draft |
| 660 | M7b | S | Close |

**57 tasks:** 15 S, 28 M, 14 L (fix rounds counted as four), as the appendix §F totals.

**Order.**
- **L0:** task 600 starts at once (it needs M4 task 303's `reference.json` set); 601 then 603; 602 when M6 code lands.
- **L1** (604–610) and **L2** (611–616) need no M6 interface except `GitRepositoryService` in 615 (M6 task 533, which
  has no dependency), so they run in parallel worktrees after 603.
- **L3** (617–628) adds each M6 package in the first task that uses it: `@stainlex/repo` in 618, `@stainlex/surface`
  in 621, `@stainlex/release` in 624. 628 also needs 631.
- **L4** (629–646) needs M6's readers and compile check and M5's Python and Go writers.
- **M7b** (650–660) waits for everything. Task 654 waits for the user's say-so.

---

## L0 — enabling

### Task 600: fixture expansion and pins (L)
**Precondition.** M4 task 303's `test/reference/<fixture>/reference.json` set is on the branch (none exists on
`p2-integration` today). This task follows its layout and the hash rules of
[reference SDKs](../../03-stainless-reference/reference-sdks-v1.md) §3.

**Consumes:** `test/reference/reference-fetcher.ts`, `IReferenceFixture`. **Produces:** new `reference.json` files,
config fixtures, `test/reference/hypeman-go/regenerations.json`, `reference-sdks-v2.md`.

Pinned read-only network (D97), in order:
1. **TS:** the TS SDKs paired with the isaacus, kernel/hypeman and knock configs, and the lightspark grid JS SDK. Find
   a commit whose `.stats.yml` carries `config_hash` and `openapi_spec_hash`, and compare them with the MD5s of the
   pinned config and the paired spec.
2. **Python and Go:** the SDK repos of the lightswitch, three Hexlet, inbound and tambo configs.
3. **Branches public:** for every adoption fixture, whether a `generated`/`next` pair is public at the pin.
4. **hypeman revisions:** the successive `kernel/hypeman` revisions after `ebac6953` (R1 read 28), each with its MD5s,
   oldest first.
5. **One stlc snapshot** (OneBusAway/sdk-config `custom-code/<lang>/`): record what it holds. If it does not settle the
   meaning, the owner stays "phase 3, re-check on new evidence".

**Output.** A `reference.json` per new pin; a config directory with `source.json` (url, commit, licence, date) per new
config revision; `wiki/03-stainless-reference/reference-sdks-v2.md` (v1 rows plus the new rows with tier, branch
column, regenerations, the snapshot finding, rejections), with v1 marked superseded in the folder index and its text
unedited; and the qualifying count per language. Below three: record the shortfall. **Do not stop (ON-12).**

**Tests.** `pnpm reference:fetch` verifies every hash. `real-config.acceptance.spec.ts` still passes on the enlarged
corpus. Commit: `test(reference): pin the M7 fixtures and the hypeman regenerations`. **Depends on:** M4 task 303.

### Task 601: F4 first (S)
**Produces:** two rows in `stainlex-diagnostics.constant.ts`, following the `Adoption/*` family's owner:
`{ code: 'Migration/ExportIncomplete', allowedSeverities: [error, warning], owner: 'F4' }` and
`{ code: 'Adoption/HostedReferenceInCustomCode', allowedSeverities: [error], owner: 'F4' }`; the regenerated catalogue
(`node tools/generate-diagnostic-catalogue.mjs`).
- `wiki/02-spec/f04-diagnostics.md`: the two rows in the stainlex-only table (dated append).
- `wiki/02-spec/f09-config-bootstrap.md`: a dated note that a collision raises `Name/Collision` at Stainless's
  Warning (ON-13 item 5). Acceptance text unchanged.
- `wiki/04-migration/repo-adoption.md` §8: a dated note re-owning "Lithic baseline" (appendix §E).

**Tests** (`diagnostic-catalogue.constant.spec.ts`): `it('Migration/ExportIncomplete is an error or a warning owned by
F4')`, `it('Adoption/HostedReferenceInCustomCode is an error owned by F4')`; `pnpm harness` passes. Commit:
`feat(diagnostics): Migration/ExportIncomplete and Adoption/HostedReferenceInCustomCode`. **Depends on:** —.

### Task 602: confirm the consumed interfaces (S)
**Consumes:** the M5 and M6 code as landed. **Produces:** a dated "Interface delta" section on the
[M7 design](m7-design-v1.md): each row of the table above with its exported symbol, package and file; the four trailer
names as written; which M6 task created the hosted constant; the M5 writer registrations for `targets.python` and
`targets.go`. A delta that changes a brief is copied into that task as a dated note. No code. Commit:
`docs(wiki): the M7 interface delta against M5 and M6`. **Depends on:** M6 code (533–568).

### Task 603: scaffold the two packages (S)
**Produces:** `packages/bootstrap` (`@stainlex/bootstrap`, F9) and `packages/migrate` (`@stainlex/migrate`, F46), each
mirroring `packages/config`: `package.json`, the two tsconfigs, `src/index.ts`, `src/bootstrap.module.ts` /
`src/migrate.module.ts` with `createBootstrapModule` / `createMigrateModule` (names proposed), and `constants/`,
`enums/`, `exceptions/`, `interfaces/`, `services/`. Both registered in `packages/core/src/core.module.ts`. **No M6
package dependency yet**: each is added by the first task that uses it (618, 621, 624). `tools/check-file-placement.mjs`
admits both.

**Tests** (`core.module.spec.ts`): `it('resolves the bootstrap and migrate modules')`. Commit: `feat: scaffold
@stainlex/bootstrap and @stainlex/migrate`. **Depends on:** 601.

---

## L1 — F9 `stainlex init`

The rules are data tables in `packages/bootstrap/src/constants/init-rules.constant.ts`, each row with a rule id
(`init.resource.prefix-strip`, …). `ConfigGuessService` applies them; where the 300-line cap forces it, one
collaborator per area (`ResourceGuessService`, `ModelGuessService`, `PaginationGuessService`, `AuthGuessService`; names
proposed). Input is the raw spec through F1, with no transforms. **Consumes** throughout: `@stainlex/openapi`'s parsed
document, `EditionService`, `WorkspaceFileWriterService`. **Produces:** `IConfigGuess` (`interfaces/i-config-guess.ts`).

### Task 604: spec walk, resources and ordering (M)
Sort operations by path (code-point order), then method (`get`, `put`, `post`, `delete`, `options`, `head`, `patch`,
`trace`); schemas by component name. Strip the longest shared literal prefix; group by the first non-parameter segment,
snake_cased; further literal segments become `subresources`; no literal segment → first tag; no tag → top-level.
**Produces:** `ResourceGuessService`, `IGuessedResource`.

**Tests** (`resource-guess.service.spec.ts`): `it('strips the shared /v1 prefix')`; `it('nests /accounts/{id}/cards as
accounts.subresources.cards')`; `it('falls back to the first tag')`; `it('makes an untagged parameter-only path a
top-level method')`; `it('gives the same order for shuffled input')`. Commit: `feat(bootstrap): the init spec walk and
resource grouping`. **Depends on:** 603.

### Task 605: method naming and collisions (M)
Item vs collection by the last segment; F9's table (`list`, `retrieve`, `create`, `update`, `delete`); else
snake_cased `operationId`; else `<method>_<last literal segment>`. Duplicates fall back to `operationId`, then `_2`,
`_3` in sorted order, each raising `Name/Collision` (Warning). **Produces:** `MethodGuessService`.

**Tests** (`method-guess.service.spec.ts`): `it('names GET, GET item and POST list, retrieve and create')`;
`it('falls back to operationId on a collision before numbering')`; `it('raises one Name/Collision warning per renamed
method')`. Commit: `feat(bootstrap): init method naming and Name/Collision`. **Depends on:** 604.

### Task 606: models (M)
The `$ref` item schema of `retrieve`, else `create` → `<resource>.models.<component snake_case>`; a component at three
or more distinct JSON-pointer locations is declared; one used by two or more resources goes to `$shared`; inline
schemas get none (`Model/Recommended` via the pass). **Produces:** `ModelGuessService`.

**Tests** (`model-guess.service.spec.ts`): `it('declares accounts.models.account from the retrieve response')`;
`it('declares a component referenced at exactly 3 pointers and not at 2')`; `it('moves a two-resource component to
$shared')`. Commit: `feat(bootstrap): init model selection`. **Depends on:** 604.

### Task 607: the pagination matcher table (M)
**Produces:** `init-pagination-matchers.constant.ts` (one row per `offset`, `cursor`, `cursor_id`, `cursor_url`,
`page_number`: request parameter and response field names; stainlex's own, said in its JSDoc) and
`PaginationGuessService`. `fake_page` is never proposed. One scheme per distinct shape, purposes filled; an unmatched
list → no scheme, and the pass raises `Method/PaginatedWithoutMatchingScheme`.

**Tests** (`pagination-guess.service.spec.ts`): `it('matches data and next_cursor to a cursor scheme with items and
next_cursor_field')`; `it('shares one scheme between two lists of one shape')`; `it('never proposes fake_page for any
fixture spec')`. Commit: `feat(bootstrap): the init pagination matchers`. **Depends on:** 606.

### Task 608: auth, `<ORG>`, environments, editions (M)
Each `securitySchemes` entry → a client option with `auth.security_scheme`; Basic → `username`/`password`; OAuth2
client credentials → `client_id`/`client_secret`; `read_env` = `<ORG>_<NAME>`, `<ORG>` from `--org` or `info.title`
(upper snake case, alphanumerics). One environment per `servers[]` (from `description`, else `environment_<n>`), the
first the default. Editions: the newest top-level and per-target edition from `EditionService`. **Produces:**
`AuthGuessService`.

**Tests** (`auth-guess.service.spec.ts`): `it('derives SWAGGER_PETSTORE_API_KEY from the title')`; `it('lets --org acme
give ACME_API_KEY')`; `it('names undescribed servers environment_1 and environment_2, the first the default')`.
Commit: `feat(bootstrap): init auth, environments and editions`. **Depends on:** 604.

### Task 609: emitter, write path and command (M)
One YAML emitter (2-space indent, LF, no folding), every guessed block carrying `# init: <rule id>`. Where a config
exists, write `stainlex.init.yml`, print a diff, exit `ExitCode.success`; where that exists too, exit
`ExitCode.usage` (2). The workspace file goes through `WorkspaceFileWriterService`; then the full diagnostic pass.
`IAssistProvider` may add comment lines only; with none registered nothing is called. `apps/cli` registers `init` and
removes it from `apps/cli/src/constants/later-phase-commands.constant.ts`; the existing `stainlex workspace init` is
unchanged. **Produces:** `InitYamlEmitterService`, `InitCommandService` (names proposed).

**Tests:** `cli-program.service.spec.ts` `it('no longer lists init as a later-phase command')`;
`init-command.service.spec.ts` `it('keeps every non-comment byte with a fake assist provider')`, `it('refuses with
exit 2 when stainlex.init.yml exists')`. Commit: `feat(bootstrap): stainlex init`. **Depends on:** 605–608.

**2026-11-11 (task 607 review).** The emitter writes `paginated: true` on the method entry of every list in `PaginationGuess.unmatchedMethodPaths` (a top-level method is just `list`, under the client's methods), so F13's pass raises `Method/PaginatedWithoutMatchingScheme` and no unmatched list is dropped silently. `init-command.service.spec.ts` or the emitter spec carries a test for it.

### Task 610: F9 acceptance and byte identity (S)
`packages/bootstrap/src/services/init.acceptance.spec.ts`:
- `it('f09-acceptance-1')`: `test/fixtures/openapi/petstore-swagger2/openapi3.yaml` builds with 0 Errors; two runs give
  identical SHA-256s for every file; `swagger.json` through `OAS/Swagger2Upgraded` gives the same config;
- `it('f09-acceptance-2')`, `it('f09-acceptance-3')`, `it('f09-acceptance-4')` on inline specs; acceptance 4 leaves
  `stainless.yml`'s SHA-256 unchanged.

Commit: `test(bootstrap): F9 acceptance 1-4`. **Depends on:** 609.
