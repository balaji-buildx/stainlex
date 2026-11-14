---
id: F46
title: Stainless migration
status: specified
area: platform
phase: 2
depends_on: [F2, F3, F4, F8, F20, F37, F38, F39, F41, F42]
stainless_keys: []
---

# F46 — Stainless migration

**Area: platform · Phase 2 · The headline feature**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature moves a **Stainless customer onto stainlex without a breaking change for their
users**. It ties together three steps: `stainlex migrate` reads the existing config and spec and reports
how every key is handled; `stainlex adopt` takes over each production SDK repository with its custom code
and release state intact; and the parity check proves the regenerated public surface matches the last
Stainless build. The detail of each step lives in [the migration folder](../04-migration/overview.md);
this page specifies the feature and its acceptance.

**Must do**
- **Export first.** Before Stainless access ends, the customer needs: the `stainless.yml` (from the
  Studio or the config repo), the OpenAPI spec as Stainless last built it, each production repo with its
  `generated`, `next` and `main` branches and tags, and the release-please state. The
  [runbook](../04-migration/runbook.md) lists every item; `stainlex migrate --check-export` verifies the
  local copies are complete.
- **`stainlex migrate`** (config):
  - Reads the unchanged `stainless.yml` in compatibility mode ([compatibility mode](../04-migration/compatibility-mode.md),
    [F2](f02-config-file.md)).
  - Classifies **every** documented key and every `x-stainless-*` extension found in the spec as
    honoured, renamed or unsupported, using the [key mapping](../04-migration/key-mapping.md). An
    unsupported key raises an Error and a not-yet-honoured key raises `Config/NotYetHonoured`, each naming
    the key and its owning feature, never a silent drop ([P1](../01-principles/principles.md)).
  - Resolves editions exactly as Stainless did: a missing edition means the oldest, top-level and target
    editions do not cascade ([F3](f03-editions.md)).
  - Writes a migration report (Markdown and JSON) and changes no file unless `--write` is given; the
    config itself never needs editing to build.
- **`stainlex adopt <repo>`** (repositories):
  - Detects the Stainless layout: branches, `.stats.yml`, release-please files, generated workflows
    ([repo adoption](../04-migration/repo-adoption.md)).
  - Rebuilds the `generated` baseline from the same spec and config so that `git diff generated..next`
    still equals exactly the customer's custom code ([F37](f37-custom-code-preservation.md),
    [P5](../01-principles/principles.md)). Any generated-code difference is reported, not hidden.
  - Carries release state across: the release-please manifest version, open release PR and tags, so the
    next release continues the existing version line ([F38](f38-versioning-and-release.md)).
  - Rewrites generated workflows to drop the `stainless-sdks` staging org, `pkg.stainless.com`,
    `STAINLESS_API_KEY` and the Stainless GitHub App, and keeps the customer's trusted publishers and
    registry secrets working ([F39](f39-publishing.md),
    [publishing handover](../04-migration/publishing-handover.md)).
  - Changes are proposed as a pull request; adoption never force-pushes.
- **Parity check:**
  - Compile the last Stainless build's public-API tests against the new output with the
    [breaking-change detection](f41-breaking-change-detection.md) mechanism, and add the surface diff.
  - Zero failures is the migration's success criterion ([output parity](../04-migration/output-parity.md)).
    Known Stainless runtime divergences are kept under the oldest target edition
    ([F20](f20-target-contract.md)), so behaviour does not change either.
  - Parity is judged at public-surface level ([D15](../06-decisions/decision-log.md)). The check reports byte differences too,
    but only surface differences fail it.

**Hosted Stainless pieces and their replacement** — the full table, one row per hosted piece (GitHub
App, staging repos, preview packages, docs hosting, MCP hosting, spec sync, Studio), is in
[publishing handover](../04-migration/publishing-handover.md).

**Stainless behaviour honoured**
- The wind-down left customers owning their SDKs and free to modify them, with no regeneration path
  ([wind-down announcement](https://www.stainless.com/blog/stainless-is-joining-anthropic)).
- Every key and extension handled here is owned by another feature and mapped in the
  [key mapping](../04-migration/key-mapping.md); this page owns none.

**Out of scope**
- Migrating from generators other than Stainless.
- Migrating a Stainless docs site beyond what [F45](f45-docs-site.md) states.

**Evidence**
- https://www.stainless.com/blog/stainless-is-joining-anthropic, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/configure/custom-code/, retrieved 2026-10-28.
- https://www.stainless.com/docs/enterprise/breaking-change-detection/, retrieved 2026-10-28.
- Notes: [raw 04](../99-method/raw/04-wind-down-and-prior-art.md),
  [raw 06 §15, §19](../99-method/raw/06-spec-targets-workflow-research.md).

**Acceptance**
1. An unchanged `stainless.yml` using only documented keys builds with `stainlex build`, and
   `stainlex migrate` lists every key in it with a status and owning feature.
2. After `stainlex adopt` on a fixture Stainless repo, `git diff generated..next` equals the custom-code
   diff measured before adoption, line for line.
3. The parity check against that repo's last Stainless build reports zero public-API test failures.
4. The adopted repo's next release PR continues from its manifest version.
5. No workflow in the adopted repo references a Stainless host, the staging org or `STAINLESS_API_KEY`.

---

**Note (2026-11-12, M7 task 614).** `stainlex migrate --write` applies one rewrite to the discovered config, and only when its config validated: `targets.node` is renamed `targets.typescript` in place, without its `edition`, as the loader reads it. It is left alone when `targets.typescript` is set too. The rename goes through `YamlEditService.renameKey`, not a fix patch (a patch writes only `{}`); a config that does not need it is not written, and the write is atomic with its line endings kept. `--write` prints one `migrate --write applied: nodeTarget` line on stderr, naming the dropped edition. The `$schema` comment rewrite of [compatibility mode §2](../04-migration/compatibility-mode.md) is deferred until stainlex's schema location is decided; the comment is never touched, as F2 states.

**Note (2026-11-13, M7 task 614).** The `--format json` report does not list the rewrites `--write` applied (they appear on stderr only), and it is built before the write, so `inputs.configHash` is the hash of the config as read, before the rename. A rerun after `--write` reports the new hash.

**Note (2026-11-13, M7 task 615).** `stainlex migrate --check-export` checks a Stainless export against [the migration overview's list](../04-migration/overview.md), through [the M7 appendix §B](../07-implementation/phase-2/m7-design-appendix-v1.md). Its findings join the report's, so one report orders them and its verdict counts them. A missing X1, X2, X6, X7 or X12 item is `Migration/ExportIncomplete` at Error, and a missing X3 or X5 item at Warning. X7 (`git cherry <integrated> generated` lists a `+`) also raises `Adoption/GeneratedNotIntegrated` at Fatal; the command exits `1` on either. X4 and X8 to X11 are printed under next steps as `Manual, not verified`, never as findings. Every repository is read from git's object store, so a bare `git clone --mirror` works. The flags are `--repo <path>` (repeatable), `--config-repo`, `--transformed-spec` and `--build-record`; each needs `--check-export` and is a usage error without it.

**Note (2026-11-13, M7 task 617).** `stainlex adopt <repo>` exists, with step 0 only: it reads the repository's branches and files from git's ref and object stores (a clone or a mirror, nothing fetched or written) and prints its layout variant: plain, hashes present, partly migrated, never linked or stlc. `.castiron.stats.yml` or a `castiron/*` or `codegen/castiron/*` branch raises `Adoption/ForeignGenerator` (Fatal), checked first. No `generated` branch, or no `next` or `main` branch, raises `Adoption/NotStainlessLayout` (Fatal). Either refusal exits `1`. `--format json` is a usage error (exit `2`) until the adoption report is built. **UNCONFIRMED, stainlex's own choices:** the order in which signals pick the variant (never linked, then partly migrated, then stlc, then hashes present, then plain); that a `.github/workflows/stlc-*` file marks a partly migrated repo (one observation, lithic-node); that `stainless/workspace.json` marks stlc (one observation, scale-agentex); and that a one-line `.stats.yml` cannot tell plain from stlc. The customer-owned release bot and the Stainless bot's authorship of `generated` are not detected here. The stlc custom-code snapshots stay a C0 cross-check line.

**UNCONFIRMED (task 615, stainlex's own choices).** Where a customer keeps the exported transformed spec (X3), the build record (X5) and the config repository's copy of the config (taken to sit at the config's own relative path, X1); that an enabled target's spec is the shared spec, so X2 is one finding naming the targets; that a mirror needs a `generated` branch, a `next` or `main` branch and at least one tag, and is not checked for being bare (X6); that the release tag is `v<version>`, observed on the reference SDKs (X12); and that the tests are a root `tests` directory (TypeScript and Python, observed) or a root `*_test.go` file (Go, observed) beside a root `api.md` (X12). A `--repo` path that does not exist or is not a git repository is an X6 finding for that repository, and the run carries on. A run whose config did not load reads no export: its own findings already fail it.

**Depends on:** [F2](f02-config-file.md), [F3](f03-editions.md), [F4](f04-diagnostics.md),
[F8](f08-openapi-extensions.md), [F20](f20-target-contract.md), [F37](f37-custom-code-preservation.md),
[F38](f38-versioning-and-release.md), [F39](f39-publishing.md), [F41](f41-breaking-change-detection.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P1, P2, P5, P8, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Note (2026-11-13, M7 task 618).** `stainlex adopt <repo> --frozen-at <time>` now checks preconditions 1, 2 and 4 of [repo adoption §2](../04-migration/repo-adoption.md), read-only. `--frozen-at` (ISO 8601) is required. (1) A commit whose author is the hosted generator's bot and whose author time is strictly after `--frozen-at`, on any local or remote-tracking branch, raises `Adoption/StainlessBotActive` (Error); the author time is read because a cherry-pick keeps it. Whether the GitHub App still has write access cannot be read with a user token, so adopt prints it as a manual step, quoting [runbook](../04-migration/runbook.md) section D, step 13, and never claims it done (the runbook's clause naming the bot is left out of the printed line so the bot's name stays in the one hosted-identifiers constants file). (2) A `+` in `git cherry <integrated> generated` raises `Adoption/GeneratedNotIntegrated` (Fatal). (3), the input-pinning ladder, is task 619. (4) A working tree with a staged, unstaged or untracked change, or a local integrated branch that does not contain the tip of a remote-tracking copy of itself, exits `2` naming the branch (`adoptionRepositoryUnsafe`). **UNCONFIRMED, stainlex's own choices:** that the exported mirror's tip is the remote-tracking ref of the integrated branch in a clone (a bare mirror has only the one copy, so the tip check passes); that line-ending differences do not make a tree dirty (stainlex pins `core.autocrlf=false`, so a Windows clone would otherwise always be dirty); and that precondition 4 runs after 1 and 2, so a refusal drops their findings.

**Note (2026-11-13, M7 task 618, coordinator ruling on I1): what the exported mirror's tip is.** In a clone, the mirror's tip is the remote-tracking copy of the integrated branch (`refs/remotes/<remote>/<branch>`); precondition 4 compares the local branch with each copy. A local branch that is only behind a copy is refused as `behind '<remote>/<branch>': fetch and fast-forward first`; one that has diverged from it is refused as force-pushed or rewritten; one ahead of it passes. A bare `git clone --mirror` is the mirror itself, with one copy of each branch, so this check has nothing to compare there and passes, and only the clean-tree check applies to it (a bare repository has no working tree). Precondition 4's refusal no longer drops the findings of preconditions 1 and 2: they are printed first, then the refusal exits `2`.

**Note (2026-11-14, M7 task 619): the input-pinning ladder.** `adopt` now runs precondition 3, the ladder of [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) step 2, after preconditions 1, 2 and 4, and prints one trace line per rung (rungs 1 to 5, each `candidate`, `pinned`, `passed`, `date-paired`, `failed` or `skipped`, with its evidence). Rung 1's candidate is the global `--spec` and `--config` together (one without the other is a usage error); stainlex loads them through the build's stages up to the SDK model, writing nothing. Rung 2 compares the raw-byte MD5s of the config and the spec with G0's `config_hash` and `openapi_spec_hash`: both equal pins; a difference raises `Adoption/InputHashMismatch` (Error). The SHA-256 in `openapi_spec_url`'s file name is compared with the raw spec's SHA-256 for information only, never as a finding, and nothing is fetched: it matches for isaacus-python and differs for hypeman-go, which still pins on its MD5s. Rung 3 compares `configured_endpoints` with the SDK model's count (isaacus 5, hypeman `ebac6953` 53, both equal). Rung 4, for a repo whose `.stats.yml` has neither hash, given `--config-repo`, reads the config repository's workspace file (`stainless/workspace.json`, else `.stainless/workspace.json`) and looks for the commits that change its `stainless_config` or `openapi_spec` after G0's first parent and up to G0, by committer time: exactly one is date-paired, provided rung 3 passed and that commit's config (and single-file spec) blobs are the candidate's; zero or several fail the rung. Rung 5, given `--transformed-spec`, compares stainlex's transformed spec with it as parsed data; a difference raises `Adoption/InputHashMismatch`. Anything short of a rung 2 pin with no failed rung raises `Adoption/InputsUnpinned` (Error), unless a mismatch was raised: no candidate, a date-paired candidate, or a hash-less repo where only rungs 1 and 3 pass. The only suppression `adopt` applies is a `diagnostics.ignored` entry for `Adoption/InputsUnpinned` in the candidate config that gives a `reason` (for example `[{ reason: ... }]`); `true` or an entry without a reason does not suppress it, and suppression never marks the inputs pinned. **UNCONFIRMED, stainlex's own choices:** the two workspace-file locations (scale-agentex and grid-api observations); reading the workspace file at the config repository's `HEAD`; G0's first parent as the generated commit before G0, with no lower bound for a root G0; the window on committer time, inclusive at G0; requiring the date-paired commit to hold the candidate's blobs, because rung 3 can count only the candidate; comparing the URL hash with the raw spec, since stainlex cannot reproduce the bytes of Stainless's transformed spec. A `--transformed-spec` or `--config-repo` path that does not exist is a usage error naming it (exit `2`), never read as the flag left out (P1, coordinator ruling). Measuring the config-repo commit as its own candidate is task 620's (coordinator ruling). The candidate's own lint findings are not adopt's to report.

**Note (2026-11-14, M7 task 620): the scratch clone and T1.** `adopt` now works in a scratch clone, as [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) decision 2 requires. It is `.stainlex/adopt/<repo-name>/` under where stainlex was run, `<repo-name>` being the repository's directory name without a mirror's `.git`. It is made by `git init` and one fetch of every ref under its own name (`+refs/*:refs/*`), so local branches, remote-tracking branches and tags keep their names, and no remote is configured, so nothing in it can push back. `--config-repo`'s `HEAD` is fetched into it as `refs/stainlex/config-repository`. The layout, preconditions 1, 2 and 4's ref checks, and the whole ladder are read in the clone; the user's repositories are read only by those fetches and by precondition 4's clean-tree check, which reads the working tree in place without taking a lock (a fresh clone is always clean). The clone is refused, exit `2` (`adoptionWorkspaceUnavailable`), when it already exists or when stainlex runs from inside the repository it adopts or the `--config-repo` repository, where the clone would show in that repository's status (P5, coordinator ruling). Rung 4 without `--spec` and `--config` now measures the one config-repo commit in G0's window as its own candidate: that commit's tree is written inside the clone's `.git` and loaded with the workspace file's `stainless_config` and `openapi_spec` as explicit paths, and rung 1 names the commit. Its result is still date-paired, so `Adoption/InputsUnpinned` stays raised until a reasoned suppression. When precondition 4 did not refuse and the inputs are pinned, or `Adoption/InputsUnpinned` is suppressed by a reasoned rule (coordinator ruling: T1 is never built from unverified inputs, so a date-paired or count-only run without that confirmation, or one with a mismatch, stops before the build), step 3 builds every target at the candidate's sources (`--fail-on never`, no test step) and writes T1 into the clone's working tree, with `HEAD` detached and the index at G0, so the clone's status is the drift D = diff(G0, T1). The manifest version, the root package's in `.release-please-manifest.json` at the integrated tip, is written into the release-managed paths of [repo adoption §4](../04-migration/repo-adoption.md): the manifest itself verbatim; each `extra-files` entry T1 holds, through F38's updater; `package.json`'s `version` for `release-type: node` and `pyproject.toml`'s `[project]` `version` for `python`. `CHANGELOG.md` is G0's, never rewritten. `adopt` prints a `Regeneration:` line. The clone is kept only when T1 was written; a run that stops earlier, or fails, deletes it, and deleting it is the rollback before `--push`. **UNCONFIRMED, stainlex's own choices:** the clone's location and name; reading the version at the integrated tip, not G0; treating `package.json` and `pyproject.toml` as "the version field of the package manifest"; and which written target is T1: the one target whose `production_repo` names the repository, which must have been written, else the only target written (a config with both `python` and `typescript` whose repository is named after neither writes no T1). A commit whose workspace file names no `openapi_spec` is not measured, because discovering a spec from inside the clone could read the user's directories.

**Note (2026-11-14, M7 task 620, fix round 1).** The scratch clone's guard compares the start directory with each repository's working-tree top level (`git rev-parse --show-toplevel`, else the parent of `--git-common-dir`; a bare repository's own directory), so `adopt .git` from inside the SDK and `--config-repo .git` from inside the config repository are refused (exit `2`) exactly like the plain paths, before anything is created. A file read whole at a revision (`CHANGELOG.md`, the release files) is no longer held to the 20,000-character list limit: up to 8,000,000 characters are read, and a longer file raises `gitFileTooLong`. An `extra-files` entry that leaves the repository (`..`, an absolute path or a drive) is refused as `releaseFileInvalid` (exit `2`) when the config is read, and again against the scratch clone before any write. A rollback also removes `.stainlex/adopt/` and `.stainlex/` when that leaves them empty, retries a held file, and never hides the failure that caused it.

**Note (2026-11-14, M7 task 621): drift classification.** `AdoptionDriftService` classifies D = diff(G0, T1) in the scratch clone, in the order of [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) step 4, failing toward public. G0's tree is written under the clone's `.git/stainlex/baseline/`. (1) The target's surface reader reads G0 and T1, and every change the surface diff reports raises `Adoption/PublicSurfaceDrift` (Error) at its symbol, whatever the target's compatibility rules would call it, because [output parity](../04-migration/output-parity.md) §6 makes any rename public; a surface that cannot be compared (no reader for the target, or a side that cannot be read) raises it too. (2) Each changed path (what staging the whole working tree would change against G0, deletions included) under `.github/workflows/` or `scripts/`, or `.stats.yml`, is scaffolding. (3) A TypeScript, JavaScript, Python or Go file is cosmetic when both sides are equal after the target's pinned formatter (when one is given), with comments removed outside string literals, directives kept (Go `//go:` and `+build`, TypeScript `///` and `@ts-`, Python `# type:`, encoding cookies, shebangs), trailing whitespace and blank lines dropped outside string literals, and each contiguous run of one-line imports sorted (side-effect imports and Python `from __future__` never move). A template literal with `${`, an unterminated literal or comment, a formatter refusal, an added or deleted file, or any other kind of file is never cosmetic. (4) Everything else is internal, accepted only when parity checks 1–3 find no difference through the `IParityCheck` port (implemented by task 631); any difference, a wire difference included, makes every internal path public and raises `Adoption/PublicSurfaceDrift` once per difference. The service is not yet called by `adopt`: it is wired when task 631 supplies the parity check. **UNCONFIRMED, stainlex's own choices:** classifying whole files rather than hunks (a reordered import splits into hunks that are each not cosmetic; the class can only be stricter); the scaffolding paths, and that the mock-server wiring lives only under `scripts/`; the comment, directive and import rules. The config key that produced a public item (M7 design) is not named: emitted code does not record it.

**Note (2026-11-14, M7 task 621, coordinator rulings).** Release state is never generator drift. The drift is read from two copies inside the scratch clone's `.git/stainlex/`: G0's tree and T1's working tree. G0's own manifest version (the root package's in G0's `.release-please-manifest.json`) is written into the release-managed paths of both copies, by the same rules task 620 writes N0's version into T1. A path the two copies then hold byte for byte alike is left out of the drift, so a G0 at 1.0.0 adopted while N0 releases 1.2.0 raises nothing from the version alone. A version literal outside the release-managed paths still counts. When G0 has no manifest, nothing is rewritten and a version difference stays drift. A parity difference's message names at most five internal paths and counts the rest.

**Deviation (2026-11-14, M7 task 621).** [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md) step 4 asks `Adoption/PublicSurfaceDrift` to name "the item and the key that produced it". It names the symbol and the change only: the surface is read from emitted code, which does not record the config key a symbol came from, so the producing key is not recoverable (coordinator ruling).

**Note (2026-11-14, M7 task 621, fix round 1).** TypeScript and JavaScript files are now read with the TypeScript scanner for the cosmetic comparison, not the delimiter table, because a regular expression literal can hold any quote or comment opener. A `/` is tried both as a regular expression and as a division. Whenever the two readings could disagree on where a string or comment starts (a quote, a backtick, `//` or `/*` in the regular expression, or after the division on the same line), the file is not cosmetic. Any scanner error has the same effect. A template literal with substitutions is now read whole, so it no longer blocks the cosmetic class by itself. Python and Go keep the delimiter table, since neither has regular expression literals. These comments are kept as code, so adding or removing one is never cosmetic:

- deprecation markers: TypeScript `@deprecated`, a Go `Deprecated:` paragraph, a Python comment containing `deprecated`;
- bundler magic comments: webpack's `webpack…:` family, `@vite-ignore` and `#__NO_SIDE_EFFECTS__`, alongside the pure annotations.

A file whose bytes are not valid UTF-8 is never cosmetic, and a byte order mark counts as text. The T1 side is now written as staging T1 would commit it, so ignored files are left out and both sides hold the same kind of files. Every path under `scripts/` stays scaffolding, as the design says. That this includes TypeScript's `scripts/build` and `scripts/utils/postprocess-files.cjs`, which shape the published package, is UNCONFIRMED.

**Note (2026-11-14, M7 task 621, fix round 2).** TypeScript and JavaScript are no longer tokenised by hand. Each side is parsed with the TypeScript parser, choosing the dialect from the extension: `.ts`, `.mts` and `.cts` as TypeScript, `.tsx` as TSX, `.js`, `.mjs` and `.cjs` as JavaScript (JSX allowed), and `.jsx` as JSX. A file with any parse diagnostic is never cosmetic. Otherwise each statement is printed without comments, and two files are cosmetic when they print alike, after each run of name-binding imports is sorted. Their comments that are code must also be identical, and so must a byte order mark and a hashbang. The parser alone tells a regular expression from a division and reads template substitutions, so neither can hide code. The comments kept as code now also include every `@ts-` directive form TypeScript honours (`/** @ts-ignore */` among them), legal comments (`/*!`, `@license`, `@preserve`) and source map links. TypeScript `@deprecated` and Go `deprecated:` now match in any case. The Python and Go tokenizer:

- ends a line comment at `\r` as well as `\n`, which in Go is stricter than the language;
- keeps a literal's line breaks inside its line instead of standing a placeholder in for them;
- gives up on a Python f-string whose braces are left open when its quote is found, as when a 3.12 f-string reuses its own quote.
