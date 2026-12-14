---
title: Release 0.1 tasks 3 (v1): the release workflow (1140-1145), the fix, docs, names and trust (1150-1156)
version: 1
status: draft awaiting the maintainer's rulings on "Decisions for the maintainer" (2026-12-13)
milestone: release 0.1
---

# Release 0.1 tasks 3

Stages R5 to R7 of the [release 0.1 plan](release-0.1-plan-v1.md); the website lane, the R8 runbook and the acceptance
coverage table are on [tasks 4](release-0.1-tasks-4-v1.md).
The global constraints, the review focus and the decisions are on [tasks 1](release-0.1-tasks-v1.md);
R2 to R4 are on [tasks 2](release-0.1-tasks-2-v1.md). Stainlex is the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration.

## R5. Release workflow and changelog (1140-1145)

### Task 1140: spike, release tooling facts, raw 13 (S)
- **Question.** What do the tools' own docs say, beyond what the builder check already verified (npm >= 11.5.1,
  `id-token: write`, GitHub-hosted runners only, provenance only from a cloud CI runner and a public repo, the package
  must exist first, "Require 2FA and disallow tokens", `repository` matching exactly; buildx `--sbom=true
  --provenance=mode=max`; keyless `cosign sign --yes <digest>` and `cosign verify --certificate-identity-regexp
  --certificate-oidc-issuer https://token.actions.githubusercontent.com`; release-please's `extra-files` marker,
  `bump-minor-pre-major`, removing `release-as` afterwards)? Open items: (a) whether a trusted publisher **lapses when
  no OIDC publish succeeds within about 2 days** (R-20), and whether its publish permission must be granted
  explicitly (`npm trust --allow-publish`); (b) whether a granular token scoped to the `@stainlex` org covers a package
  created by that publish, and the "Bypass two-factor authentication" option (R-19); (c) release-please's `draft`,
  `force-tag-creation` and `include-component-in-tag` (R-15), and whether the `simple` type can skip `version.txt`;
  (d) a classic Docker store and attestations (`--load` with `--sbom`); (e) GHCR's default visibility for a
  user-owned package and the "Change visibility" setting (R-17); (f) trivy's exit-code and severity flags.
- **Do.** Only with D-14's approval: read-only fetches of the official pages, each URL with its retrieval date,
  paraphrased. Without approval: record "not run"; the files then carry UNCONFIRMED comments with the fallbacks below.
- **Pass.** Each item cites an official source or stays UNCONFIRMED with the reason.
- **Fallback.** (a) unconfirmed: the runbook treats the lapse as real and publishes 0.1.1 inside 2 days (1178); (b)
  unconfirmed: 1174 creates the token after checking npmjs.com's token form offers the org scope, else stops and asks;
  (c) `version.txt` stays (1145's resolution).
- **Files.** `wiki/99-method/raw/13-release-tooling-facts.md` (create; immutable once committed); the
  `99-method/index.md` row (controller). **Commit:** `docs(wiki): raw 13, release tooling facts (R5)`.
- **Depends on:** D-14. **Produces:** the sources 1141-1145 and the R8 runbook cite.

### Task 1141: `release.yml`, gate and build (M)
- **Files.** `.github/workflows/ci.yml` (gains `workflow_call`); `.github/workflows/release.yml` (create):
  `workflow_dispatch` inputs `version` (must equal `stainlexVersion` at the ref) and `dry-run` (`type: boolean`,
  default `true`, read as `inputs.dry-run`, never the string `github.event.inputs`); runs only on a plain `v*` tag ref
  (R-15); its own concurrency group `release`, never cancelling (`ci.yml`'s group cancels in progress); `gate` calls
  `./.github/workflows/ci.yml` (a local reusable workflow, the one exemption from the SHA rule; it includes the
  `release-tarball` shard); `build` runs `pnpm pack:cli` once, writes `SHA256SUMS`, uploads both as one artefact;
  every checkout `persist-credentials: false`; every external action pinned by SHA; `tools/release-workflow.spec.ts`
  (create; parses the YAML on `tools/ci-e2e-shards.spec.ts`'s pattern; interfaces in
  `tools/interfaces/ci-workflow.interface.ts`).
- **Tests.** `it('pins every external action by a full commit SHA')`; `it('keeps credentials out of every checkout')`;
  `it('gives each job only the permissions it needs')` (every job that checks out the repository has `contents:
  read`; npm adds `id-token: write`; image adds `packages: write`, `id-token: write`; github-release has `contents:
  write`); `it('packs the tarball once and hands the same file to every later job')` (no `pnpm install` after
  `build`); `it('runs the full CI before building')`; `it('refuses a version that differs from stainlexVersion')`;
  `it('reads dry-run as a boolean input')`; `it('never shares a concurrency group with ci.yml')`.
- **Commit:** `ci(release): the release workflow's gate and build (R5)`. **Depends on:** 1107, 1123.

### Task 1142: the npm job (M)
- **Files.** `release.yml` (`npm` job, `environment: npm-first-publish` (R-19): downloads the artefact, verifies
  `SHA256SUMS`, runs `tools/release/publish-cli-npm.sh <tarball>` with `NPM_TOKEN` from that Environment only, and
  `--dry-run` when `inputs.dry-run`); `tools/release/publish-cli-npm.sh` (create): F39's rules from
  `packages/release/src/constants/npm-publish.constant.ts` (`npm@11.6.2`; a version already on the registry is not
  published again; tracing off around the token, which is never echoed or written): when the package does not exist
  and no token is set, stop with "first publish: see the R8 runbook, task 1174"; otherwise `npm publish <tarball>
  --provenance --access public`.
- **Tests.** `tools/release-publish.spec.ts`, the script run with bash: the existence and idempotency cases against
  `test/support/fake-npm-registry.mts`; the publish cases with a fake `npm` first on `PATH` that records its argv
  (real `--provenance` refuses to run off a cloud CI runner): `it('publishes the given tarball with provenance and
  public access')`; `it('skips a version already on the registry')`; `it('stops at the first-publish step when the
  package does not exist and no token is set')`; `it('passes --dry-run and publishes nothing in a dry run')`;
  `it('never prints the token')`; `it('reads NPM_TOKEN only in the npm job, from its environment')`
  (`release-workflow.spec.ts`).
- **Commit:** `ci(release): publish the audited tarball to npm (R5)`. **Depends on:** 1141.

### Task 1143: the image job (M)
- **Files.** `release.yml` (`image` job: the tarball into `docker/monitor/`; (1) `docker buildx build --platform
  linux/amd64 --load` with `VERSION` and `REVISION`, no attestations (a classic store cannot keep them); (2)
  `smoke-test.sh` (1134) and trivy on the loaded image, failing on a critical CVE; (3) unless `inputs.dry-run`, `docker
  buildx build --push --sbom=true --provenance=mode=max` from the same build cache, tags `0.1.0`, `0.1` and `latest`
  on `ghcr.io/balaji-buildx/stainlex-monitor`; (4) `cosign sign --yes` the digest that push reports).
- **Tests.** `it('loads, smoke-tests and scans before pushing')` (step order); `it('pushes with SBOM and provenance
  only in the push build')`; `it('pushes three tags: version, minor and latest')`; `it('signs the pushed digest with
  keyless cosign')`; `it('pushes and signs nothing in a dry run')`.
- **Commit:** `ci(release): build, check, push and sign the monitor image (R5)`. **Depends on:** 1134, 1142.

### Task 1144: the release assets and un-drafting (S)
- **Files.** `release.yml` (`github-release` job, `contents: write`, after `npm` and `image` succeed: `gh release
  upload v<version>` of the tarball and `SHA256SUMS` to the draft Release release-please created, then `gh release
  edit v<version> --draft=false` (R-15); under `dry-run` it uploads nothing and leaves the draft).
- **Tests.** `it('attaches the tarball and SHA256SUMS to the tag's draft release')`; `it('publishes the draft only
  after the npm and image jobs succeed')`; `it('leaves the release a draft in a dry run')`.
- **Commit:** `ci(release): attach the assets and publish the draft release last (R5)`. **Depends on:** 1143.

### Task 1145: release-please and the changelog (M)
- **Files.** `release-please-config.json`: one package `.` with `release-type: simple`, `package-name:
  @stainlex/cli`, `include-component-in-tag: false` (plain `v0.1.0`), `draft: true`, `force-tag-creation: true`
  (R-15), `bump-minor-pre-major: true` and no `bump-patch-for-minor-pre-major` (R-16: `feat` → minor, `fix` → patch),
  `extra-files: ["packages/core/src/constants/stainlex-version.constant.ts"]` (its `x-release-please-version`
  marker), `release-as: 0.1.0` until 0.1.0 ships (removed at 1180); `.release-please-manifest.json` (`{ ".": "0.0.0"
  }`); `version.txt` (`0.0.0`, see below); `.github/workflows/release-please.yml` (on push to `main`; `contents:
  write`, `pull-requests: write`; SHA-pinned); `CHANGELOG.md` is created by the first release PR, never by hand.
- **The version source.** `stainlexVersion` is the only version product code, the bundle and the manifest read.
  release-please's `simple` type also keeps `version.txt`, as its manifest keeps its own copy: both are release-please
  bookkeeping, written only by the release PR in the same commit as the constant, read by nothing else. The spec
  asserts all three agree, so drift fails `pnpm check`. If raw 13 shows `simple` can run without `version.txt`, the
  file and its assertion go.
- **Tests.** `tools/release-please-config.spec.ts`: `it('keeps version.txt, the manifest and stainlexVersion
  equal')`; `it('updates the one version constant through extra-files')`; `it('bumps the minor for a feat and the
  patch for a fix before 1.0')` (the config keys); `it('creates a draft release with a plain v tag')`; `it('pins the
  release-please action by SHA')`.
- **Commit:** `ci(release): release-please keeps the version and the changelog (R5)`. **Depends on:** 1101, 1140.
  R5's check is R8 1173: the dry run on the public repo (controller ruling 2026-12-13; a private fork cannot produce
  provenance).

## R6/R7. The fix, docs, names and trust (1150-1156)

### Task 1150: the `matchesSchema` line (R-14) (S)
- **Files.** `services/assertion-failure-text.function.ts` in `packages/monitor/src/` (create;
  `describeAssertionFailure(assertion: IMonitorAssertionResult): string`: `matchesSchema` → `<description>:
  <actual>`, any other → `<description>: expected <expected>, got <actual>`); used by
  `apps/cli/src/services/monitor-run-reporter.service.ts`, `monitor-explain.service.ts` (both sites) and
  `junit-report.service.ts` (its private `describeAssertion` removed); `html-run-report.service.ts` gains the same
  branch with its escaping (D-12).
- **Tests.** `it('prints a failed matchesSchema as its schema error alone')` (`cli-program.monitor-run.spec.ts`; the
  line is `  • matchesSchema: at /total: expected number, got "84.00"`); `it('summarises a failed matchesSchema
  without expected matchesSchema')` (`monitor-explain.service.spec.ts`); `it('shows a failed matchesSchema as its
  schema error in the HTML report')` (`html-run-report.service.spec.ts`); the JUnit and Slack specs unchanged.
- **Commit:** `fix(monitor): print a failed matchesSchema as its schema error (R6)`. **Depends on:** —.

### Task 1151: the repository docs (M)
- **Files.** `README.md` ("not published to npm yet" → `npm i -g @stainlex/cli` / `npx @stainlex/cli`; a Docker
  section with `ghcr.io/balaji-buildx/stainlex-monitor:0.1.0`; the "phase 2 complete" badge → the npm version badge;
  `node .../apps/cli/dist/main.js` examples → `stainlex`); `docs/agents/monitor.md`, `monitor-serverless.md`,
  `monitor-off-production-cloud.md`, `monitor-steps.md` and `wiki/04-migration/runscope-migration-guide.md` (every
  `pnpm seed:deno` and "until the release bundles them (task 992)" → `stainlex monitor setup`; the image instead of
  `docker build`).
- **Tests.** `test/e2e/monitor-agent-guide.e2e.spec.ts` and `monitor-off-production-cloud.e2e.spec.ts` updated in
  their quoted lines and green; `it('names no build-from-source install in the README')` (`tools/readme.spec.ts`,
  create).
- **Commit:** `docs: install from npm and run the published image (R6)`. **Depends on:** 1115, 1133.

### Task 1152: the workflow templates (S)
- **Files.** `packages/monitor/templates/github-monitor-workflow.yml`, `gitlab-monitor-ci.yml` (the "task 992"
  comments go; scripted checks: a `npx --yes @stainlex/cli@<version> monitor setup` step);
  `services/monitor-workflow-template.spec.ts`; the M13 init specs' expected output.
- **Tests.** `it('sets up Deno in the workflow before running scripted checks')`; `it('names no task number in a
  template')`; `it('writes the same bytes on two runs')`.
- **Commit:** `feat(monitor): the CI templates set up Deno with monitor setup (R6)`. **Depends on:** 1115.

### Task 1153: release names to confirm (S)
- **Files.** `wiki/07-implementation/release-0.1-names-to-confirm-v1.md` (create; the M13 names page's form): `monitor
  setup`, `--platform`, `STAINLEX_CACHE_DIR`, `STAINLEX_DENO_RELEASE_URL`, the four `Monitor/Deno*` codes,
  `daemon-health.json` and its fields, `stainlexVersion`, `pnpm pack:cli`, the image name; plus a list of the open
  user-facing rows of the [M13](../phase-3/m13-monitor-names-to-confirm-v1.md) and
  [M16](../phase-3/m16-serverless-runners-names-to-confirm-v1.md) pages (R6.3); the folder index row (controller).
- **Commit:** `docs(wiki): release 0.1 names to confirm (R6)`. **Depends on:** —.

### Task 1154: apply the names ruling (size after the ruling)
- **Files.** Each user-facing rename the maintainer rules on 1153's page, with its specs, templates and docs; the
  three names pages marked "decided".
- **Tests.** Each renamed name's existing specs, updated; `pnpm harness`; the determinism compare.
- **Commit:** `refactor(monitor): the public names as ruled before 0.1.0 (R6)`. **Depends on:** the ruling.
- **Ruled 2026-12-14.** The ruling kept every name, so 1154 was docs only (`docs(wiki): the release 0.1 names as ruled (R6)`); the internal renames were deferred until after 0.1.0.
- **Sizing.** Unsized until 1153 is ruled; the controller re-sizes it and splits it per package before dispatch.

### Task 1155: `SECURITY.md` and verifying a release (S)
- **Files.** `SECURITY.md` (create; D-16's channel, supported versions `0.1.x`, what to report, no bounty);
  `README.md` and `apps/cli/README.md` (a "Verify a release" section: `npm audit signatures`, `cosign verify
  ghcr.io/balaji-buildx/stainlex-monitor:<version>` with the identity raw 13 gives, `sha256sum -c SHA256SUMS`).
- **Tests.** `it('links SECURITY.md from both READMEs')` (`tools/readme.spec.ts`, extended).
- **Commit:** `docs: the security policy and how to verify a release (R7)`. **Depends on:** 1140, 1151.

### Task 1156: the release gate (S)
- **Do.** The full gate (`pnpm check`, `pnpm test` at `--maxWorkers=2`, `pnpm typecheck`, lint), the determinism
  compare against `main` `67372afc`, `release-tarball.e2e.spec.ts` on Windows, `pnpm pack:cli` with its checks,
  `python tools/verify-wiki.py`, `python tools/generate-exports.py`; dated notes on F42 and F48 that release 0.1 is
  built, pending R8; task 992's row on the [M13 tasks 3](../phase-3/m13-monitor-plan-tasks-3-v1.md) page noted as
  carried by this plan.
- **Commit:** `chore(release): the release 0.1 gate (R6)`. **Depends on:** every repository task.
