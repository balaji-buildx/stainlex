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
> - [tasks 3](m7-migration-plan-tasks-3-v1.md): the parity proof and the handover, tasks 629–646;
> - [close plan](m7-close-plan-v1.md): the M7b close, tasks 650–660, and the self-review.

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
  - Network reads happen only in pinned, read-only fetches: task 600 and `pnpm reference:fetch`, pinned by SHA or
    hash.
  - Builds and tests read no network. A test that needs a remote uses a bare local repo or M6's scripted API.
  - Downloaded files are untrusted: they go in their own directory and are never executed.
- **No real publish, PR or push in any test.** Every forge call goes to M6's scripted GitHub API (task 567), every
  registry call to M6's in-process npm and PyPI fakes or the file `GOPROXY` (task 583), every remote is a bare local
  repo with `receive.denyNonFastForwards`. A test that reaches a real host fails.
- **Wiki edits.**
  - Spec pages get dated appends.
  - Never hand-edit `wiki/_exports/` or `wiki/99-method/raw/`.
  - After a wiki change, run `python tools/verify-wiki.py` and `python tools/generate-exports.py`.
- **Test runs.** Every vitest run uses `--maxWorkers=2`. Implementers run the affected specs, eslint on changed files,
  and the repo-wide **`pnpm typecheck`** (specs included; ON-14) in every code task's gate. The controller runs the
  full gates.
- **Commits.**
  - Local commits per task, with no trailers.
  - Never `--no-verify`, never `git stash`.
  - Only the controller pushes, and only on the user's say-so. No paid CI run without it (task 654).
  - New names beyond ON-13 item 9 are proposed in the task report for the user to confirm.

## Review focus

1. **`init` is byte-deterministic.** No map order, clock, locale or environment variable reaches the output; two runs
   give identical bytes, and the fake `IAssistProvider` changes no non-comment byte (tasks 609, 610).
2. **`adopt` never touches the user's clone and never force-pushes.** Every git write happens in
   `.stainlex/adopt/<repo-name>/`; `--push` goes through `IGitHost` as a fast-forward (tasks 620, 626).
3. **Selection never depends on the outcome.** The fixture matrix and the tier C pairing probe are committed before any
   parity verdict (task 632), and a demotion is listed, never dropped.
4. **Tier B is measured, never claimed.** A derived-config fixture counts toward success metric M4 on check 1 only, is
   labelled "derived config", and never counts toward F46 acceptance 3 (tasks 633–635, 655).
5. **One hosted-identifiers file.** `adopt` imports M6's constant from `@stainlex/repo`; a second copy fails the
   guard (tasks 603, 625).

## Consumed interfaces (from M6, exact names)

The M7 design named its inputs before the M6 design existed. The [M6 design](m6-design-v1.md) §6 decision 5 fixed the
names. This plan uses M6's names only. Task 602 records each exported class name, once M6 code exists, as a dated note
on the M7 design.

| M7 design said | M6 provides (use exactly) | M6 task |
|---|---|---|
| `ISurfaceReader`, surface diff and classifier | `@stainlex/surface`: `IPublicSurface`, `ISurfaceSymbol`, `ISurfaceReader`, the generic diff and the breaking classifier | 532–540 |
| `ICompileCheck` | The baseline compile check (the generalised `compile-runner.ts`, per-language test layouts and failure parsers) | 541 |
| `IGitHost` | `IGitHost` = `IReviewRequestHost` + `IReleaseHost`, with `LocalGitHost` and the GitHub REST adapter; `GitRepositoryService` in `@stainlex/repo` | 533, 555, 566, 568 |
| `IMergeChain` | The merge chain in `@stainlex/repo`: cherry-pick with rerere, AST merge, conflict PR, queue | 558, 560–564 |
| (invariant) | The invariant service in `@stainlex/repo`, "shared with M7's adopt" | 559 |
| `IReleaseState` | The release engine in `@stainlex/release`: config and manifest reader, `Release/UnsupportedOption` | 571–577 |
| `IRegistryPublisher` | `IRegistryPublisher`, with the npm and PyPI adapters; Go is tag-only | 579–581 |
| F40 workflow writer | `apps/action` (modes `build`, `preview`, `merge`, `sync`, `release`) | 585–592 |
| Hosted-identifiers constant | `packages/repo/src/constants/hosted-stainless-identifiers.constant.ts` (ON-3's one file) | 585 |
| Local fakes | Scripted GitHub API (567), npm and PyPI fakes and the `GOPROXY` helper (583), bare remotes | 567, 583 |
| Generated-commit marking | Trailers `Stainlex-Generator`, `Stainlex-Spec-Hash`, `Stainlex-Config-Hash`, `Stainlex-Generated-Commit` | 556, 558 |

**Three resolutions this plan applies:**
- **G1 is a generated commit, so it carries M6's trailers.** `Stainlex-Generator: <version>`,
  `Stainlex-Spec-Hash: <md5 of S>` and `Stainlex-Config-Hash: <md5 of C>`; N1 carries `Stainlex-Generated-Commit:
  <G1 sha>`. M6's queue and idempotent no-op then work on the first build after adoption (tasks 622, 641).
- **`Adoption/CustomCodeChanged` reuses M6's invariant service** for the interdiff condition and adds only the
  second condition, diff(N0, N1) = D (task 623). `Repo/CustomCodeChanged` is not raised by adopt.
- **Design step 7's "F38's own code" is `Release/UnsupportedOption`** (Error, M6 task 572).

---

## Task index

| Task | Lane | Size | What | Page |
|---|---|---|---|---|
| 600 | L0 | L | Fixture expansion and pins (pinned network) | this |
| 601 | L0 | S | F4 first: two new codes; F9 collision severity; the Lithic re-own note | this |
| 602 | L0 | S | Confirm the consumed interfaces against M5 and M6; dated delta note | this |
| 603 | L0 | S | Scaffold `packages/bootstrap` and `packages/migrate`; import the hosted constant | this |
| 604–610 | L1 | 6 M, 1 S | `init`: spec walk, names, models, pagination, auth, emitter, acceptance | this |
| 611–616 | L2 | 5 M, 1 S | `migrate`: discovery, classification, report, `--write`, `--check-export`, acceptance 1 | tasks 2 |
| 617–628 | L3 | 2 L, 8 M, 2 S | `adopt`: layout to acceptance | tasks 2 |
| 629–635 | L4 | 4 L, 2 M, 1 S | Parity: target sections, wire, runner, matrix, three proofs | tasks 3 |
| 636–639 | L4 | L each | Fix rounds (two expected) | tasks 3 |
| 640–646 | L4 | 2 L, 3 M, 2 S | 1021 rows, M5 regenerations, release, D15, criterion 7, handover, wiki | tasks 3 |
| 650–660 | M7b | 3 M, 7 S | Phase gate, matrices, CI, two-OS, parity report v2, names, proof, sign-off, close | close |

**Order.**
- **L0** first: task 600 starts at once (it needs M4 task 303's `reference.json` set); 601 and 603 in sequence; 602
  when the M6 code lands.
- **L1** (604–610) and **L2** (611–616) need no M6 interface, so they run in parallel worktrees after 603.
- **L3** (617–628) needs M6's `IGitHost`, merge chain, invariant service and release engine.
- **L4** (629–646) needs M6's surface readers and compile check and M5's Python and Go writers.
- **M7b** (650–660) waits for everything. Task 654 waits for the user's say-so.

---

## L0 — enabling

### Task 600: fixture expansion and pins (L)
**Precondition.** M4 task 303's `test/reference/<fixture>/reference.json` set is on the branch (none exists on
`p2-integration` today). This task follows its layout and the hash rules of
[reference SDKs](../../03-stainless-reference/reference-sdks-v1.md) §3: `config_hash` is the raw-config MD5,
`openapi_spec_hash` the source-spec MD5.

Pinned, read-only network is allowed (D97). Work, in order:
1. **TS candidates** (appendix §A): the TS SDKs paired with the isaacus, kernel/hypeman and knock configs; the
   lightspark grid JS SDK. For each, find a commit whose `.stats.yml` carries `config_hash` and `openapi_spec_hash`,
   and compare them with the MD5 of the pinned config in `test/fixtures/config/real/` and of the spec at the paired
   revision.
2. **Python and Go candidates:** the SDK repos of the lightswitch, three Hexlet, inbound and tambo configs.
3. **Branches public:** for every adoption fixture (isaacus-python, OneBusAway python and go, hypeman-go, each new
   pin), record whether a `generated`/`next` pair is public at the pin.
4. **The hypeman revisions:** pin the successive `kernel/hypeman` config and spec revisions after `ebac6953` (R1 read
   28), each with its MD5s, as `test/reference/hypeman-go/regenerations.json` (ordered, oldest first).
5. **One stlc snapshot:** read one pinned `custom-code/<lang>/` snapshot (OneBusAway/sdk-config) and record what it
   holds. If it does not settle the meaning, the owner stays "phase 3, re-check on new evidence".

**Output.**
- A `reference.json` per new pin; a config fixture directory with `source.json` (url, commit, licence, date) per new
  config revision.
- `wiki/03-stainless-reference/reference-sdks-v2.md`: the v1 table plus the new rows with tier (A–D), the branch
  column, the regeneration list, the snapshot finding, and the rejections with reasons. v1 is marked superseded in the
  folder index; its text is not edited.
- **The counts.** A table of qualifying fixtures per language (tiers A and B, B on check 1 only). Where a language is
  below three, write the shortfall into the page and the task report. **Do not stop (ON-12).**

**Tests.** `pnpm reference:fetch` verifies every hash. `real-config.acceptance.spec.ts` (F2 acceptance 1) still passes
on the enlarged corpus. Commit: `test(reference): pin the M7 fixtures and the hypeman regenerations`.
**Depends on:** M4 task 303.

### Task 601: F4 first (S)
- `packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts`:
  - `{ code: 'Migration/ExportIncomplete', allowedSeverities: [error, warning], owner: 'F46' }`;
  - `{ code: 'Adoption/HostedReferenceInCustomCode', allowedSeverities: [error], owner: 'F46' }`.
  Regenerate with `node tools/generate-diagnostic-catalogue.mjs`.
- `wiki/02-spec/f04-diagnostics.md`: the two rows in the stainlex-only table, as a dated append.
- `wiki/02-spec/f09-config-bootstrap.md`: a dated note that a collision raises `Name/Collision` at Stainless's
  Warning, amending "reported as a Note" (ON-13 item 5). Acceptance text is unchanged.
- `wiki/04-migration/repo-adoption.md` §8: a dated note re-owning the "Lithic baseline" bullet (appendix §E).

**Tests.** `diagnostic-catalogue.constant.spec.ts` gains: `Migration/ExportIncomplete` allows exactly Error and
Warning; `Adoption/HostedReferenceInCustomCode` allows exactly Error. `pnpm harness` passes. Commit:
`feat(diagnostics): Migration/ExportIncomplete and Adoption/HostedReferenceInCustomCode`. **Depends on:** —.

### Task 602: confirm the consumed interfaces (S)
Read the M5 and M6 code as landed. For each row of "Consumed interfaces" above, record the exported symbol, its
package and its file. Append a dated "Interface delta" section to the [M7 design](m7-design-v1.md) listing:
- every name that differs from this plan's table;
- the four trailer names as M6 wrote them;
- the M5 writer registration names for `targets.python` and `targets.go`.

No code change. A delta that changes a task's brief is copied into that task's section as a dated note. Commit:
`docs(wiki): the M7 interface delta against M5 and M6`. **Depends on:** the M6 code (tasks 533–568).

### Task 603: scaffold the two packages (S)
- `packages/bootstrap` (`@stainlex/bootstrap`, F9) and `packages/migrate` (`@stainlex/migrate`, F46), each mirroring
  `packages/config`: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `src/index.ts`, `src/<name>.module.ts`
  with a `createBootstrapModule` / `createMigrateModule` factory (names proposed), and `constants/`, `enums/`,
  `exceptions/`, `interfaces/`, `services/`.
- Register both in `packages/core/src/core.module.ts`.
- `@stainlex/migrate` depends on `@stainlex/repo`, `@stainlex/release` and `@stainlex/surface`, and re-exports
  nothing from them. It **imports** `packages/repo/src/constants/hosted-stainless-identifiers.constant.ts` through
  `@stainlex/repo`; it creates no copy.
- `tools/check-file-placement.mjs` admits the two packages.

**Tests.** `core.module.spec.ts`: both modules resolve. `tools/harness.spec.ts` case "exactly one hosted-identifiers
file": the glob `packages/*/src/constants/hosted-stainless-identifiers.constant.ts` matches exactly 1 path, under
`packages/repo`. Commit: `feat: scaffold @stainlex/bootstrap and @stainlex/migrate`. **Depends on:** 601, M6 task 585.

---

## L1 — F9 `stainlex init`

All rules are data tables in `packages/bootstrap/src/constants/init-rules.constant.ts`, each row with a rule id
(`init.resource.prefix-strip`, …). `ConfigGuessService` applies them. Where the 300-line cap forces it, one
collaborator per area (`ResourceGuessService`, `ModelGuessService`, `PaginationGuessService`, `AuthGuessService`;
names proposed). Input is the raw spec through F1, with no transforms.

### Task 604: spec walk, resources and ordering (M)
- Operations sorted by path (code-point order), then method in the order `get`, `put`, `post`, `delete`, `options`,
  `head`, `patch`, `trace`; schemas by component name.
- Strip the longest literal path prefix all operations share (`/v1`, `/api`). Group by the first non-parameter segment,
  snake_cased; further literal segments become `subresources`. No literal segment: first tag. No tag: a top-level
  method.

**Tests** (`resource-guess.service.spec.ts`): prefix `/v1` stripped from `/v1/accounts` and `/v1/accounts/{id}`;
`/v1/accounts/{id}/cards` gives `accounts.subresources.cards`; `/{id}` with tag `Misc` groups under `misc`; with no
tag it is top-level; shuffled input gives the same order. Commit: `feat(bootstrap): the init spec walk and resource
grouping`. **Depends on:** 603.

### Task 605: method naming and collisions (M)
- Item when the path ends in a parameter, else collection. `get` collection → `list`, `get` item → `retrieve`, `post`
  collection → `create`, `put`/`patch` item → `update`, `delete` → `delete`. Otherwise snake_cased `operationId`; with
  none, `<method>_<last literal segment>`.
- Two operations with one name both fall back to `operationId`; left duplicates get `_2`, `_3` in sorted order. Each
  raises `Name/Collision` (Warning).

**Tests:** F9 acceptance 2's names; `PUT` and `PATCH` on one item give `update` and `update_2`… only after the
`operationId` fallback fails; exactly one `Name/Collision` per renamed method, severity Warning. Commit:
`feat(bootstrap): init method naming and Name/Collision`. **Depends on:** 604.

### Task 606: models (M)
- The `$ref` item schema returned by `retrieve`, else `create`, becomes `<resource>.models.<component snake_case>`.
- A component referenced from three or more distinct JSON-pointer locations is also declared; one used by two or more
  resources goes to `$shared`. Inline schemas get no model and raise `Model/Recommended` through the pass.

**Tests:** `accounts.models.account` from `GET /accounts/{id}` → `#/components/schemas/Account`; a component referenced
at exactly 3 pointers is declared, at 2 is not; a two-resource component lands in `$shared`. Commit:
`feat(bootstrap): init model selection`. **Depends on:** 604.

### Task 607: the pagination matcher table (M)
`init-pagination-matchers.constant.ts`: one row per type (`offset`, `cursor`, `cursor_id`, `cursor_url`,
`page_number`) with the request parameter names and response field names it matches. The table is stainlex's own and
says so in its JSDoc. `fake_page` is never proposed (F13 UNCONFIRMED). One named scheme per distinct shape, with its
purposes filled. An unmatched `list` shape gets no scheme; the pass raises `Method/PaginatedWithoutMatchingScheme`.

**Tests:** F9 acceptance 3 (`data` + `next_cursor` → `cursor` with `items` and `next_cursor_field`); two lists with one
shape share one scheme; no output ever contains `fake_page`, asserted over every fixture spec. Commit:
`feat(bootstrap): the init pagination matchers`. **Depends on:** 606.

### Task 608: auth, `<ORG>`, environments, editions (M)
- Each `securitySchemes` entry → a client option with `auth.security_scheme`; Basic → `username`/`password` roles;
  OAuth2 client credentials → `client_id`/`client_secret`; `read_env` is `<ORG>_<NAME>`.
- `<ORG>`: `--org`, else `info.title` upper snake case, alphanumerics only.
- One environment per `servers[]` URL, named from `description` (snake_cased) or `environment_<n>`; the first is the
  default.
- Editions: the newest top-level edition and the newest of each enabled target, from `EditionService`.

**Tests:** `Swagger Petstore` → `SWAGGER_PETSTORE_API_KEY`; `--org acme` → `ACME_API_KEY`; two servers without
descriptions → `environment_1` (default), `environment_2`. Commit: `feat(bootstrap): init auth, environments and
editions`. **Depends on:** 604.

### Task 609: the emitter, the write path and the command (M)
- One YAML emitter: 2-space indent, LF, no folding; every guessed block carries `# init: <rule id>`.
- Never overwrite: where a config exists, write `stainlex.init.yml` beside it, print a diff, exit `ExitCode.success`;
  where that exists too, refuse with `ExitCode.usage` (2). The workspace file goes through
  `WorkspaceFileWriterService`. Then the full diagnostic pass runs on the written config.
- `IAssistProvider` receives the finished guess and may add comment lines only; with none registered nothing is called.
- `apps/cli`: register `init`; remove `{ name: 'init', … }` from
  `apps/cli/src/constants/later-phase-commands.constant.ts`. `stainlex workspace init` is a different, existing
  command and is unchanged.

**Tests:** `cli-program.service.spec.ts` asserts the later-phase list no longer holds `init`; a fake provider that
adds a comment and tries to change a value yields output whose non-comment bytes equal the no-provider run; the
refusal exits 2. Commit: `feat(bootstrap): stainlex init`. **Depends on:** 605–608.

### Task 610: F9 acceptance and byte identity (S)
`packages/bootstrap/src/services/init.acceptance.spec.ts`, one test per criterion:
- `f09-acceptance-1`: `test/fixtures/openapi/petstore-swagger2/openapi3.yaml` → `stainlex build` with 0 Errors; two
  runs → identical SHA-256 of every file; `swagger.json` goes through `OAS/Swagger2Upgraded` and gives the same config;
- `f09-acceptance-2`, `-3`, `-4`: inline specs; acceptance 4 leaves `stainless.yml`'s SHA-256 unchanged.

Commit: `test(bootstrap): F9 acceptance 1-4`. **Depends on:** 609.
