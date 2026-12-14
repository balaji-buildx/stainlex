---
title: Release 0.1 names to confirm (v1)
version: 1
status: decided by the maintainer 2026-12-14 (every name kept as recommended)
milestone: release 0.1
---

# Release 0.1 names to confirm (v1)

Every new user-facing name that release 0.1 adds, with the current choice, a recommendation and alternatives, for the
maintainer to pick ([release 0.1 plan](release-0.1-plan-v1.md), task 1153). **Decided by the maintainer 2026-12-14:
every row on this page is kept as recommended** ("names are fine, approved"; task 1154 was docs only). The form follows the [M13 names page](../phase-3/m13-monitor-names-to-confirm-v1.md).

Every name below was taken from the code on `release/0.1`; the "Where" cells were re-checked against it on 2026-12-14. A user types a user-facing name, and renaming one after the release breaks a script, a
Dockerfile or an alert rule, so section 1 is the priority; the code names in section 2 cost only a refactor. The rules
are in [naming conventions](../conventions/naming-conventions-v1.md).

## 1. User-facing names (priority) - decided: all kept

### 1.1 Commands, flags and environment variables

| Name | Where | Recommendation | Alternatives | Note |
|---|---|---|---|---|
| `monitor setup` | `MonitorSetupCommandService` (`apps/cli/src/services/monitor-setup-command.service.ts`), registered in `monitor-command.service.ts`; the error hints name it through `denoSetupCommand` (`packages/monitor/src/constants/script-sandbox.constant.ts`) | keep | `monitor install-deno`; `monitor seed` | `setup` names the outcome; the error hints already tell the user to run it |
| `--platform <os-arch>` on `monitor setup` | `monitor-setup-command.service.ts` (`options.platform`; values from `denoPins.platforms`) | keep | `--target`; `--os-arch` | `--target` already means an output kind (`bundle`, `init`); the values are the `<platform>-<arch>` pairs of `denoPins` |
| `STAINLEX_CACHE_DIR` | `EnvService.resolveCacheDirectory` (`packages/core/src/services/env.service.ts`) | keep | `STAINLEX_CACHE`; `STAINLEX_HOME` | in the code. Overrides the cache directory (default `stainlex` under the platform cache root); a relative value resolves against the working directory. Sits beside `STAINLEX_DENO_DIR` and `STAINLEX_TOOLCHAIN_DENO` |
| `STAINLEX_DENO_DIR` | `EnvService.resolveDenoDirectory`; `docker/monitor/Dockerfile` | keep | `STAINLEX_DENO_CACHE` | in the code, M13 and M16 name (still open on both pages); the image sets it to `/opt/deno-dir`. Its default changed in task 1113 from `.cache/deno-dir` to `deno-dir` under the cache directory, where `monitor setup` seeds it |
| `STAINLEX_DENO_RELEASE_URL` | `EnvService.resolveDenoReleaseUrl` (`packages/core/src/services/env.service.ts`) | keep | `STAINLEX_DENO_MIRROR`; `STAINLEX_DENO_DOWNLOAD_URL` | in the code; falls back to `denoPins.releaseUrl` when unset. Overrides where `monitor setup` downloads Deno from, for a mirror or a test server; keep it beside `STAINLEX_DENO_DIR` |
| `pnpm pack:cli` | root `package.json` (`node apps/cli/tools/pack-cli.mjs`) | keep | `pnpm build:tarball`; `pnpm pack:release` | a maintainer's script, not a user's command, so the cost of a rename is low |

### 1.2 Diagnostic codes

The four codes are in `packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts` (owner F48, Error). A code is
printed in reports and matched by alert rules, so settle it before the release.

| Name | Raised when | Recommendation | Alternatives | Note |
|---|---|---|---|---|
| `Monitor/DenoPlatformUnsupported` | `monitor setup` finds no pinned Deno for this operating system and architecture | keep | `Monitor/DenoPlatformUnavailable` | pairs with `--platform` |
| `Monitor/DenoDownloadMismatch` | the downloaded Deno archive does not match its pinned checksum | keep | `Monitor/DenoChecksumMismatch`; `Monitor/DenoDownloadCorrupt` | "mismatch" is the word the library code below shares; `Checksum` is more exact |
| `Monitor/DenoLibraryMismatch` | a seeded script library differs from its pin | keep | `Monitor/DenoLibraryChanged`; `Monitor/DenoPinMismatch` | the four vendored libraries are pinned in `denoPins` |
| `Monitor/DenoSetupFailed` | the download, unpack or seed failed for another reason | keep | `Monitor/DenoSetupError`; `Monitor/DenoSeedFailed` | the catch-all; the message carries the cause |

### 1.3 Files, fields and the image

| Name | Where | Recommendation | Alternatives | Note |
|---|---|---|---|---|
| `daemon-health.json` (`daemonHealthFileName`) | `packages/monitor/src/constants/daemon-health.constant.ts` | keep | `health.json`; `daemon-heartbeat.json` | written beside the state file on every pass and never read by the daemon. `docker/monitor/healthcheck.mjs` (task 1131) reads it, defaulting to `/state/daemon-health.json`; the image's `HEALTHCHECK` line (`docker/monitor/Dockerfile`) runs it |
| `writtenAt` (`IDaemonHealth`) | `packages/monitor/src/interfaces/i-daemon-health.ts` | keep | `updatedAt`; `lastPassAt` | ISO 8601 UTC time of the write; `At` is the family of `IClock` times |
| `staleAfter` (`IDaemonHealth`) | same | keep | `expiresAt`; `healthyUntil` | the time after which the daemon counts as hung; ceiling `daemonHealthCeilingMs` is 300 000 ms |
| `stainlexVersion` | `packages/core/src/constants/stainlex-version.constant.ts`, exported from `@stainlex/core` | keep | `cliVersion`; `stainlexReleaseVersion` | the one version product code (`generatorVersion` in `core.module.ts`), the bundle and the manifest read; release-please bumps it |
| `ghcr.io/balaji-buildx/stainlex-monitor` | `apps/cli/README.md`, `docker/monitor/Dockerfile`, `docker/monitor/compose.example.yml`; the release workflow that publishes it is planned (task 1143) | keep | `ghcr.io/balaji-buildx/stainlex`; `ghcr.io/stainlex/monitor` | linux/amd64. An organisation-owned path would outlive the maintainer's account but is a one-way move once users pull the image |

## 2. Code names - decided: all kept

| Name | Where | Recommendation | Alternatives | Note |
|---|---|---|---|---|
| `toCacheConformanceDirectories` | `apps/cli/src/constants/conformance-directories.constant.ts` | keep | `resolveConformanceDirectories`; `mapToConformanceDirectories` | a pure mapping from the cache directory to `IConformanceDirectories`, which the convention names `toX`; it sits in `constants/` though it is a function, so the file may move to `functions/` if the folder rule asks |
| `denoCacheLayout` | `packages/monitor/src/constants/deno-setup.constant.ts` (task 1113) | keep | `denoSetupLayout`; `denoCachePaths` | one declaration of where setup puts Deno (`deno/`, `deno-dir`, `deno`) under the cache directory, read by setup and by core; the folder names are user-visible on disk |
| `denoSetupCommand` | `packages/monitor/src/constants/script-sandbox.constant.ts` (task 1113) | keep | `denoSetupHint`; `setupDenoCommand` | the command text (`stainlex monitor setup`) the error hints name; replaces `denoSeedCommand` (`pnpm seed:deno`) |
| `writeFileAtomically` | `packages/monitor/src/services/atomic-file-write.function.ts` | keep | `replaceFileAtomically`; `writeFileViaRename` | verb first and it says what it guarantees; used by the state store, the report store and the health file |

## 3. User-facing rows of the M13 and M16 pages - decided 2026-12-14: all kept

The maintainer kept every user-facing row below on 2026-12-14, including the `monitor init --ci` alias. The pages' internal
code names are deferred until after 0.1.0 (see each page's status).

### 3.1 M13: [monitor names to confirm](../phase-3/m13-monitor-names-to-confirm-v1.md), section 1

| Group | Names (kept) |
|---|---|
| 1.1 CLI commands (8) | `stainlex monitor`, `monitor run`, `monitor daemon`, `monitor explain`, `monitor generate`, `monitor import runscope`, `monitor init --ci`, `monitor schema` |
| 1.2 CLI flags (17) | `--dir`, `--state`, `--due`, `--environment`, `--label`, `--runner-interval`, `--format jsonl`, `--no-notify`, `--report-file` / `--no-report-file`, `--out`, `--output`, `--dry-run`, `--bucket`, `--api-url`, `--token-env`, `--ci`, `--report` |
| 1.3 files and directories (14) | `monitors/`, `*.monitor.yml`, `monitors/environments.yml`, `.stainlex/monitor-state.json`, `.stainlex/monitor-report.html`, `<state dir>/reports/<UTC time>.html`, `monitors/runscope-import-report.md`, `monitors/generated/`, `stainlex-monitor-report`, `docker/monitor/Dockerfile`, `docker/monitor/compose.example.yml`, `/state/state.json`, `.github/workflows/stainlex-monitor.yml`, `stainlex-monitor.gitlab-ci.yml` |
| 1.4 environment variables (7) | `RUNSCOPE_ACCESS_TOKEN`, `RUNSCOPE_SLACK_WEBHOOK`, `RUNSCOPE_<NAME>`, `RUNSCOPE_<OWNER>_BASIC_AUTH`, `STAINLEX_DENO_DIR`, `STAINLEX_TOOLCHAIN_DENO`, `STAINLEX_MONITOR_RUNNER_INTERVAL` (the last was settled on the M16 page, 2026-12-12) |
| 1.5 request headers (4) | `user-agent: stainlex-monitor/<version>`, `x-stainlex-monitor-check`, `x-stainlex-monitor-step`, `x-stainlex-monitor-attempt` |
| 1.6 run-report fields (7) | `logLines`, `scriptsRun`, `scriptsPassed`, `overlapSkipped`, `missedRuns`, `recovered`, `maxAttempts` |
| 1.7 diagnostic codes (21) | `Monitor/ApiModelUnavailable` through `Monitor/StateUnreadable`, listed on the M13 page; `Monitor/OperationUnknown` may merge into `Monitor/OperationNotFound` |

### 3.2 M16: [serverless runners names to confirm](../phase-3/m16-serverless-runners-names-to-confirm-v1.md), section 1

| Group | Names (kept) | Settled earlier (2026-12-12) |
|---|---|---|
| 1.1 commands and flags (7) | `monitor bundle`, `monitor serve`, `monitor init --target`, `monitor init --ci` alias (kept), `--target` on `bundle`, `--report-prefix`, `--port` | none |
| 1.2 environment variables | `STAINLEX_TOOLCHAIN_DENO`, `STAINLEX_DENO_DIR` | the four `STAINLEX_MONITOR_*` variables and their bindings |
| 1.3 template slots (4) | `__ENVIRONMENT_NAMES_BEGIN__` / `__ENVIRONMENT_NAMES_END__`, `__ENVIRONMENT_NAME__`, `__ENVIRONMENT_PARAMETER_ID__`, `__STAINLEX_VERSION__` | none; cheap to rename, only the templates change |
| 1.4 diagnostic codes (7) | `Monitor/RunLeaseHeld`, `Monitor/StateConflict`, `Monitor/StateUnwritable`, `Monitor/BundleScriptUnsupported`, `Monitor/BundleTooLarge`, `Monitor/BundleRuntimeMissing`, `Monitor/InitParameterIdCollision` | none |
| D1 tables | | `_stainlex_monitor_state`, `_stainlex_monitor_lease` |

The M16 page's code names (section 2) are deferred until after 0.1.0; its recommended renames (such as `IRunOnceSummary`
to `IMonitorRunOnceSummary`) are not applied.

## 4. Rulings that had to come first (all decided: keep)

| Ruling | Why it must come early |
|---|---|
| `STAINLEX_CACHE_DIR`, `STAINLEX_DENO_DIR`, `STAINLEX_DENO_RELEASE_URL` | environment variables users and the image set; a rename breaks their setup |
| the four `Monitor/Deno*` codes | printed in reports and matched by alert rules |
| the image name `ghcr.io/balaji-buildx/stainlex-monitor` | users pull it by name; the owner path is one-way |
| `monitor setup` and `--platform` | typed by every user of a script check |
| `daemon-health.json` and its two fields | a custom `HEALTHCHECK` may read them |
