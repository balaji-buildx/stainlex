---
title: M2a harness plan tasks, part 2 (v1) — tasks 15–19
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a harness plan tasks (v1): tasks 15–19

These continue the [first tasks page](m2a-harness-plan-tasks-v1.md) of the
[M2a harness plan](m2a-harness-plan-v1.md), with the same conventions:
- the five steps of each task;
- assumptions cited by their number on the plan page;
- paths under `packages/conformance/src/` unless another package is named.

### Task 15: The remaining M2a driver modes (F20)

**Files:** Modify `packages/targets/typescript/conformance/src/call-runner.ts` and its spec.

**Pinned:**
- **`iterateAll`** collects the items of a `for await` loop.
- **`pages`** starts from `await call` and pushes `getPaginatedItems()`. It continues through
  `getNextPage()` while `hasNextPage()` holds.
- **`abortAfterMs`** passes the `signal` of an `AbortController` that aborts after `abortAfterMs`.
- **`concurrent`** starts all `concurrency` invocations before awaiting any. Each one's outcome goes into
  `runs`.
- **`withResponse`** runs `const { data, response } = await call.withResponse()`. The result is `data`, and
  the response is `{ status, headers }`, with lower-cased names. When `withResponse` is missing, the fault
  is `withResponse is not available on this SDK` (assumption 4).

**Tests** (fakes):
- `iterateAll collects [1, 2, 3] across two pages`;
- `pages returns [[1, 2], [3]] and calls getNextPage once`;
- `abortAfterMs 20 passes a signal that aborts, and the rejection is abort`;
- `concurrent 3 has three calls in flight at once and returns three runs`;
- `withResponse returns data and {status: 201, headers: {x-a: '1'}}`;
- `withResponse missing is a fault`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(target-typescript): add the iterate, page, abort, concurrent and withResponse modes`.

### Task 16: `TypeScriptConformanceDriver`, emitted by the TypeScript writer (F20, D69, D77)

**Files:**
- **Create** `packages/targets/typescript/src/services/typescript.conformance-driver.ts` and
  `src/constants/conformance-option-names.constant.ts`.
- **Modify** `typescript.module.ts`, `interfaces/i-typescript-module.ts` (adding
  `typeScriptConformanceDriver`) and `index.ts`.
- **Placement.** Add the row `.conformance-driver.ts` → `services`, with its `tools/harness.spec.ts` case.

**Pinned:**
- **The name map** uses the writer's own services and is never re-cased (Review Focus 5).
  - **Methods.** It covers each method `listWrittenMethods` keeps, at each
    `ResourceLayoutService.listWrittenResources(model)` location:
    - `neutral` is `[...names, method.name].join('.')`;
    - `memberPath` is `[...propertyPath, toCamelCase(method.name, model.casing)]`;
    - `positionalArguments` is the wire names of `method.parameters.filter(isPositionalArgument)`;
    - `hasParamsArgument` is `listParamsLocations(method.parameters, method.paramsComposedModels).length > 0`,
      the same test `ResourceMethodService.resolveParamsArgument` makes.
  - **Client-level methods**, from `listWrittenMethods(model.client.methods)`, map to `[toCamelCase(name)]`.
  - **Model options** map to `toOptionName(option, model.casing)`, in model order, before the built-ins.
- **The built-in tables** hold the runtime's own member names, cited to AN 0.85.0 `src/client.ts:252-330`
  and `src/internal/request-options.ts`.
  - **Client.**
    - `base_url` → `baseURL`;
    - `environment` → `environment`, the name `ClientClassService` writes;
    - `timeout`;
    - `max_retries` → `maxRetries`;
    - `fetch_options` → `fetchOptions`;
    - `default_headers` → `defaultHeaders`;
    - `default_query` → `defaultQuery`;
    - `dangerously_allow_browser` → `dangerouslyAllowBrowser`.
  - **Request.** `query`, `body`, `headers`, `timeout`, `max_retries` → `maxRetries`,
    `fetch_options` → `fetchOptions` and `idempotency_key` → `idempotencyKey`.
  - **Options the SDK lacks.** A name the SDK does not have yet is still mapped. The SDK ignores it, and
    the scenario decides.
- **`files(model)`** returns these, sorted and LF only:
  - `conformance/name-map.json`, two-space JSON with a final newline;
  - every non-spec template file, under `conformance/src/`;
  - `conformance/tsconfig.json`:
    - `extends: ../sdk/tsconfig.json`;
    - `noEmit: false`, `outDir: ../build`, `rootDir: ..`;
    - no declarations, no source maps;
    - `include: [./src/**/*.ts, ../sdk/src/**/*.ts]`;
  - `build/package.json` `{"type":"commonjs"}`, because `packages/conformance` is ESM.
- **Commands.** `compileCommand` is `typescript/bin/tsc -p conformance/tsconfig.json`.
  `runCommand(dir)` is `<dir>/build/conformance/src/driver.js`.

**Tests:**
- `acme m0 maps api_key to apiKey and accounts.retrieve to ['accounts', 'retrieve'] with positional ['account_id']`;
- `messages.count_tokens maps to ['messages', 'countTokens']`;
- `cards.transactions.list maps to the nested property path`;
- `idempotency_key maps to idempotencyKey`;
- `files() gives the same bytes twice, sorted, LF only, with no .spec.ts`;
- `compileCommand and runCommand are as pinned`;
- `createTypescriptModule returns a driver for typescript`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`; `pnpm test:parity`, unchanged.
- [ ] **Step 5:** Commit `feat(target-typescript): emit the conformance driver and its name map`.

### Task 17: `IDriverRunner` and `ScenarioRunService` (F20, D70)

**Files:**
- **Create:**
  - `ports/driver-runner.port.ts`;
  - `interfaces/i-driver-run-request.ts`, `i-driver-run-outcome.ts`, `i-driver-input.ts`,
    `i-scenario-run-context.ts` and `i-scenario-result.ts`;
  - `constants/conformance-run.constant.ts`;
  - `services/scenario-run.service.ts`.
- **Module.** `createConformanceModule(yamlSourceService, driverRunner)` returns
  `{ scenarioLoaderService, scenarioRunService, scriptedServer }`. **Note (2026-11-07, Task 17 review):**
  it also keeps `requestLogComparisonService`, which Task 13's spec reads from the module.

**Interfaces:**

```
IDriverRunner.run(request: IDriverRunRequest): Promise<IDriverRunOutcome>
IDriverRunRequest   { directory, runKey: string; command: IToolCommand; input: IDriverInput;
                      environment: Record<string, string>; timeoutMs: number }
IDriverRunOutcome   { reportText: string | null; exitCode: number | null; isTimedOut: boolean; outputExcerpt: string }
IDriverInput        { serverOrigin, fixtureHostSuffix: string; clientOptions: Record<string, JsonValue>; calls: IScenarioCall[] }
IScenarioRunContext { target, fixtureDirectory: string; runCommand: IToolCommand }
IScenarioResult     { id, fixture: string; row: ContractRow; isPassed: boolean; failures: string[] }
ScenarioRunService.run(loaded: ILoadedScenario, context: IScenarioRunContext): Promise<IScenarioResult>
```

The constants are `fixtureHostSuffix = '.conformance.invalid'` and `scenarioTimeoutMs = 60_000`.

**Pinned:**
1. A divergence that names `context.target` throws `ScenarioInvalidException`.
2. Start the server.
3. Run the driver with the run key `<row>--<id>`. The options and calls pass through **unmapped** (D77),
   and the environment is exactly `client.env`.
4. Stop the server in a `finally`.
5. Fail the scenario, with the output excerpt, when there is no report, the report fails
   `driverReportSchema`, the exit is non-zero, or the driver timed out.
6. Otherwise, the failures are `compare`'s.

**Tests.** A fake runner fetches the real server, as an SDK would, and returns a canned report.
- `a passing scenario has isPassed true, and its port refuses connections afterwards`;
- `the input holds the server origin, .conformance.invalid, and the neutral options and calls unchanged`;
- `the environment is exactly client.env`;
- `an invalid report fails with 'invalid driver report' and the excerpt`;
- `a timed-out driver fails with 'driver timed out after 60000 ms'`;
- `exit code 3 fails, naming the code`;
- `a divergence naming typescript throws ScenarioInvalidException`;
- `an unexpected request fails a scenario whose report matches`;
- `the server is stopped when the runner throws`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(conformance): run one scenario against a driver`.

### Task 18: Core's `runConformance` (F20, D70, D78)

**Files** (`packages/core/src/`):
- **Create:**
  - `interfaces/i-conformance-request.ts`, `i-conformance-report.ts` and `i-build-with-model.ts`;
  - `constants/isolated-environment-keys.constant.ts` and `conformance-concurrency.constant.ts`;
  - `exceptions/conformance-fixture-build.exception.ts` (`conformanceFixtureBuild`, exit 1) and
    `conformance-driver-missing.exception.ts` (`conformanceDriverMissing`, exit 2);
  - `services/child-process.driver-runner.ts` and `services/conformance-runner.service.ts`.
- **Modify:**
  - `i-build-run.ts`, adding `model: ISdkModel | null`, and `build.service.ts`;
  - `i-child-process-request.ts`, adding `isEnvironmentIsolated: boolean`. Every existing caller passes
    `false`. Find them with `grep -rln outputLimitChars`: `check-command-runner.service.ts`,
    `child-process.service.spec.ts`, `apps/cli/src/services/cli-program.service.spec.ts`,
    `test/e2e/e2e-support.ts`, `test/parity/parity-workspace.ts` and `test/benchmark/measure-cli.ts`.
    Foundation task 6's `launch()` keeps the inherited environment;
  - `env.service.ts` and `child-process.service.ts`;
  - `i-stainlex-core.ts`, `core.module.ts` and `index.ts`;
  - `package.json` and `tsconfig.build.json`, adding `@stainlex/conformance`, and `pnpm-lock.yaml`
    through `pnpm install`.
- **Placement.** Add the row `.driver-runner.ts` → `services`.

**Interfaces:**

```
IConformanceRequest { target: string; scenarioIds: readonly string[] | null }
IConformanceReport  { target: string; results: IScenarioResult[]; isFailing: boolean }
IBuildWithModel     { outcome: IBuildOutcome; model: ISdkModel | null }
IStainlexCore.runConformance(request: IConformanceRequest): Promise<IConformanceReport>
BuildService.buildWithModel(request: IBuildRequest): Promise<IBuildWithModel>    // as lintCollectingInputs
EnvService.resolveIsolatedEnvironment(variables): NodeJS.ProcessEnv
resolveConformanceConcurrency(cpus: number): number                              // min(4, max(cpus − 1, 1))
```

**Pinned:**
- **The isolated environment** (D70 layer 4) keeps only `PATH`, `SYSTEMROOT`, `TEMP` and `TMP`, matched
  case-insensitively, plus `variables`. `EnvService` stays the only reader of `process.env`.
- **`ChildProcessDriverRunner`:**
  - it writes `<directory>/runs/<runKey>/input.json`;
  - it runs `process.execPath` with `command`, its `args`, then the input and report paths. The child is
    isolated, with `outputLimitChars` 2000;
  - it returns the report's text, or `null`;
  - it uses core's single `ChildProcessService`, so `stop` and `kill` reach its children.
- **`ConformanceRunnerService.run`:**
  1. Find the driver, or throw `ConformanceDriverMissingException`.
  2. Load the scenarios and filter them by `scenarioIds`. An unknown id becomes the failed result
     `no scenario has this id`.
  3. For each fixture, **once and serially**:
     - `buildWithModel` from `fixturesDirectory/<name>`, with `failOn: error` and `isTestStepSkipped: true`.
       A failing outcome or a null model throws `ConformanceFixtureBuildException`, naming the fixture and
       its first Error or Fatal;
     - remove `conformance/`, `build/` and `runs/` under `builtFixturesDirectory/<name>`. `sdk/` stays
       with the output writer (Review Focus 4);
     - write `driver.files(model)`;
     - run `compileCommand`, resolved by `CheckCommandRunnerService.resolveInstalledPath`, under the check
       timeout. If it fails, the same exception carries the excerpt.
  4. Run the scenarios, at most `resolveConformanceConcurrency(availableParallelism())` at once.
  5. Return the results in path order.

**Tests:**
- **Environment.**
  - `the isolated environment keeps PATH and SYSTEMROOT and drops HTTP_PROXY, HTTPS_PROXY, NO_PROXY and
    NODE_OPTIONS`;
  - `an isolated child does not see a parent's HTTP_PROXY`.
- **Build and runner.**
  - `buildWithModel returns the write stage's model, and null when the run stopped earlier`;
  - `the runner writes runs/<key>/input.json, passes both paths after args, and returns report.json or null`.
- **`ConformanceRunnerService`**, with fakes:
  - `two scenarios on one fixture build it once`;
  - `a failing build throws ConformanceFixtureBuildException naming the fixture`;
  - `an unknown target throws ConformanceDriverMissingException`;
  - `conformance/, build/ and runs/ are cleared before writing`, in a temporary directory;
  - `at most resolveConformanceConcurrency(n) run at once`;
  - `results come in path order`;
  - `an unknown id is a failed result`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(core): run conformance scenarios against fixtures built by the pipeline`.

### Task 19: The `basic` fixture, the smoke scenario and the M2a conformance entry (F20)

**Files:**
- **Create:**
  - `packages/conformance/fixtures/basic/{openapi.yml, stainless.yml, .stainless/workspace.json}`;
  - `scenarios/harness/harness-smoke-1.yml`, as on the plan page;
  - `test/e2e/m2a-conformance.e2e.spec.ts`.
- **Dated appends:**
  - [code conventions](../conventions/code-conventions-v1.md) §1: the three suffix rows, the
    `IDriverRunner` binding, the `conformance/` template rule, and `scenarios/`, `fixtures/` and
    `.fixtures/` outside placement;
  - [architecture v2](../architecture-v2.md): conformance's edges, including `config`.
- **Status note.** [F20](../../02-spec/f20-target-contract.md) gets a dated note: the minimal harness is
  built, and acceptance comes in M2b.

**Pinned:**
- **The fixture.**
  - `environments` is `{ production: https://api.conformance.invalid, sandbox:
    https://sandbox.conformance.invalid }`.
  - The option `api_key` is bearer, with `read_env: CONFORMANCE_API_KEY`.
  - It has three methods: `accounts.retrieve` (`get /accounts/{account_id}`), `create` (`post /accounts`)
    and `list` (`get /accounts`). `list` uses a `cursor` scheme in the form
    `pagination.acceptance.spec.ts` builds (`after` → `next_cursor`).
  - `package_name` is `conformance-basic`, and `output_path` is set as
    [Adding a scenario](m2a-harness-plan-v1.md#adding-a-scenario) says.
- **The e2e spec.**
  - It runs `runConformance({ target: 'typescript', scenarioIds: null })` once, in `beforeAll`. The hook
    and every `it` take `testTimeoutMs` from `test/e2e/e2e-support.ts`, because Vitest's 10 s hook default
    is shorter than a fixture build.
  - It lists `packages/conformance/scenarios/*/*.yml` synchronously and has one `it` per id, each
    expecting `failures` to equal `[]`.
  - `every listed scenario has a result` checks the report against the listing.
  - `a second run in the same checkout passes` (Review Focus 4).

- [ ] **Step 1:** Write the e2e first. **Step 2:** With no fixture yet,
  `pnpm build && pnpm vitest run --project e2e test/e2e/m2a-conformance.e2e.spec.ts`; FAIL.
- [ ] **Step 3:** Add the fixture and the scenario. **Step 4:** Both `it`s PASS on Node 24. Then run the
  plan-end gates:
  - `pnpm check` exits 0;
  - `pnpm test:parity` gives 42 passed and 2 skipped;
  - `python tools/verify-wiki.py` reports PASS.
- [ ] **Step 5:** Commit `test(conformance): add the basic fixture, the smoke scenario and the M2a conformance entry`.
