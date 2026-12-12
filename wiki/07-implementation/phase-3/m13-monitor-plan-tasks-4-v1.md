---
title: M13 monitor plan, tasks 4 (v1) — the M13 tail (912–916)
version: 1
status: draft 2026-12-11, awaiting the user's approval
milestone: M13
---

# M13 monitor plan, tasks 4

This page continues the [M13 monitor plan](m13-monitor-plan-v1.md) for **stainlex** `monitor` (F48): tasks 912–916,
moved from the main page on 2026-12-11 when the pre-flight rulings made it overflow. The global constraints and the
review focus are on the main page and bind every task here. Shapes are cited from the
[design appendix](m13-monitor-design-appendix-v1.md) and [appendix 2](m13-monitor-design-appendix-2-v1.md) and never
restated. Every path below is under `packages/monitor/src/` unless it says otherwise.

## M13 — ports, adapters, the CLI group and the skeleton (912–916)

### Task 912: ports, `IMonitorCore` and the core wiring (M)
- **Files.**
  - `packages/monitor/src/ports/`: `http-requester.port.ts`, `slack-notifier.port.ts`,
    `monitor-state-store.port.ts`, `script-sandbox.port.ts`, `timer.port.ts` (appendix §D.1) and their interfaces.
  - **Every type the ports and `IMonitorCore` name**, so M13 typechecks and later tasks add behaviour only:
    §D.2's interfaces, with `interfaces/i-monitor-build-source.ts` (`IMonitorBuildSource`); §C.1's `IMonitorState`,
    `IMonitorCheckState`; §C.2's report interfaces and its enums (`MonitorCheckStatus`, `MonitorStepStatus`,
    `MonitorFailureKind`, `MonitorNotificationStatus`, `ScriptPhase`); `MonitorCiProvider`, `FailureClass`;
    `schemas/monitor-run-report.schema.ts` (`runReportSchema`).
  - `exceptions/monitor-command-not-built.exception.ts` (`MonitorCommandNotBuiltException`, a `DomainException`, exit
    2); `src/monitor.module.ts` (`createMonitorModule(parts): IMonitorCore`; each method throws it until its task
    lands).
  - Stubs in `services/`: `not-built.http-requester.ts`, `not-built.timer.ts`, `not-built.monitor-state-store.ts`,
    `not-built.slack-notifier.ts`, `not-built.script-sandbox.ts`, each method throwing the same exception.
    `monitor.wiring.ts` binds them until 913 (requester, timer), 937 (state store), 940 (notifier) and 957 (sandbox)
    replace the binding and delete the stub.
  - `packages/core/src/monitor.wiring.ts` (`createMonitorMethods(pipelineParts, buildService, childProcessService,
    options): Pick<IStainlexCore, 'monitor'>`); `ICoreOptions` gains `monitorPartOverrides?:
    Partial<IMonitorModuleParts>`, spread over the bound parts, so specs (941, 961, 980–987) inject
    `LoopbackOnlyHttpRequester` and the fakes (the Slack notifier and `RunscopeApiClient` are built over the
    effective requester); `core.module.ts` one spread line; `i-stainlex-core.ts` `readonly monitor: IMonitorCore`;
    `core/package.json` gains `@stainlex/monitor`.
- **Behaviour.** Design §3.3. `@stainlex/monitor` cannot import `@stainlex/core` (core depends on it), so requests
  carry the monitor-owned `IMonitorBuildSource` and `monitor.wiring.ts` maps it to `IBuildRequest`
  (`failOn: FailOnThreshold.never`; `isTestStepSkipped`, `isIntegrating`, `isPushing`, `isResuming` false).
  `loadApiModel` calls `inspectModel` with it and returns `{ model, spec: loaded.spec }`; `null` when either is `null`.
- **Tests.** `it('exposes monitor on the core')`; `it('returns null from loadApiModel with no config')`;
  `it('maps IMonitorBuildSource to the pipeline request')`; `it('throws MonitorCommandNotBuiltException from a stub
  port')`; `it('uses a part override in place of the bound adapter')`; the determinism compare.
- **Commit:** `feat(core): wire the monitor (F48)`. **Depends on:** 905, 906. **Consumes:** `BuildService.inspectModel`,
  `EnvService`, `ChildProcessService`, `PerformanceClock`. **Produces:** the ports, `IMonitorCore`, every §C.1–C.2 and
  §D type, `runReportSchema`, `IStainlexCore.monitor`, for every later task.
- **Dated 2026-12-11 (controller, pre-flight C1).** `checkFileSchema` and `runReportSchema` (and
  `schemas/monitor-run-report.schema.ts`) are `SchemaObject`: Ajv `SchemaObject` plus a narrowing validate function
  (the `config` package's pattern), not `JSONSchemaType`. See 906 for the config files that show the pattern.
- **Dated 2026-12-11 (controller, pre-flight C3).** The controller merges the lanes in order. Every later task that
  replaces a stub or implements a method edits only its own binding line in `monitor.wiring.ts` or `monitor.module.ts`
  and lists that file (913, 915, 936, 937, 940, 941, 943, 944, 957, 961, 970, 971).
- **Dated 2026-12-11 (controller, pre-flight C13).** `IMonitorCheckResult` gains `maxAttempts: number` and
  `runReportSchema` requires it ([appendix 2](m13-monitor-design-appendix-2-v1.md) §K.1).
- **Dated 2026-12-11 (controller, pre-flight C23).** Types and schemas follow [appendix
  2](m13-monitor-design-appendix-2-v1.md) §K: no `IMonitorRunRequest.startDirectory` (`buildSource.startDirectory` is
  the one copy) and no `ISlackDeliveryOutcome.attempts`; `monitor.wiring.ts` reads the start directory from
  `buildSource`.

### Task 913: `NodeHttpRequester` and `NodeTimer` (S)
- **Files.** `packages/monitor/src/services/node.http-requester.ts`, `node.timer.ts`; bound in `monitor.wiring.ts`;
  spec support for every later spec: `fake-time.spec-support.ts` (`FakeClock`, `FakeTimer`, advancing together) and
  `loopback-only.spec-support.ts` (`LoopbackOnlyHttpRequester`, which wraps the adapter and refuses any host but
  `127.0.0.1` and `localhost` before anything resolves; a `.monitor.invalid` name is answered from a stub table of
  name to scripted-server port, rewritten to `127.0.0.1:<port>`, and an unmapped one is a `network` failure; every
  monitor spec builds its requester through it).
- **Behaviour.** One `fetch` per send with `redirect: 'follow'` (Runscope's redirect behaviour is UNCONFIRMED), the
  step timeout as an `AbortSignal`, the body read fully, `timeMs` from `IMonotonicClock` around the whole exchange;
  a refused connection, DNS failure or timeout is a `failure` value (`network`, `timeout`), never a throw.
- **Tests** (against `NodeScriptedServer`): `it('times an exchange with the monotonic clock')`; `it('returns a
  timeout failure for a hung server')`; `it('returns a network failure for a refused connection')`;
  `it('sends a form body as application/x-www-form-urlencoded')`; `it('wait resolves early on abort')`;
  `it('refuses a non-loopback host in specs')`; `it('answers a .monitor.invalid host from its stub, never resolving
  it')`; `it('returns a network failure for an unmapped .monitor.invalid host')`.
- **Commit:** `feat(monitor): the HTTP requester and timer adapters (F48)`. **Depends on:** 912. **Consumes:**
  `IHttpRequester`, `ITimer`, `IMonotonicClock`. **Produces:** `NodeHttpRequester`, `NodeTimer`, `FakeClock`,
  `FakeTimer`, `LoopbackOnlyHttpRequester`.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/core/src/monitor.wiring.ts` (binds
  `NodeHttpRequester` and `NodeTimer`) and delete `services/not-built.http-requester.ts` and
  `services/not-built.timer.ts`.
- **Dated 2026-12-11 (controller, pre-flight C5).** `FakeClock`, `FakeTimer` and `LoopbackOnlyHttpRequester` live in
  `packages/monitor/src/test-support/` (`fake-time.spec-support.ts`, `loopback-only.spec-support.ts`), exported by the
  `./test-support` entry that 905 adds; not in `services/`. CLI and e2e specs import them from
  `@stainlex/monitor/test-support`.

### Task 914: the CLI `monitor` group (M)
- **Files.** `apps/cli/src/enums/output-format.enum.ts` (`junit`); `command-registration.service.ts`: the
  `preAction` hook refuses `junit` off `monitor run` (`stainlex.junitFormat`, exit 2), allows `jsonl` on
  `monitor daemon`, and registers `MonitorCommandService`.
  - `services/monitor-command.service.ts` (the group only) and **one file per subcommand with its final flags**
    (design §3.4), so the lanes never share a file: `monitor-run-command.service.ts`,
    `monitor-daemon-command.service.ts`, `monitor-init-command.service.ts`, `monitor-import-command.service.ts`,
    `monitor-generate-command.service.ts`, `monitor-explain-command.service.ts`, `monitor-schema-command.service.ts`;
    `interfaces/i-monitor-*-command-options.ts`. Each calls `IStainlexCore.monitor`, filling `buildSource` from the global
    `--config` and `--spec`.
  - `monitor-reporter.service.ts`, final here: `reportWrite` (any `IMonitorWriteOutcome`, pretty and json),
    `reportSchema`, `reportExplanation`. `monitor-run-reporter.service.ts` (`reportRun`, `reportRunLine`) is lane A's.
  - A dated note on F48: `run` takes `pretty`, not `text` (design §17).
- **Tests** (`cli-program.monitor.spec.ts`): `it('refuses --format junit on lint')`; `it('accepts jsonl on monitor
  daemon')`; `it('lists monitor in help')`;
  `it('prints the check-file schema for monitor schema')`; `it('exits 2 for a subcommand not built yet')`; the
  determinism compare.
- **Commit:** `feat(cli): the stainlex monitor command group (F48)`. **Depends on:** 912. **Consumes:**
  `CommandRegistrationService`, `OutputFormat`, `IMonitorCore`. **Produces:** the seven subcommand files and the
  reporters 941–944, 961, 970, 971 fill.
- **Dated 2026-12-11 (controller, pre-flight C6).** Files gain the `@stainlex/monitor` use in `apps/cli`: the
  dependency itself is 905's `package.json` and lockfile edit. The CLI takes `DurationParserService` (for
  `--runner-interval`) and `JunitReportService` (built by the CLI as a pure formatter, 942) from `@stainlex/monitor`;
  `IMonitorCore` gains no junit method.
- **Dated 2026-12-11 (controller, pre-flight C23).** `--config` and `--spec` fill `IMonitorBuildSource` only; no
  command sets a separate `startDirectory` on `IMonitorRunRequest` ([appendix 2](m13-monitor-design-appendix-2-v1.md)
  §K.3).

### Task 915: walking skeleton (M)
- **Files.** `packages/monitor/src/services/monitor-run.service.ts` (the minimum of design §5: load, one `request`
  step, `status` `equals`, a report), `test/e2e/m13-monitor-skeleton.e2e.spec.ts`.
- **Tests.** `it('passes a status check against the scripted server and exits 0')`; `it('fails a 500 and exits
  1')`; `it('prints a report that validates against the run report schema')`.
- **Commit:** `feat(monitor): the monitor run walking skeleton (F48)`. **Depends on:** 907, 913, 914. **Consumes:**
  `CheckFileLoaderService`, `NodeHttpRequester`, `runReportSchema`, `NodeScriptedServer`. **Produces:**
  `MonitorRunService` (minimal), which 936 completes.
- **Dated 2026-12-11 (controller, pre-flight C3).** Files gain `packages/monitor/src/monitor.module.ts` (the `run`
  binding: `createMonitorModule` stops throwing `MonitorCommandNotBuiltException` for `run`).
- **Dated 2026-12-11 (controller, pre-flight C4).** Files gain `apps/cli/src/services/monitor-run-command.service.ts`
  (call `IMonitorCore.run`, print, set the exit code), a minimal `json` branch of `monitor-run-reporter.service.ts`
  (`reportRun`), and `apps/cli/src/services/exit-code.service.ts` (`resolveMonitorExitCode(report)`: 0 passing, 1
  `isFailing`). The three tests need all three. 941 extends these files; it creates none of them.

### Task 916: the M13 gate (S, controller)
- **Behaviour.** `pnpm check` on Windows; `verify-wiki`; the determinism compare; the names collected so far on the
  names page draft (990). **Commit:** none, unless a fix. **Depends on:** 900–915 (902, 903 may stay open).
- **Dated 2026-12-11 (controller, pre-flight C24).** 903 may stay open (it is an M14-tail task); the gate does not
  wait for it or for 989.
