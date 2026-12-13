---
title: Release 0.1 names to confirm (v1)
version: 1
status: ready for the maintainer's confirmation, 2026-12-13
milestone: release 0.1
---

# Release 0.1 names to confirm (v1)

Every new user-facing name that release 0.1 adds, with the current choice, a recommendation and alternatives, for the
maintainer to pick ([release 0.1 plan](release-0.1-plan-v1.md), task 1153). Naming is suggest-and-confirm: nothing
here is final. The form follows the [M13 names page](phase-3/m13-monitor-names-to-confirm-v1.md).

Every name is taken from the merged code on `release/0.1` (rebased onto tasks 1113 and 1131), or is marked **planned
(task NNNN)**: its owner task has not merged, so the spelling is the plan's and the row is a proposal. A user types a user-facing name, and renaming one after the release breaks a script, a
Dockerfile or an alert rule, so section 1 is the priority; the code names in section 2 cost only a refactor. The rules
are in [naming conventions](conventions/naming-conventions-v1.md).

## 1. User-facing names (priority)

### 1.1 Commands, flags and environment variables

| Name | Where | Recommendation | Alternatives | Note |
|---|---|---|---|---|
| `monitor setup` | command planned (task 1115); the text is already in the code as `denoSetupCommand` (`packages/monitor/src/constants/script-sandbox.constant.ts`, task 1113) and in the Deno hint of `external-toolchains.constant.ts` | keep | `monitor install-deno`; `monitor seed` | `setup` names the outcome; the error hints already tell the user to run it |
| `--platform <os-arch>` on `monitor setup` | planned (task 1116) | keep | `--target`; `--os-arch` | `--target` already means an output kind (`bundle`, `init`); the values are the `<platform>-<arch>` pairs of `denoPins` |
| `STAINLEX_CACHE_DIR` | `EnvService.resolveCacheDirectory` (`packages/core/src/services/env.service.ts`) | keep | `STAINLEX_CACHE`; `STAINLEX_HOME` | in the code. Overrides the cache directory (default `stainlex` under the platform cache root); a relative value resolves against the working directory. Sits beside `STAINLEX_DENO_DIR` and `STAINLEX_TOOLCHAIN_DENO` |
| `STAINLEX_DENO_DIR` | `EnvService.resolveDenoDirectory`; `docker/monitor/Dockerfile` | keep | `STAINLEX_DENO_CACHE` | in the code, M13 and M16 name (still open on both pages); the image sets it to `/opt/deno-dir`. Its default changed in task 1113 from `.cache/deno-dir` to `deno-dir` under the cache directory, where `monitor setup` seeds it |
| `STAINLEX_DENO_RELEASE_URL` | planned (task 1114, the setup service; its test server is task 1123) | keep | `STAINLEX_DENO_MIRROR`; `STAINLEX_DENO_DOWNLOAD_URL` | not in the code: `denoPins.releaseUrl` is the only source today. Overrides where `monitor setup` downloads Deno from, for a mirror or a test server; keep it beside `STAINLEX_DENO_DIR` |
| `pnpm pack:cli` | planned (task 1107, which builds the script; task 1141 only calls it) | keep | `pnpm build:tarball`; `pnpm pack:release` | a maintainer's script, not a user's command, so the cost of a rename is low |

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
| `daemon-health.json` (`daemonHealthFileName`) | `packages/monitor/src/constants/daemon-health.constant.ts` | keep | `health.json`; `daemon-heartbeat.json` | written beside the state file on every pass and never read by the daemon. `docker/monitor/healthcheck.mjs` (task 1131) reads it, defaulting to `/state/daemon-health.json`; the image `HEALTHCHECK` line that runs the script is still planned (task 1132) |
| `writtenAt` (`IDaemonHealth`) | `packages/monitor/src/interfaces/i-daemon-health.ts` | keep | `updatedAt`; `lastPassAt` | ISO 8601 UTC time of the write; `At` is the family of `IClock` times |
| `staleAfter` (`IDaemonHealth`) | same | keep | `expiresAt`; `healthyUntil` | the time after which the daemon counts as hung; ceiling `daemonHealthCeilingMs` is 300 000 ms |
| `stainlexVersion` | planned (task 1101; not in the code at `65d48c9b`) | keep | `cliVersion`; `stainlexReleaseVersion` | the plan makes it the one version product code, the bundle and the manifest read; confirm the name before it spreads |
| `ghcr.io/balaji-buildx/stainlex-monitor` | `apps/cli/README.md`; the Dockerfile, `compose.example.yml` and the release workflow are planned (tasks 1132, 1133, 1143) | keep | `ghcr.io/balaji-buildx/stainlex`; `ghcr.io/stainlex/monitor` | in the README only; linux/amd64. An organisation-owned path would outlive the maintainer's account but is a one-way move once users pull the image |

## 2. Code names (new, awaiting confirmation)

| Name | Where | Recommendation | Alternatives | Note |
|---|---|---|---|---|
| `toCacheConformanceDirectories` | `apps/cli/src/constants/conformance-directories.constant.ts` | keep | `resolveConformanceDirectories`; `mapToConformanceDirectories` | a pure mapping from the cache directory to `IConformanceDirectories`, which the convention names `toX`; it sits in `constants/` though it is a function, so the file may move to `functions/` if the folder rule asks |
| `denoCacheLayout` | `packages/monitor/src/constants/deno-setup.constant.ts` (task 1113) | keep | `denoSetupLayout`; `denoCachePaths` | one declaration of where setup puts Deno (`deno/`, `deno-dir`, `deno`) under the cache directory, read by setup and by core; the folder names are user-visible on disk |
| `denoSetupCommand` | `packages/monitor/src/constants/script-sandbox.constant.ts` (task 1113) | keep | `denoSetupHint`; `setupDenoCommand` | the command text (`stainlex monitor setup`) the error hints name; replaces `denoSeedCommand` (`pnpm seed:deno`) |
| `writeFileAtomically` | `packages/monitor/src/services/atomic-file-write.function.ts` | keep | `replaceFileAtomically`; `writeFileViaRename` | verb first and it says what it guarantees; used by the state store, the report store and the health file |

## 3. Open user-facing rows of the M13 and M16 pages

Both pages are still open for the rows below (the M13 page has no ruling recorded; the M16 page records rulings only
where it says "decided by the maintainer 2026-12-12"). Rule on them with this page: the same breaking-change concern
applies to each.

### 3.1 M13: [monitor names to confirm](phase-3/m13-monitor-names-to-confirm-v1.md), section 1

| Group | Open names |
|---|---|
| 1.1 CLI commands (8) | `stainlex monitor`, `monitor run`, `monitor daemon`, `monitor explain`, `monitor generate`, `monitor import runscope`, `monitor init --ci`, `monitor schema` |
| 1.2 CLI flags (17) | `--dir`, `--state`, `--due`, `--environment`, `--label`, `--runner-interval`, `--format jsonl`, `--no-notify`, `--report-file` / `--no-report-file`, `--out`, `--output`, `--dry-run`, `--bucket`, `--api-url`, `--token-env`, `--ci`, `--report` |
| 1.3 files and directories (14) | `monitors/`, `*.monitor.yml`, `monitors/environments.yml`, `.stainlex/monitor-state.json`, `.stainlex/monitor-report.html`, `<state dir>/reports/<UTC time>.html`, `monitors/runscope-import-report.md`, `monitors/generated/`, `stainlex-monitor-report`, `docker/monitor/Dockerfile`, `docker/monitor/compose.example.yml`, `/state/state.json`, `.github/workflows/stainlex-monitor.yml`, `stainlex-monitor.gitlab-ci.yml` |
| 1.4 environment variables (7) | `RUNSCOPE_ACCESS_TOKEN`, `RUNSCOPE_SLACK_WEBHOOK`, `RUNSCOPE_<NAME>`, `RUNSCOPE_<OWNER>_BASIC_AUTH`, `STAINLEX_DENO_DIR`, `STAINLEX_TOOLCHAIN_DENO`, `STAINLEX_MONITOR_RUNNER_INTERVAL` (the last was settled on the M16 page, 2026-12-12) |
| 1.5 request headers (4) | `user-agent: stainlex-monitor/<version>`, `x-stainlex-monitor-check`, `x-stainlex-monitor-step`, `x-stainlex-monitor-attempt` |
| 1.6 run-report fields (7) | `logLines`, `scriptsRun`, `scriptsPassed`, `overlapSkipped`, `missedRuns`, `recovered`, `maxAttempts` |
| 1.7 diagnostic codes (21) | `Monitor/ApiModelUnavailable` through `Monitor/StateUnreadable`, listed on the M13 page; `Monitor/OperationUnknown` may merge into `Monitor/OperationNotFound` |

### 3.2 M16: [serverless runners names to confirm](phase-3/m16-serverless-runners-names-to-confirm-v1.md), section 1

| Group | Open names | Settled (2026-12-12) |
|---|---|---|
| 1.1 commands and flags (7) | `monitor bundle`, `monitor serve`, `monitor init --target`, `monitor init --ci` alias (decide whether to drop it: breaking once released), `--target` on `bundle`, `--report-prefix`, `--port` | none |
| 1.2 environment variables | `STAINLEX_TOOLCHAIN_DENO`, `STAINLEX_DENO_DIR` | the four `STAINLEX_MONITOR_*` variables and their bindings |
| 1.3 template slots (4) | `__ENVIRONMENT_NAMES_BEGIN__` / `__ENVIRONMENT_NAMES_END__`, `__ENVIRONMENT_NAME__`, `__ENVIRONMENT_PARAMETER_ID__`, `__STAINLEX_VERSION__` | none; cheap to rename, only the templates change |
| 1.4 diagnostic codes (7) | `Monitor/RunLeaseHeld`, `Monitor/StateConflict`, `Monitor/StateUnwritable`, `Monitor/BundleScriptUnsupported`, `Monitor/BundleTooLarge`, `Monitor/BundleRuntimeMissing`, `Monitor/InitParameterIdCollision` | none |
| D1 tables | | `_stainlex_monitor_state`, `_stainlex_monitor_lease` |

The M16 page's code names (section 2) are also open; the page's own recommendations (renames such as `IRunOnceSummary`
to `IMonitorRunOnceSummary`) stand until the maintainer rules.

## 4. Rulings to ask for first

| Ruling | Why it must come early |
|---|---|
| `STAINLEX_CACHE_DIR`, `STAINLEX_DENO_DIR`, `STAINLEX_DENO_RELEASE_URL` | environment variables users and the image set; a rename breaks their setup |
| the four `Monitor/Deno*` codes | printed in reports and matched by alert rules |
| the image name `ghcr.io/balaji-buildx/stainlex-monitor` | users pull it by name; the owner path is one-way |
| `monitor setup` and `--platform` | typed by every user of a script check |
| `daemon-health.json` and its two fields | a custom `HEALTHCHECK` may read them |
