---
title: Release 0.1 tasks 3 (v1): the workflow (1140-1145), docs and trust (1150-1156), the website lane (1160-1164), the launch runbook (1170-1179)
version: 1
status: draft awaiting the maintainer's rulings on "Decisions for the maintainer" (2026-12-13)
milestone: release 0.1
---

# Release 0.1 tasks 3

Stages R5 to R8 of the [release 0.1 plan](release-0.1-plan-v1.md), the website lane and the acceptance coverage table.
The global constraints, the review focus and the decisions D-1 to D-17 are on [tasks 1](release-0.1-tasks-v1.md);
R2 to R4 are on [tasks 2](release-0.1-tasks-2-v1.md). Stainlex is the open-source SDK generator with the full
functionality of Stainless and native `stainless.yml` migration.

## R5. Release workflow and changelog (1140-1145)

### Task 1140: spike, release tooling facts, raw 13 (S)
- **Question.** What do the tools' own docs say about: npm trusted publishing (the npm CLI version it needs, the
  `id-token: write` permission, whether a package must exist first, whether `--provenance` works outside CI, the
  "disallow tokens" setting); `docker buildx` `--provenance` and `--sbom`; GHCR pushes with `GITHUB_TOKEN`; keyless
  `cosign sign` and `cosign verify --certificate-identity-regexp --certificate-oidc-issuer`; release-please's
  `simple` type, `extra-files` with the `x-release-please-version` marker, `release-as`, `bump-minor-pre-major`,
  `bump-patch-for-minor-pre-major`, and when it creates the tag and the GitHub Release; trivy's exit-code flags?
- **Do.** Only with D-14's approval: read-only fetches of those pages, each URL with its retrieval date, paraphrased.
  Without approval: record "not run"; the workflow files then carry UNCONFIRMED comments.
- **Pass.** Each item cites a source or stays UNCONFIRMED with the reason. D-13 is confirmed or reopened.
- **Files.** `wiki/99-method/raw/13-release-tooling-facts.md` (create; immutable once committed); the
  `99-method/index.md` row (controller). **Commit:** `docs(wiki): raw 13, release tooling facts (R5)`.
- **Depends on:** D-14. **Produces:** the sources 1141-1145 and the R8 runbook cite.

### Task 1141: `release.yml`, gate and build (M)
- **Files.** `.github/workflows/ci.yml` (gains `workflow_call`); `.github/workflows/release.yml` (create):
  `workflow_dispatch` inputs `version` (must equal `stainlexVersion` at the ref) and `dry-run` (boolean, default
  `true`); runs only on a `v*` tag ref (D-15); `gate` calls `ci.yml` (which now includes the `release-tarball` shard);
  `build` (`contents: read`, `persist-credentials: false`) runs `pnpm pack:cli` once, writes `SHA256SUMS`, uploads both
  as one artefact; every action pinned by SHA (constraint); `tools/release-workflow.spec.ts` (parses the YAML, on
  `tools/ci-e2e-shards.spec.ts`'s pattern; its interfaces in `tools/interfaces/ci-workflow.interface.ts`).
- **Tests.** `it('pins every action by a full commit SHA')`; `it('keeps credentials out of every checkout')`; `it('gives
  each job only the permissions it needs')` (gate and build `contents: read`; npm `id-token: write`; image `packages:
  write`, `id-token: write`; release `contents: write`); `it('packs the tarball once and hands the same file to every
  later job')` (no `pnpm install` after `build`); `it('runs the full CI before building')`; `it('refuses a version that
  differs from stainlexVersion')`.
- **Commit:** `ci(release): the release workflow's gate and build (R5)`. **Depends on:** 1107, 1123.

### Task 1142: the npm job (M)
- **Files.** `release.yml` (`npm` job: downloads the artefact, verifies `SHA256SUMS`, runs
  `tools/release/publish-cli-npm.sh <tarball>`); `tools/release/publish-cli-npm.sh` (create): F39's rules from
  `packages/release/src/constants/npm-publish.constant.ts` (`npm@11.6.2`; a version already on the registry is not
  published again; tracing off around any token): when the package does not exist and no `NPM_TOKEN` is set, stop with
  "first publish: see the R8 runbook, task 1174"; otherwise `npm publish <tarball> --provenance --access public`
  (`--dry-run` under `dry-run`).
- **Tests.** `tools/release-publish.spec.ts`, the script run with bash against `test/support/fake-npm-registry.mts`:
  `it('publishes the given tarball with provenance and public access')`; `it('skips a version already on the
  registry')`; `it('stops at the first-publish step when the package does not exist and no token is set')`;
  `it('publishes nothing in a dry run')`; `it('never prints the token')`.
- **Commit:** `ci(release): publish the audited tarball to npm (R5)`. **Depends on:** 1141.

### Task 1143: the image job (M)
- **Files.** `release.yml` (`image` job: the tarball into `docker/monitor/`; `docker buildx build --platform
  linux/amd64 --provenance=mode=max --sbom=true` with `VERSION` and `REVISION`; `smoke-test.sh` (1134); trivy on the
  image, failing on a critical CVE; then push `0.1.0`, `0.1` and `latest` to `ghcr.io/balaji-buildx/stainlex-monitor`
  and `cosign sign --yes` the pushed digest; under `dry-run` no push and no signature).
- **Tests.** `it('builds, smoke-tests and scans before pushing')` (step order); `it('pushes three tags: version,
  minor and latest')`; `it('signs the pushed digest with keyless cosign')`; `it('pushes nothing in a dry run')`.
- **Commit:** `ci(release): build, check, push and sign the monitor image (R5)`. **Depends on:** 1134, 1142.

### Task 1144: the release assets job (S)
- **Files.** `release.yml` (`github-release` job, `contents: write`: `gh release upload v<version>` of the tarball and
  `SHA256SUMS` to the Release release-please created (D-15); after `npm` and `image`; skipped under `dry-run`).
- **Tests.** `it('attaches the tarball and SHA256SUMS to the tag's release')`; `it('runs after the npm and image
  jobs')`.
- **Commit:** `ci(release): attach the tarball and SHA256SUMS to the release (R5)`. **Depends on:** 1143.

### Task 1145: release-please and the changelog (M)
- **Files.** `release-please-config.json`, `.release-please-manifest.json` (`{ ".": "0.0.0" }`) per D-5 and raw 13
  (`simple`, `package-name: @stainlex/cli`, `extra-files: ["packages/core/src/constants/stainlex-version.constant.ts"]`,
  `bump-minor-pre-major`, `bump-patch-for-minor-pre-major`, `release-as: 0.1.0` for the first PR only);
  `.github/workflows/release-please.yml` (on push to `main`; `contents: write`, `pull-requests: write`; SHA-pinned);
  `CHANGELOG.md` is created by the first release PR, never by hand.
- **Tests.** `tools/release-please-config.spec.ts`: `it('keeps the manifest version equal to stainlexVersion')`;
  `it('updates the one version constant')`; `it('bumps the minor version only for a breaking change before 1.0')`
  (the config keys); `it('pins the release-please action by SHA')`.
- **Commit:** `ci(release): release-please keeps the version and the changelog (R5)`. **Depends on:** 1101, 1140.
  R5's check: one run of `release.yml` with `dry-run: true` on a `v0.1.0-rc.1` tag of a fork passes every job and
  publishes nothing (recorded by the controller).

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
  their quoted lines and green; `it('names no build-from-source install in the README')` (`tools/readme.spec.ts`).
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
  user-facing rows of the [M13](phase-3/m13-monitor-names-to-confirm-v1.md) and
  [M16](phase-3/m16-serverless-runners-names-to-confirm-v1.md) pages (R6.3); the folder index row (controller).
- **Commit:** `docs(wiki): release 0.1 names to confirm (R6)`. **Depends on:** —.

### Task 1154: apply the names ruling (M)
- **Files.** Each user-facing rename the maintainer rules on 1153's page, with its specs, templates and docs; the
  three names pages marked "decided".
- **Tests.** Each renamed name's existing specs, updated; `pnpm harness`; the determinism compare.
- **Commit:** `refactor(monitor): the public names as ruled before 0.1.0 (R6)`. **Depends on:** the ruling.

### Task 1155: `SECURITY.md` and verifying a release (S)
- **Files.** `SECURITY.md` (create; D-16's channel, supported versions `0.1.x`, what to report, no bounty);
  `README.md` and `apps/cli/README.md` (a "Verify a release" section: `npm audit signatures`, `cosign verify
  ghcr.io/balaji-buildx/stainlex-monitor:<version>` with the identity raw 13 gives, `sha256sum -c SHA256SUMS`).
- **Tests.** `it('links SECURITY.md from both READMEs')` (`tools/readme.spec.ts`).
- **Commit:** `docs: the security policy and how to verify a release (R7)`. **Depends on:** 1140, 1151.

### Task 1156: the release gate (S)
- **Do.** The full gate (`pnpm check`, `pnpm test` at `--maxWorkers=2`, `pnpm typecheck`, lint), the determinism
  compare against `main` `67372afc`, `release-tarball.e2e.spec.ts` on Windows, `pnpm pack:cli` with its checks,
  `python tools/verify-wiki.py`, `python tools/generate-exports.py`; dated notes on F42 and F48 that release 0.1 is
  built, pending R8; task 992's row on the [M13 tasks 3](phase-3/m13-monitor-plan-tasks-3-v1.md) page noted as
  carried by this plan.
- **Commit:** `chore(release): the release 0.1 gate (R6)`. **Depends on:** every repository task.

## Website lane (1160-1164)

In `C:/AtoaWorkspace/stainlex/website`, on a branch from its `origin/main`; its own conventions, `pnpm test` (vitest
over `data/*.test.ts`) and `pnpm generate`. Merged and deployed only at R8 1178, after 0.1.0 is on npm.

### Task 1160: install copy from npm (M)
- **Files.** `config/site.ts` (one `INSTALL_COMMAND`, `npm i -g @stainlex/cli`, replacing the three
  `INSTALL_FROM_SOURCE` constants of `data/docs.ts`, `data/growth.ts` and `data/migration.ts`); every "not on npm"
  line: `app/components/growth/GrowthCta.vue`, `app/pages/docs/index.vue`,
  `app/pages/generate-[lang]-sdk-from-openapi.vue`, `app/pages/migrate-from-stainless.vue`,
  `app/pages/stainless-alternative.vue` (its FAQ), `app/pages/best-sdk-generator.vue`, `app/pages/pricing.vue`;
  `content/blog/migrate-stainless-sdk-adopt-walkthrough.md` and `stainless-shut-down-migration-options.md` (the `git
  clone` steps).
- **Tests.** `data/install-copy.test.ts`: `it('says "not on npm" nowhere in app, content or data')`; `it('declares
  the install command once')`.
- **Commit:** `feat(site): install stainlex from npm (R6)`. **Depends on:** —.

### Task 1161: the six open-source logos (R-14) (M)
- **Do.** For Hurl, Gatus, Step CI, openstatus, OpenAPI Generator and Hey API: find the logo in the project's own
  repository, read that repository's licence and any trademark or logo note, and use the file only if they cover it;
  otherwise the tool keeps its name alone and the reason is recorded.
- **Files.** `public/logos/<tool>.svg` (unchanged files); `types/ui.ts` (`TechLogoId` gains the six);
  `data/tech-logos.ts` (`ITechLogoImage` entries and their sources in the header); `data/monitor-competitors.ts`
  (`logo` on `gatus`, `step-ci`, `hurl`, `openstatus`); `data/competitors.ts` (`openapi-generator`, `hey-api`;
  `cloudflare-forge` keeps `logo: 'cloudflare'`); `THIRD_PARTY_NOTICES.md` (one section per logo: source URL and
  commit, licence, retrieval date).
- **Tests.** `it('gives every compared open-source tool a logo or a recorded reason')`; `it('records a notice for
  every repo-hosted logo')`; `it('keeps the Cloudflare company logo on Cloudflare Forge')`.
- **Commit:** `feat(compare): the open-source tools' own logos (R6)`. **Depends on:** —.

### Task 1162: the run log from a real run (R-14) (S)
- **Files.** `data/monitor-run-example.ts`, `content/blog/api-schema-drift.md` (each quoted CLI, explain, JUnit and
  JSON line regenerated from a run of the fixed CLI; how it was produced in the file's header comment).
- **Tests.** `it('quotes no "expected matchesSchema" line')`.
- **Commit:** `fix(site): the run log from a real run of the fixed CLI (R6)`. **Depends on:** 1150.

### Task 1163: pinned workflow examples (S)
- **Files.** `config/site.ts` (`STAINLEX_VERSION = '0.1.0'`, the one copy); `data/monitor-solutions/gitlab-ci.ts`,
  `github-actions.ts` and `content/docs/stainlex-monitor.md` (the workflow examples as `monitor init` writes them, with
  `npx --yes @stainlex/cli@${STAINLEX_VERSION}`); the quick start keeps unpinned `npx @stainlex/cli` (R6.2).
- **Tests.** `it('pins the CLI version in every workflow example')` (`data/monitor-solutions/monitor-solutions.test.ts`).
- **Commit:** `feat(site): workflow examples pin the released CLI (R6)`. **Depends on:** —.

### Task 1164: the Runscope claims at launch (S)
- **Files.** `data/monitor-competitors.ts` (stainlex's `runscopeImport` cell, true once 0.1.0 includes the
  importer); the import figure only if re-measured on the released CLI, with the date; `docs/launch-checklist.md` (the
  "Blog post M1 gate" and "Runscope import figure" items ticked with the run); `content/blog/runscope.md` in the deploy.
- **Tests.** The existing `monitor-competitors.test.ts`; `it('dates the import figure to a released-CLI run')`.
- **Commit:** `feat(site): lift the Runscope gate for the released importer (R6)`. **Depends on:** R8 1173.

## R8. Launch runbook (maintainer, with the controller)

- [ ] **1170 Pre-flight.** 1156 green and the release branch merged to `main`; R0.1's search result recorded (D140);
  the names ruled (1154); the website lane's PR open, not merged.
- [ ] **1171 Public.** Make `balaji-buildx/stainlex` public; enable private vulnerability reporting (D-16); check the
  manifest's `repository` and the README links resolve.
- [ ] **1172 The release PR.** Merge the release-please PR for `0.1.0`: it bumps `stainlexVersion`, writes
  `CHANGELOG.md`, tags `v0.1.0` and creates the Release (D-15).
- [ ] **1173 Dry run.** Run `release.yml` on `v0.1.0` with `version: 0.1.0`, `dry-run: true`; every job passes.
- [ ] **1174 First publish (D-13).** Create a granular npm token (publish to `@stainlex/cli` only, one-day expiry),
  store it as the repository secret `NPM_TOKEN`; run `release.yml` with `dry-run: false`. The npm job publishes the
  build job's tarball with provenance. If raw 13 shows a by-hand publish can carry provenance, the R-roadmap's manual
  path applies instead: download the build artefact, `sha256sum -c SHA256SUMS`, then `npm publish
  stainlex-cli-0.1.0.tgz --provenance --access public` from the logged-in npm.
- [ ] **1175 Trusted publisher.** On npmjs.com, `@stainlex/cli` → Settings → Trusted publisher: GitHub Actions,
  `balaji-buildx/stainlex`, workflow `release.yml`; then delete the `NPM_TOKEN` secret, revoke the token and set
  publishing access to disallow tokens (per raw 13).
- [ ] **1176 Image and assets.** Re-run `release.yml` (`dry-run: false`): the npm job skips the existing version; the
  image and release-assets jobs run.
- [ ] **1177 Verify.** `npx @stainlex/cli --version` prints `0.1.0` on Windows, macOS (by hand, R-11) and Linux;
  `npx @stainlex/cli monitor setup` then a scripted check; `docker run ghcr.io/balaji-buildx/stainlex-monitor:0.1.0`
  becomes healthy; `npm audit signatures` in a scratch project shows provenance; `cosign verify` with raw 13's
  identity; `sha256sum -c SHA256SUMS` against the Release.
- [ ] **1178 Website.** Run 1164, merge the website lane, apply any pending D1 migration (`npx wrangler d1 migrations
  apply stainlex-waitlist --remote`), deploy, and check the install pages.
- [ ] **1179 Record.** A D-entry that 0.1.0 is released, closing task 992; dated notes on F42 and F48; the roadmap's
  "Roadmap after 0.1" row for 0.1.x drops the `matchesSchema` item, which 0.1.0 fixed (1150).

---

## Acceptance coverage

| Roadmap stage, check or decision | Tasks |
|---|---|
| R0 prerequisites (name, public repo, npm org, GHCR) | R0.1-R0.5, 1171 |
| R1.1 the bundle; R1.2 assets (D-1); R1.3 writable state | 1103, 1104; 1102 |
| R1.4 one version source | 1101, 1145 |
| R1.5 pinned runtime dependencies (D-3, D-4); Prism spike | 1105; 1100, 1106 |
| R1.6 package metadata (D-2); R1.7 npm README | 1105; 1108 |
| R1 check: `npm pack` under budget, no src/specs/cache/secrets; `npm publish --dry-run` | 1107 |
| R2 setup: pinned data, platforms, libraries, hashes, cache, overrides, hints, P8 | 1111-1115 |
| R2 check: clean machine setup + scripted check; tampered download | 1123, 1114, 1115 |
| R3.1-R3.5 the tarball spec; Windows and Linux; byte-identity | 1120-1123 |
| R4.1-R4.5 image stages, runtime settings, amd64, templates, tags | 1132, 1133, 1143 |
| R4 check: builds from tarball, scripted check offline, non-root, under 600 MB, no critical CVE | 1132, 1134, 1143 |
| R5.1-R5.5 gate, build, npm, image, release; changelog | 1141-1145 |
| R5 check: dry run publishes nothing | 1141, 1142, 1143, 1145 |
| R6.1 repo docs; R6.2 website; R6.3 names | 1151, 1152; 1160-1164; 1153, 1154 |
| R6.4 the CLI fix; R6.5 the logos | 1150, 1162; 1161 |
| R7 provenance, SBOM, cosign, `SHA256SUMS`, `SECURITY.md`, tarball guard and secret scan | 1142, 1143, 1144, 1155, 1107 |
| R8 launch steps 1-7 | 1170-1179 |
| R-1 one bundled package | 1103-1107 |
| R-2 `monitor setup`, image preinstalled | 1110-1115, 1132 |
| R-3 `0.1.0` on `latest`; minor bump for breaking pre-1.0 | 1145, 1172 |
| R-4 GHCR image name | 1133, 1143 |
| R-5 no obfuscation (readable bundle; trust from R7) | 1104 (no minify), R7 row |
| R-6 npm orgs | R0.3 |
| R-7 the name final, trademark search | R0.1, 1170 |
| R-8 Prism bundled or the guard | 1100, 1106 |
| R-9 release-please and `CHANGELOG.md` | 1145, 1172 |
| R-10 supply-chain signing | 1142, 1143, 1144, 1174 |
| R-11 Linux CI, Windows pre-push, macOS by hand | 1123, 1156, 1177 |
| R-12 amd64 only | 1132, 1143 |
| R-13 healthcheck on freshness | 1130, 1131, 1132 |
| R-14 the `matchesSchema` line; the six logos, Cloudflare kept | 1150, 1162; 1161 |

**Consistency.** No "TBD". Every tool behaviour a brief relies on cites raw 13 or is UNCONFIRMED in its file. A ruling
against a D-recommendation changes the named briefs before dispatch: D-1 1103-1104; D-2 1104-1107; D-3 and D-4 1105;
D-5 1101, 1145; D-6 1102, 1113; D-7 1114, 1123; D-8 one task after 1115; D-9 1130-1132; D-10 1107; D-11 1132-1133;
D-12 1150; D-13 1142, 1174-1175; D-14 1110, 1140; D-15 1141, 1144; D-16 1155; D-17 1107.
