---
title: Release 0.1 tasks 2 (v1): monitor setup (1110-1115), the tarball spec (1120-1123), the image (1130-1134)
version: 1
status: draft awaiting the maintainer's rulings on "Decisions for the maintainer" (2026-12-13)
milestone: release 0.1
---

# Release 0.1 tasks 2

Stages R2, R3 and R4 of the [release 0.1 plan](release-0.1-plan-v1.md). The global constraints, the review focus and
the decisions D-1 to D-17 are on [tasks 1](release-0.1-tasks-v1.md) and bind every task here; R5 onwards are on
[tasks 3](release-0.1-tasks-3-v1.md). Stainlex is the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration. Paths are under `packages/monitor/src/` unless they say otherwise.

## R2. `stainlex monitor setup` (1110-1115)

### Task 1110: spike, Deno setup facts (S)
- **Question.** (a) Does `deno cache --no-config --lock=deno.lock` for the four `npm:` libraries honour
  `NPM_CONFIG_REGISTRY`, and which packuments and tarballs (the libraries' dependency closure) does it request? (b)
  Which hosts does the pinned Deno release URL redirect through (for `NodeHttpRequester`'s `allowedHosts`)? (c) Can a
  `NodeScriptedServer` serving those packuments and the real tarballs stand in for the registry?
- **Do.** Only with D-14's approval: one `curl -sIL` of the pinned linux-x64 asset URL; `deno cache` against a local
  logging registry proxy under `.cache/spike-1110/` (never committed). Without approval: record "not run" and stop.
- **Pass.** (a) and (c) yes, with the request list; (b) the host list.
- **Fallback.** If `deno cache` ignores the variable, 1114 writes a `.npmrc` with `registry=` into the scratch
  directory it runs in; if (c) fails, 1123's setup case serves only the Deno zip and runs `deno cache` against the
  seeded tarball cache of 1120.
- **Files.** A dated note on [F48](../02-spec/f48-stainlex-monitor.md). **Commit:** `docs(wiki): Deno setup downloads,
  observed (R2)`. **Depends on:** D-14. **Produces:** the host list and request list for 1114, 1120, 1123.

### Task 1111: the Deno pins move into the product (S)
- **Files.** `constants/deno-pins.constant.ts` (create; `denoPins: IDenoPins`, the content of `tools/seeds/deno.json`
  verbatim); `interfaces/i-deno-pins.ts`, `i-deno-platform-pin.ts`, `i-deno-library-pin.ts`;
  `packages/monitor/src/index.ts` (export); `tools/seed-deno.mjs` (`loadDenoPins` imports the constant);
  `tools/seeds/deno.json` deleted; `docker/monitor/Dockerfile` and `tools/monitor-docker.spec.ts` (the deno stage
  reads the constant with `node --input-type=module`, until 1132 replaces the stage).
- **Behaviour.** One copy of the pins; the CI seed key (`computeDenoCacheKey`) is unchanged for the same values.
- **Tests.** `it('computes the same seed key from the constant')` (`tools/seed-offline-caches.spec.ts`); the docker
  spec's "takes the Deno version from the pins" case.
- **Commit:** `refactor(monitor): the Deno pins as one product constant (R2)`. **Depends on:** —.

### Task 1112: the setup diagnostics (S)
- **Files.** `wiki/02-spec/f04-diagnostics.md`: a dated addition of four rows, "Specified on" F48, Error:
  `Monitor/DenoPlatformUnsupported` (no pinned build for this OS and architecture), `Monitor/DenoDownloadMismatch` (a
  download's sha256 differs from the pin), `Monitor/DenoLibraryMismatch` (a library's locked integrity differs),
  `Monitor/DenoSetupFailed` (a download or `deno cache` failed; names the URL or the exit); the catalogue regenerated
  by `node tools/generate-diagnostic-catalogue.mjs`. Names to confirm (1153).
- **Tests.** `node tools/generate-diagnostic-catalogue.mjs --check`; `it('catalogues Monitor/DenoDownloadMismatch at
  Error, owner F48')`; `python tools/verify-wiki.py`.
- **Commit:** `feat(diagnostics): the monitor setup diagnostics (R2)`. **Depends on:** —. **Produces:** the four codes.

### Task 1113: Deno found in the cache (M)
- **Files.** `packages/core/src/services/env.service.ts` (`resolveDenoDirectory`: `STAINLEX_DENO_DIR`, else
  `join(resolveCacheDirectory(), 'deno-dir')`); `packages/core/src/services/toolchain.service.ts` (Deno:
  `STAINLEX_TOOLCHAIN_DENO`, then `<cache>/deno/<denoPins.version>/deno[.exe]` when it exists, then `PATH`);
  `packages/core/src/constants/external-toolchains.constant.ts`, `constants/script-sandbox.constant.ts`,
  `services/monitor-bundle-refusal.service.ts` (every `pnpm seed:deno` hint becomes "run `stainlex monitor setup`");
  `constants/deno-setup.constant.ts` (`denoCacheLayout`: the `deno/<version>` and `deno-dir` names, one copy).
- **Behaviour.** With no variable set, `monitor run`, `daemon` and `bundle` use what setup wrote; both variables still
  win.
- **Tests.** `it('defaults the Deno directory to the cache')` (replaces `defaults STAINLEX_DENO_DIR to
  .cache/deno-dir`); `it('resolves deno from the setup cache before PATH')`, `it('resolves deno from
  STAINLEX_TOOLCHAIN_DENO before the setup cache')` (`toolchain.service.spec.ts`); `it('names stainlex monitor setup
  when Deno is missing')`.
- **Commit:** `feat(core): find the Deno that monitor setup wrote (R2)`. **Depends on:** 1102, 1111.

### Task 1114: the setup service (M)
- **Files.** `services/deno-setup.service.ts` (`DenoSetupService.setUp(request: IDenoSetupRequest, signal:
  AbortSignal): Promise<IDenoSetupOutcome>`); `interfaces/i-deno-setup-request.ts` (`platform`, `arch`,
  `cacheDirectory`, `releaseUrl`, `npmRegistry: string | null`), `i-deno-setup-outcome.ts` (`fetchedUrls`,
  `denoPath`, `denoDirectory`, `isAlreadySetUp`, `diagnostics`); `services/deno-archive.function.ts`
  (`extractDenoExecutable(archive: Uint8Array): Uint8Array`, moved from `tools/seed-deno.mjs`, which imports it);
  `services/deno-library-integrity.function.ts` (`findLibraryMismatches(lockText: string, libraries: readonly
  IDenoLibraryPin[]): readonly string[]`, moved likewise); the module parts and core's wiring (`NodeHttpRequester` with
  1110's `allowedHosts`, core's `IProcessRunner`, `EnvService`).
- **Behaviour.** Picks the pin for the platform or raises `DenoPlatformUnsupported`; downloads through `IHttpRequester`
  and refuses a sha256 mismatch before writing anything; extracts into a temp directory beside the target and renames;
  runs `deno cache` (with `NPM_CONFIG_REGISTRY` when set, D-7) into a fresh DENO_DIR; checks the lock; writes the
  `.seed-key` marker last, so a failure never leaves a trusted cache. A matching marker means no request at all.
- **Tests.** `services/deno-setup.service.spec.ts` (fake pins and archive from a `NodeScriptedServer`, a fake
  `IProcessRunner`): `it('refuses a download whose sha256 differs and writes no marker')`; `it('fetches nothing when
  Deno is already set up')`; `it('refuses linux-arm64 with DenoPlatformUnsupported')`; `it('raises DenoLibraryMismatch
  when a locked integrity differs')`; `it('passes NPM_CONFIG_REGISTRY to deno cache')`; `it('lists every URL before
  fetching it')`; `tools/seed-offline-caches.spec.ts` unchanged.
- **Commit:** `feat(monitor): download and check the pinned Deno and script libraries (R2)`. **Depends on:** 1110,
  1112, 1113. **Produces:** `DenoSetupService`; `IMonitorCore.setUpDeno` for 1115.

### Task 1115: the `monitor setup` command (M)
- **Files.** `apps/cli/src/services/monitor-setup-command.service.ts`, `interfaces/i-monitor-setup-command-options.ts`
  (none but the globals; `--platform` only if D-8 is approved, as its own S task); `monitor-command.service.ts`
  (registers it; its "eight subcommands" JSDoc corrected); `apps/cli/src/services/monitor-reporter.service.ts` (`fetching <url>` before each
  download, then the cache paths, or `already set up at <path>`); `--format json` per F42.
- **Behaviour.** Exit 0 on success or already set up, 1 on a diagnostic, 3 on an internal fault. The only command
  that uses the network (P8).
- **Tests.** `apps/cli/src/services/cli-program.monitor-setup.spec.ts`: `it('prints each URL before fetching it and
  the cache it wrote')`; `it('exits 0 and fetches nothing when already set up')`; `it('exits 1 with
  Monitor/DenoDownloadMismatch on a tampered download')`; `it('reports JSON under --format json')`.
- **Commit:** `feat(cli): stainlex monitor setup (R2)`. **Depends on:** 1114. **Produces:** the command R3, R4 and the
  docs use.

## R3. Install tests from the tarball (1120-1123)

### Task 1120: the offline install seed (S)
- **Files.** `tools/seed-release-install.mjs` (create, uses the network; `pnpm seed:release-install`): packs the CLI
  (`packCli`), then `npm install --cache .cache/npm-release` of the tarball into a throwaway directory, so its whole
  dependency tree is in that npm cache; keeps the pinned Deno zip as `.cache/deno-archive/<asset>` and, per 1110, the
  library packuments and tarballs under `.cache/deno-registry/`; records the key (the shrinkwrap's integrity list,
  the pins) through `tools/lib/seed-cache.mjs`; `tools/seed-release-install.d.mts`; root `package.json`.
- **Tests.** `tools/seed-release-install.spec.ts`: `it('keys the seed on the shrinkwrap and the Deno pins')`;
  `it('names pnpm seed:release-install when the seed is missing')`.
- **Commit:** `build(release): an offline seed for the tarball install test (R3)`. **Depends on:** 1107, 1110.

### Task 1121: `hash-build-output.mjs --cli` (S)
- **Files.** `tools/hash-build-output.mjs` (`--cli <path>`, default `apps/cli/dist/main.js`; the bin is run with
  `node`).
- **Tests.** `it('builds the fixtures with the CLI it is given')` (`test/support/determinism-checks.spec.ts`).
- **Commit:** `test(determinism): hash the output of any stainlex CLI (R3)`. **Depends on:** —.

### Task 1122: `release-tarball.e2e.spec.ts`, install and build (M)
- **Files.** `test/e2e/release-tarball.e2e.spec.ts` (create); `test/e2e/release-tarball-support.ts` (`packCli` once
  per suite; an empty project under `resolveSuiteScratchRoot('release-tarball')`, outside the repository; `npm
  install --offline --cache <seed> <tarball>` with `npm`, never pnpm; `NODE_PATH` unset; `STAINLEX_CACHE_DIR` in
  scratch).
- **Tests.** `it('installs the tarball with npm into an empty project, offline')`; `it('prints the release version')`
  (`--version` equals `stainlexVersion`); `it('builds the TypeScript fixture byte-identical to the repository build')`
  (1121's manifest from the installed bin against the repository build's, `compare-determinism.mjs` exit 0);
  `it('runs the TypeScript checks with the installed tsc and jest')`.
- **Commit:** `test(release): install the packed CLI with npm and build from it (R3)`. **Depends on:** 1120, 1121.

### Task 1123: `release-tarball.e2e.spec.ts`, the monitor family (M)
- **Files.** `test/e2e/release-tarball.e2e.spec.ts` (the monitor cases); `.github/workflows/ci.yml` (an e2e shard
  `release-tarball`, restoring the Deno and release-install seeds as `build-and-unit` restores the Deno seed);
  `tools/ci-e2e-shards.spec.ts` passes unchanged.
- **Tests.** `it('imports a Runscope export, generates checks and runs them against the scripted server')`
  (`auth-chain-bucket` and its `scripted-server.json`); `it('writes a GitHub workflow and an aws-lambda bundle')`;
  `it('sets up Deno from a local server and runs a scripted check')` (`STAINLEX_DENO_RELEASE_URL` and
  `NPM_CONFIG_REGISTRY` at loopback servers of the seeded zip and registry; `scripted-bucket`); `it('refuses a tampered
  Deno archive with Monitor/DenoDownloadMismatch')`; `it('makes no request outside loopback')` (the servers' logs).
- **Commit:** `test(release): run every monitor command family from the installed CLI (R3)`. **Depends on:** 1115,
  1122. R3's check: green on Windows (pre-push) and Linux (the shard).

## R4. The monitor image (1130-1134)

### Task 1130: the daemon health file (M)
- **Files.** `services/daemon-health.service.ts` (`DaemonHealthService.record(statePath: string, health:
  IDaemonHealth): Promise<void>`, tmp-and-rename beside the state; `resolveStaleAfter(now: Date, schedules:
  readonly ILoadedSchedule[], runWorstCaseMs: number): Date`); `interfaces/i-daemon-health.ts` (`writtenAt`,
  `staleAfter`, ISO strings); `constants/daemon-health.constant.ts` (`daemonHealthFileName =
  'daemon-health.json'`, `daemonHealthCeilingMs = 300_000`); `monitor-daemon.service.ts` (records each pass and before
  each run, through the service so the file stays under 300 counted lines); the module parts.
- **Behaviour.** D-9. Written through the clock port; never read by the daemon; a write failure is reported through
  the listener and the daemon goes on.
- **Tests.** `it('sets staleAfter to twice the shortest schedule, at most five minutes')`; `it('extends staleAfter by
  the run's worst case before a run')`; `it('records health on a pass with nothing due')`
  (`monitor-daemon.service.spec.ts`); `it('keeps running when the health file cannot be written')`.
- **Commit:** `feat(monitor): the daemon writes a health file every pass (R4)`. **Depends on:** D-9.

### Task 1131: the image healthcheck script (S)
- **Files.** `docker/monitor/healthcheck.mjs` (create; reads `/state/daemon-health.json` or its argument, exits 0
  while now is before `staleAfter`, 1 otherwise or on a missing or invalid file; no network, no write).
- **Tests.** `tools/monitor-healthcheck.spec.ts`: `it('exits 0 before staleAfter')`; `it('exits 1 after
  staleAfter')`; `it('exits 1 on a missing or invalid file')`.
- **Commit:** `feat(monitor): the image healthcheck reads the daemon health file (R4)`. **Depends on:** 1130.

### Task 1132: the Dockerfile from the tarball (M)
- **Files.** `docker/monitor/Dockerfile` (rewritten; context `docker/monitor/` holding the packed
  `stainlex-cli.tgz`): a `seed` stage on `node:24.22.2-bookworm-slim` that installs the tarball and runs `stainlex
  monitor setup` with `STAINLEX_CACHE_DIR=/opt/stainlex-cache`; the runtime stage on the same base with `npm install
  -g --ignore-scripts /tmp/stainlex-cli.tgz`, the seeded cache copied, `STAINLEX_CACHE_DIR` set, `USER node`,
  `VOLUME /state`, `WORKDIR /work`, `ENTRYPOINT ["stainlex", "monitor", "daemon", "--state", "/state/state.json"]`,
  `HEALTHCHECK CMD ["node", "/opt/stainlex/healthcheck.mjs"]`, OCI labels from `ARG VERSION`, `ARG REVISION`
  (`org.opencontainers.image.source`, `.version`, `.licenses=AGPL-3.0-or-later`, `.revision`); every `FROM` pinned to
  `linux/amd64` (R-12); `.dockerignore` (root) deleted (D-11); `.gitignore` (`docker/monitor/*.tgz`);
  `tools/monitor-docker.spec.ts` (rewritten cases).
- **Tests.** `it('installs the CLI from the packed tarball and copies no checkout')`; `it('seeds Deno with stainlex
  monitor setup')`; `it('runs stainlex monitor daemon with the state on /state')`; `it('checks health with the health
  script')`; `it('labels the image with source, version, licence and revision')`; the kept non-root, amd64,
  version-pinned-base and no-secret cases.
- **Commit:** `feat(monitor): build the monitor image from the released tarball (R4)`. **Depends on:** 1107, 1115,
  1131.

### Task 1133: the templates follow (S)
- **Files.** `packages/monitor/templates/gcp-Dockerfile.cloud-run` (`FROM
  ghcr.io/balaji-buildx/stainlex-monitor:__STAINLEX_VERSION__`; the entrypoint `exec stainlex monitor serve ...`; the
  header names the published image); `gcp-deploy-cloud-run.sh` (its header comment: pull, not build);
  `docker/monitor/compose.example.yml` (`image: ghcr.io/balaji-buildx/stainlex-monitor:0.1`, no `build:`);
  `services/gcp-template.spec.ts`; `tools/monitor-docker.spec.ts`.
- **Tests.** `it('derives from the released monitor image at the CLI version')` (`gcp-template.spec.ts`); `it('pulls
  the released image in the compose example')`; `it('names one image in the Dockerfile header, the template and the
  compose example')`.
- **Commit:** `feat(monitor): the deploy templates use the published image (R4)`. **Depends on:** 1132.

### Task 1134: the image smoke test (S)
- **Files.** `docker/monitor/smoke-test.sh` (create; given an image reference: `docker run --network none` with
  `docker/monitor/smoke/` mounted, starts `smoke/server.mjs` on loopback inside the container and runs `stainlex
  monitor run --dir /smoke/monitors`, a check with a script; asserts exit 0, `id -u` not 0, and the image under
  600 MB from `docker image inspect`); `docker/monitor/smoke/monitors/scripted.yml`, `smoke/server.mjs`.
- **Behaviour.** Run by hand and by 1143's image job; never by `pnpm check` (no Docker in specs).
- **Tests.** `it('runs the smoke check offline, as non-root, under 600 MB')` (`tools/monitor-docker.spec.ts`, over the
  script's text); one manual run recorded in the report with the measured size.
- **Commit:** `test(monitor): a smoke test for the monitor image (R4)`. **Depends on:** 1133.
