---
title: M6 repo plan, tasks 2 (v1) — tasks 568–584, the forge, config branches, release and publishing
version: 1
status: approved with the design 2026-11-10 (ON-15)
milestone: M6
---

# M6 repo plan, tasks 2

This page continues the [M6 repo plan](m6-repo-plan-v1.md) for **stainlex**, the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. The global constraints and review focus are on
the [M6 surface plan](m6-surface-plan-v1.md) and apply to every task here. The design is
[M6 design](m6-design-v1.md) §3.2.1, §3.2.5 and §3.2.7–8.

## The forge and config branches

### Task 568: the GitHub REST adapter (L)
- **Files.** `packages/repo/src/services/github.git-host.ts` (implements `IGitHost`);
  `src/services/github-api-client.service.ts` (REST over Node 24's `fetch`, no Octokit; every call goes through it);
  `src/exceptions/forge-token-missing.exception.ts` (`forgeTokenMissing`, exit 2) and
  `forge-request-failed.exception.ts` (`forgeRequestFailed`, exit 1, naming method, route and status).
- **Behaviour.** The token comes from the action input, else `GITHUB_TOKEN`; none throws `ForgeTokenMissingException`
  before any request. The one comment is found by a hidden marker line and updated in place. Reviewers come from
  `codeflow.reviewers` (honoured in 575).
- **Tests** against 567: open, find and update a PR; upsert a comment twice → one comment, updated; create a release
  and upload an asset; request reviewers; a 422 gives `ForgeRequestFailedException`; no token → exit 2 and zero
  recorded requests.
- **Commit:** `feat(repo): the GitHub REST adapter`. **Depends on:** 566, 567.

### Task 569: config branches (L)
- **Files.** `packages/repo/src/services/config-branch.service.ts`.
- **Behaviour** (F37's table). A build of config branch `<B>` commits onto `codegen/<B>`, integrates into
  `integrated/<B>` (forked from `next`, so it inherits `next`'s custom code), and `<B>` holds the branch's own custom
  code. Merging `<B>` copies its branch-only custom code to the parent; the same resolution then replays through 565.
- **Tests.** A custom file on `next` appears on `integrated/feature-x`; a custom file only on `feature-x` reaches
  `next` after the merge; a conflict resolved on `feature-x` is not reopened on `next` (`Repo/ResolutionReplayed`).
- **Commit:** `feat(repo): config branches`. **Depends on:** 558, 565.

### Task 570: F37 acceptance (L)
- **Dated 2026-11-16 (controller, from the 570 report): three follow-ups F37 acceptance needs, owned here.**
  - **570-V, post-merge vetting.** A clean git merge can leave custom code that no longer compiles (measured: a renamed export a `src/lib` file imports lands silently and `tsc` fails on `next`). Before any push, `build --integrate` runs each target's type check over the integrated tree (TS `tsc --noEmit`, Python pyright when seeded else mypy, Go `go vet` through `IToolchain`); a failure turns the pick into a conflict PR (564) instead of landing, never a silent push (P5/P6).
    - **Dated 2026-11-21 (controller ruling, 570-V fix round 1).** The rulings, built and recorded on F37:
      - **A failing merged tree is a conflict PR (`Repo/MergeVetFailed`) when either holds:**
        - an error names a file the generated tree lacks (custom code) that the tree before did not flag;
        - the tree before passes and the generated tree alone passes.
      - **It lands, with one Warning per target per run, in two cases:**
        - the tree before already fails (`Repo/MergeVetAlreadyFailing`);
        - the errors are confined to generated files that also fail in the generated tree (`Repo/MergeVetInconclusive`).
      - **A vetting review is marked on its opening merge**, worded as a clean merge naming the flagged files, and its resolution is vetted before `next` moves (still failing: it stays open, no reset).
      - **Its resume accepts hunks added only in custom files**, a deliberate relaxation of ON-40.
      - **A check that throws mid-queue** sets local `next` back to its pre-run tip before rethrowing.
  - **569-R, config branches use the resolver.** `ConfigBranchService` picks with the AST-merge resolver like `build --integrate`, passing resolved paths to 559's invariant.
  - **586-F, conflict PRs on the forge.** Build mode passes the action's forge host (`GithubGitHost`/GitLab) to `build --integrate`, so a conflict opens a real review request rather than only a local branch.
  - Acceptance 4 (rerere replay) stays phase 3 under ON-59/ON-61; the never-force scan keeps its three-entry allowlist (`--force-with-lease` delete, mirror `+refs/*` fetch, `worktree remove --force`).
- **Files.** `test/e2e/m6-f37-custom-code.e2e.spec.ts`; ten spec variants under `test/fixtures/repo/spec-variants/`.
- **Tests.**
  - `f37-acceptance-1`: a `src/lib` method survives 10 regenerations; the invariant after each shows only it.
  - `f37-acceptance-2`: a conflict PR opens on the scripted API; two later builds queue; after its merge both reach
    `next` in order.
  - `f37-acceptance-3`: a `keep_files` path the generator deletes is untouched; `Repo/KeepFileKept`.
  - `f37-acceptance-4`: a resolution on `feature-x` is not reopened on `next`.
  - `f37-acceptance-5`: never force-push: the argument test from 555, every remote `receive.denyNonFastForwards`, and
    a grep over `packages/repo/src` finding no `--force` or `+refs/` literal outside specs.
- **Commit:** `test(e2e): F37 acceptance 1-5`. **Depends on:** 559, 561, 564, 568, 569.

---

## Release (F38)

### Task 571: `@stainlex/release`, commits and versions (M)
- **Files.** New package `packages/release/` (`@stainlex/release`, design decision 5);
  `src/services/conventional-commit.service.ts`, `src/services/version-rules.service.ts`;
  `IConventionalCommit { type; scope: string | null; isBreaking; description; footers: IGitTrailer[] }`.
- **Behaviour.** Parse commits from **first-parent history** since the last tag (merge commits bring `generated`'s
  history in). Rules: `bump-minor-pre-major`, `bump-patch-for-minor-pre-major`, `versioning: prerelease` with the
  `prerelease` word; `BREAKING CHANGE:` or `!` bumps major from `1.0.0`. With no manifest the first version is
  `0.1.0-alpha.1`.
- **Tests.** `feat` at `1.2.3` → `1.3.0`; a break at `1.3.0` → `2.0.0`; a break at `0.4.0` with
  `bump-minor-pre-major` → `0.5.0`; `0.1.0-alpha.1` → `0.1.0-alpha.2`; no manifest → `0.1.0-alpha.1`; a merged side
  branch's commits are not counted twice.
- **Commit:** `feat(release): Conventional Commits and the version rules`. **Depends on:** 555.

### Task 572: the release-please files (M)
- **Files.** `packages/release/src/services/release-config.service.ts`, `release-manifest.service.ts`,
  `extra-files-updater.service.ts`; `IReleaseConfig` typed from 551's observed fields only.
- **Behaviour.** Read and write `release-please-config.json` and `.release-please-manifest.json`; the supported fields
  are design §3.2.7's list; any other raises `Release/UnsupportedOption` (Error) naming the field. `extra-files`
  rewrites the version in each listed file in the observed forms (551).
- **Tests.** A reference SDK's config reads with no diagnostic; an extra field raises the Error; a manifest
  round-trips byte-identical; an `extra-files` entry is rewritten.
- **Commit:** `feat(release): the release-please config, manifest and extra-files`. **Depends on:** 551, 571.

### Task 573: the CHANGELOG writer and its oracle (M)
- **Files.** `packages/release/src/services/changelog-writer.service.ts`.
- **Behaviour.** Sections from `changelog-sections`, hidden types left out, a breaking section first; the header and
  compare link in the observed form.
- **Tests.** **Oracle:** for each pinned history from 551, replaying its commits reproduces its `CHANGELOG.md` section
  for the last three releases byte for byte (a divergence is listed in the report, not hidden). If 553 kept
  release-please, a second spec compares with its output on the same input.
- **Commit:** `feat(release): the changelog writer, checked against pinned histories`. **Depends on:** 553, 572.

### Task 574: deterministic commit messages (M)
- **Files.** `packages/release/src/services/commit-message.service.ts`.
- **Behaviour.** From `ISdkModelDiff` (542): `feat(api)` for additions, `fix(api)` for fixes, `!` for a break; a
  body listing added, removed and changed methods. A break from F41 adds `!` and
  `BREAKING CHANGE: <symbol>: <reason>`, the reason from the acknowledging ignore entry (543), whatever the base
  type. An empty model diff gives `feat(api): api update`.
- **Tests.** One added method → `feat(api)` with it listed; an acknowledged break on a `fix` base →
  `fix(api)!` with the footer `BREAKING CHANGE: typescript:Client.messages.create: <reason>`; empty → the default.
- **Commit:** `feat(release): commit messages from the SDK-model diff`. **Depends on:** 542, 543, 571.

### Task 575: the release PR (L)
- **Dated 2026-11-14 (controller, from the 575 review).** A title version equal to the current version is refused (`Release/TitleVersionInvalid`): "above" means strictly above. 575 renders the release branch's files; committing them is 591's.
- **Files.** `packages/release/src/services/release-pull-request.service.ts`; honour `codeflow.reviewers`.
- **Behaviour.** From `next` to the release branch; reuse an existing `release-please--branches--*` branch, else the
  pattern from 551; title and header from the config; body = the changelog section, then each detected break with its
  reason; reviewers requested. A human-edited title `release: <semver>` above the current version wins and the branch
  is re-rendered at it; a malformed or lower one raises `Release/TitleVersionInvalid` and keeps the computed version.
- **Tests** against 567: the PR opens with the expected title and reviewers; a rerun updates it, not a second PR;
  title `release: 3.0.0` re-renders at `3.0.0`; `release: 1.0.0` below `1.3.0` raises the Error.
- **Commit:** `feat(release): the release PR and the title override`. **Depends on:** 568, 573, 574.

### Task 576: tag and forge release (M)
- **Files.** `packages/release/src/services/release-publication.service.ts`; honour
  `targets.*.publish.release.prerelease` and `targets.*.publish.github.release_assets`.
- **Behaviour.** On the release PR's merge: tag `vX.Y.Z` (per `include-v-in-tag`), create the forge release with the
  section as notes, the `prerelease` flag and the assets. A run where the tag and release exist is a no-op.
- **Tests.** Merge → one tag, one release, assets uploaded; a second run records zero writes;
  **`a rerun after a failed release creates only the release`** (the fake fails the first create; the rerun creates
  it and pushes no tag).
- **Commit:** `feat(release): tags and forge releases on merge`. **Depends on:** 575.

### Task 577: `stainlex release status` (M)
- **Files.** `command-registration.service.ts` (`release status`); `apps/cli/src/schemas/release-status-result.schema.ts`
  in `result.schema.ts`; remove `release` from `later-phase-commands.constant.ts`.
- **Output.** The next version, the changelog preview and the maturity-ladder position, offline from the local repo.
- **Tests.** `cli-program.release.spec.ts`: on a fixture repo the next version and preview print; JSON validates;
  `release` is no longer a stub.
- **Commit:** `feat(cli): stainlex release status`. **Depends on:** 573.

### Task 578: F38 and F41 release acceptance (M)
- **Dated 2026-11-16 (controller, from the 591 report).** The release PR's `### Detected breaking changes` list (575) has no source in the SDK repo: F41's findings stay in the API repo's build. 578 makes release mode compute them offline with the F41 surface diff between the last released tag and `next`, so acceptance 5 (an acknowledged break is listed) holds in the SDK repo.
- **Files.** `test/e2e/m6-f38-release.e2e.spec.ts`.
- **Tests.** `f38-acceptance-1` to `-5` (versions, title override, manifest continuation, changelog, F41 major), each
  on fixture histories, the changelog against the pinned oracle; `f41-acceptance-3`: a break at `1.3.0` gives a PR
  titled `release: 2.0.0` listing it, on the scripted API; `f41-acceptance-5`: an acknowledged break passes the build
  and its reason reaches the `BREAKING CHANGE` footer, the PR body and `CHANGELOG.md`.
- **Commit:** `test(e2e): F38 acceptance and F41 acceptance 3 and 5`. **Depends on:** 576.

---

## Publishing (F39)

### Task 579: `IRegistryPublisher` and npm (M)
- **Files.** `packages/release/src/ports/registry-publisher.port.ts`
  (`IRegistryPublisher { readonly registry: string; listFiles(model: ISdkModel): IOutputFile[];
  listDoctorChecks(model: ISdkModel): IDoctorCheck[] }`); `src/services/npm.registry-publisher.ts` (new
  `.registry-publisher.ts` row); honour `targets.typescript.publish.npm.*`. The publish settings reach the SDK model
  through the target package model; add the fields there if absent, never re-read the raw config. **Wiring:** core
  gains a `registryPublishers` list in `core.module.ts`, and `target-build.service.ts` writes each publisher's files
  (and 582's doctor files) with the target's output; 580 and 581 register beside npm.
- **Writes.** `.github/workflows/publish-npm.yml` and `bin/publish-npm`, shaped from 551, action SHAs from 551. OIDC:
  `id-token: write` and no `NPM_TOKEN`; otherwise `TypeScript/PublishingWithoutOIDC`. Dist-tag = the pre-release word
  when a stable version exists, else `latest`. Idempotent through `npm view <name>@<version>`.
- **Tests.** YAML assertions for both auth modes; the dist-tag rule on `1.0.0` (stable) then `1.1.0-beta.1` → `beta`,
  and `0.1.0-alpha.1` with no stable → `latest`; the script skips an existing version.
- **Commit:** `feat(release): the npm publisher`. **Depends on:** 551.

### Task 580: PyPI (M)
- **Files.** `src/services/pypi.registry-publisher.ts`; honour `targets.python.publish.pypi.*`.
- **Writes.** `publish-pypi.yml` and `bin/publish-pypi` through `uv publish`. No OIDC → `Python/PublishingWithoutOIDC`;
  OIDC on an SDK not using uv → `Publish/OidcRequiresUv`.
- **Tests.** YAML for both modes; each diagnostic raised on its fixture config; the script names `PYPI_TOKEN` in token
  mode.
- **Commit:** `feat(release): the PyPI publisher`. **Depends on:** 579.

### Task 581: Go, tag-only (S)
- **Files.** `src/services/go.registry-publisher.ts`: no workflow, no doctor line; the tag (576) is the publication.
- **Tests.** No publish file is written; a consumer module resolves the tagged SDK from 583's `file://` `GOPROXY`.
- **Commit:** `feat(release): Go publishes by tag`. **Depends on:** 554, 576, 583.

### Task 582: the release doctor (M)
- **Files.** `packages/release/src/services/release-doctor.service.ts`; honour `codeflow.publish_packages`.
- **Writes.** `.github/workflows/release-doctor.yml` and `bin/check-release-environment`, checking the token
  registries only (an OIDC registry adds no check). `publish_packages: false` writes no publish job. Any other
  registry key raises `Config/NotYetHonoured`.
- **Tests.** Token PyPI → the script fails naming `PYPI_TOKEN` when unset; OIDC npm → no npm line; `false` → no
  `publish-*.yml`; a `jsr` key → `Config/NotYetHonoured`.
- **Commit:** `feat(release): the release doctor`. **Depends on:** 579, 580.

### Task 583: registry fakes (M, test support)
- **Files.** `test/support/fake-npm-registry.mts`, `fake-pypi-index.mts`, `go-proxy-from-tag.mts`, shaped by 554's
  decision; all on `127.0.0.1`, recording requests.
- **Tests.** The real `npm publish` then `npm view` round-trip; `uv publish` then `pip download --index-url`;
  `go get` of a tag through the built proxy; a second publish of one version is refused like the real registry.
- **Commit:** `test(support): npm, PyPI and Go proxy fakes`. **Depends on:** 554.

### Task 584: F39 acceptance (M)
- **Files.** `test/e2e/m6-f39-publishing.e2e.spec.ts`.
- **Tests.** `f39-acceptance-1`: OIDC npm has `id-token: write`, no `NPM_TOKEN`, no doctor check; `-2`: the doctor
  fails naming `PYPI_TOKEN` (PyPI reference config); `-3`: `bin/publish-npm` against the fake sets `beta` then
  `latest`; `-4`: `publish_packages: false` gives a release on the scripted API and no publish job; `-5`:
  `check-no-hosted-stainless --sdk-output` passes on every fixture SDK.
- **Commit:** `test(e2e): F39 acceptance 1-5`. **Depends on:** 576, 582, 583.
