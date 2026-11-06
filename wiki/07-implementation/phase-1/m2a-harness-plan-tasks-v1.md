---
title: M2a harness plan tasks (v1) — tasks 10–14
version: 1
status: draft — awaiting approval
milestone: M2a
---

# M2a harness plan tasks (v1): tasks 10–14

These are the task bodies of the [M2a harness plan](m2a-harness-plan-v1.md), on their own page for the page
budget. The plan page holds:
- the goal and the Global Constraints;
- the cross-plan assumptions, cited here as "assumption *n*";
- the Review Focus;
- the [scenario format](m2a-harness-plan-v1.md#the-scenario-format);
- the names to confirm.

Paths are under `packages/conformance/src/` unless another package is named.

Each task ends with its five steps as checkboxes, in the M1 plans' form: failing tests, FAIL, implement,
PASS with `pnpm check`, one commit.

### Task 10: The `@stainlex/conformance` package, the scenario format and its loader (F20)

**Files:**
- **Package.** Create `packages/conformance/{package.json, tsconfig.json, tsconfig.build.json}`, shaped
  like `packages/mock-server`'s. The dependencies are `@stainlex/{config, diagnostics, source-positions,
  writer-kit}` and `ajv ^8.20.0`. Update `pnpm-lock.yaml` with `pnpm install`. No third-party package is
  new to the repository.
- **Source.** Create:
  - `index.ts`;
  - `conformance.module.ts`, whose `createConformanceModule(yamlSourceService)` returns
    `{ scenarioLoaderService }`, extended by Tasks 11 and 17;
  - the six enums, the format interfaces, `ILoadedScenario` and `IConformanceModule`;
  - `schemas/scenario.schema.ts`, `constants/gap-tolerance.constant.ts`,
    `constants/conformance-paths.constant.ts`, `exceptions/scenario-invalid.exception.ts` and
    `services/scenario-loader.service.ts`.
- **Ignores.** `.gitignore`, ESLint's `ignores` and `.prettierignore` each add
  `packages/conformance/.fixtures/`. `.fixtures` joins `skippedDirectories` in
  `tools/check-file-placement.mjs` and `tools/check-no-hosted-stainless.mjs`.
- **Tests.** `services/scenario-loader.service.spec.ts`, with its inputs in
  `test/fixtures/conformance/loader/`, and `tools/harness.spec.ts`.

**Interfaces:**
- `ScenarioLoaderService.loadAll(scenariosRoot: string, fixturesRoot: string): Promise<ILoadedScenario[]>`,
  sorted by POSIX path (P3).
- The constants `scenariosDirectory`, `fixturesDirectory` and `builtFixturesDirectory`, each from
  `new URL('../../<dir>/', import.meta.url)`, so `src/` and `dist/` agree.
- `ScenarioInvalidException extends DomainException`, with code `scenarioInvalid` and exit 2. Its message
  is `<path>:<line>:<column>: <reason>`, with the path relative to the repository.

**Pinned:**
- **Parsing.** YAML goes through `YamlSourceService.parse`. Ajv instance paths, syntax errors and duplicate
  keys are all located through `positionOf`.
- **The schema** is a `SchemaObject`, compiled by `ajv.compile<IScenario>()` (assumption 7), with
  `additionalProperties: false` on every object.
- **After the schema**, the loader checks:
  - that every id is unique across rows;
  - that the fixture exists;
  - that there is one outcome per call;
  - that every index is within bounds.

**Tests:**
- `loads harness/a.yml as row harness, id a, sorted by path`;
- `a schema error reports retries/bad.yml:4:7 and /calls/0/mode`;
- `a YAML syntax error is a ScenarioInvalidException with exit code 2`;
- `a row folder that is not a ContractRow is refused`;
- `one id under two rows is refused, naming both paths`;
- `a fixture with no fixtures/<name>/stainless.yml is refused`;
- `mode abortAfterMs without abortAfterMs is refused, and so is concurrency on an await call`;
- `a matcher with two keys is refused`;
- `two calls with one outcome are refused`;
- `sameAs 3 against two expected requests is refused`;
- `a divergence for ruby with editions [ruby.2025-10-08] loads`, which is F20 acceptance 3's format;
- `the placement checker ignores .ts files under packages/conformance/{scenarios,fixtures,.fixtures}/`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** `pnpm vitest run --project unit packages/conformance tools`; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(conformance): add the scenario format and its located loader`.

### Task 11: The scripted server: routing, `respond`, `delayHeaders` and the request log (F20)

**Files:**
- **Create:**
  - `ports/scripted-server.port.ts` and `ports/monotonic-clock.port.ts`;
  - `services/performance.clock.ts` and `services/node.scripted-server.ts`;
  - `interfaces/i-scripted-server-handle.ts` and `i-recorded-request.ts`;
  - `constants/scripted-server.constant.ts`.
- **Module.** It adds `scriptedServer: new NodeScriptedServer(new PerformanceClock())`.
- **Placement.** The row `.scripted-server.ts` → `services` goes in `tools/check-file-placement.mjs`, with
  its `tools/harness.spec.ts` case.

**Interfaces:**

```
IScriptedServer.start(routes: readonly IScriptedRoute[]): Promise<IScriptedServerHandle>
IScriptedServerHandle { origin: string; listRecordedRequests(): readonly IRecordedRequest[]; stop(): Promise<void> }
IRecordedRequest { method, path, rawQuery, body: string; headers: Record<string, string>;
                   receivedAtMs, connectionIndex: number; isUnmatched: boolean }
IMonotonicClock.nowMs(): number    // PerformanceClock wraps performance.now()
```

The constants are `scriptedServerHost = '127.0.0.1'` and `unmatchedRequestStatus = 599`.

**Pinned:**
- **Binding.** The server binds `127.0.0.1:0`.
- **Routing.** A route matches the upper-cased method and the exact pathname.
- **Recording.**
  - A request is stamped on Node's `request` event. Its body is then read in full.
  - Header names are lower-cased. Repeated headers are joined with `, `.
  - `connectionIndex` counts `connection` events.
- **Fresh connections.** Every response carries `connection: close`.
- **Unmatched requests.** An unknown route, or a request beyond a route's queue, gets
  `599 {"error":"unmatched"}`. It is recorded with `isUnmatched: true`.
- **Delay.** `delayHeaders` waits `delayMs`, then responds.

**Tests:**
- `origin matches ^http://127\.0\.0\.1:\d+$`;
- `respond 200 {a: 1} answers application/json {"a":1}`;
- `rawBody is sent as is with the scripted headers`;
- `503, 503, 200 answer in order with connectionIndex 0, 1 and 2` (Review Focus 2);
- `an unscripted path gets 599 and is recorded as unmatched`;
- `a fourth request to a three-response route gets 599`;
- `receivedAtMs comes from the injected clock` (a fake returning 10, then 20);
- `delayHeaders 300 delays the response head at least 300 ms` (measured with `performance.now()`);
- `a request is recorded with lower-cased headers, rawQuery a=1&a=2 and its body`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(conformance): add the scripted server with respond and delayHeaders`.

### Task 12: Failure actions, and a stop that never hangs (F20)

**Files:** Modify `services/node.scripted-server.ts` and its spec.

**Pinned:** Each action is recorded.
- **`hang`** writes nothing.
- **`resetSocket`** calls `request.socket.resetAndDestroy()`, which sends an RST.
- **`refuse`** calls `request.socket.destroy()` after the request head, which sends a FIN (assumption 7).
- **`stop()`** calls `server.closeAllConnections()`, then `close()`. It is idempotent.

**Tests:**
- `hang: a fetch with AbortSignal.timeout(200) rejects with TimeoutError, and the request is recorded`;
- `stop resolves within 1000 ms with a hang socket open` (Review Focus 6);
- `resetSocket: the fetch rejects and resetAndDestroy was called` (a socket spy);
- `refuse: the fetch rejects, and destroy was called but not resetAndDestroy`;
- `stop twice resolves twice`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(conformance): add the hang, reset and refuse actions`.

### Task 13: The request-log comparison and the driver report schema (F20)

**Files:**
- Create `interfaces/i-driver-report.ts`, `i-driver-call-outcome.ts`, `i-driver-error.ts` and
  `i-driver-response.ts`.
- Create `schemas/driver-report.schema.ts` and `services/request-log-comparison.service.ts`.
- Past 250 counted lines, split the outcome half into `services/outcome-comparison.service.ts`.

**Interfaces:**

```
IDriverReport      { outcomes: IDriverCallOutcome[]; requestedOrigins, refusedOrigins, faults: string[] }
IDriverCallOutcome { result?: JsonValue; error?: IDriverError; response?: IDriverResponse; runs?: IDriverCallOutcome[] }
IDriverError       { kind: ErrorKind; className, message: string; status: number | null; requestID: string | null }
IDriverResponse    { status: number; headers: Record<string, string> }
RequestLogComparisonService.compare(expectation: IScenarioExpectation,
  recorded: readonly IRecordedRequest[], report: IDriverReport): string[]   // [] means passed
```

**Pinned:**
- **Each failure is one sentence** naming the index and the field, for example `request 1 header
  idempotency-key: expected the value of request 0 ('k1'), got 'k2'`.
- **Three things always fail** (localhost layer 5):
  - an unmatched request;
  - a refused origin (`the driver refused origin http://example.com`);
  - a fault (`driver fault: <text>`).
- **`className`** is never compared.

**Tests** (table-driven):
- **Counts.** `expected 3 requests, recorded 2`; `request 2 was unmatched: GET /nope`.
- **Matchers.**
  - Every header matcher passes, and fails with its exact message.
  - A query matcher uses `getAll`: `a=1&a=2` fails `equals: '1'`.
  - `rawQuery` is exact.
- **Bodies.** `json` ignores key order; `text` is exact; `empty` means zero bytes.
- **Order.** `requestOrder: any` matches one to one.
- **Gaps.**
  - `backoff` 500: 350 and 750 pass; 349 and 751 fail.
  - `directed` 1000: 975 and 1250 pass; 974 and 1251 fail.
- **Outcomes.**
  - The result is deep-equal.
  - Kind and status are compared.
  - An expected error that came back as a result fails.
  - `runs` are compared entry by entry.
  - The response status and headers are compared.
- **Origins and faults.** `origins` is an exact list. A refused origin fails, and so does a fault.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`.
- [ ] **Step 5:** Commit `feat(conformance): compare the request log, gaps and outcomes`.

### Task 14: The driver port and the TypeScript driver's `await` mode, guard and error kinds (F20, D69, D70)

**Files:**
- **Writer-kit.**
  - Create `interfaces/i-tool-command.ts`, `i-conformance-name-map.ts`, `i-conformance-name-pair.ts`,
    `i-conformance-method-name.ts` and `ports/conformance-driver.port.ts`.
  - `i-target-check-command.ts` extends `IToolCommand`, keeping only `step`. Export the new names from
    `index.ts`.
- **The template tree.** Create `packages/targets/typescript/conformance/`:
  - `tsconfig.json`, with `runtime/tsconfig.json`'s flags;
  - the entry, `src/driver.ts`;
  - `src/fetch-guard.ts`, `src/call-runner.ts` and `src/error-kind.ts`;
  - `src/interfaces/i-*.ts`;
  - specs beside them.
- **Typecheck.** The package's `typecheck` adds `tsc -p conformance/tsconfig.json`.
- **Placement.**
  - In `tools/check-file-placement.mjs`, `packages/targets/*/conformance/` follows the runtime rule: no
    `@stainlex/*` import, and no import from outside its tree.
  - Specs are exempt, as under `src/`.
  - Add a `tools/harness.spec.ts` case.
- **Lint.** ESLint's `projectService` finds `conformance/tsconfig.json` as it finds `runtime/tsconfig.json`.
  The tree takes the strict tier, not the runtime block, because it never ships. `pnpm lint` passes on it.

**Interfaces** (writer-kit):

```
IToolCommand { command: string; args: readonly string[] }           // ITargetCheckCommand extends it
IConformanceDriver {
  readonly target: string;
  files(model: ISdkModel): readonly IOutputFile[];   // relative to the fixture root, beside sdk/
  readonly compileCommand: IToolCommand | null;      // a package bin specifier, resolved like a check command;
                                                     // null for a target that runs its sources
  runCommand(directory: string): IToolCommand;       // an absolute script, run with process.execPath;
}                                                    // the runner appends <input.json> <report.json>
IConformanceNameMap    { clientOptions, requestOptions: IConformanceNamePair[]; methods: IConformanceMethodName[] }
IConformanceNamePair   { neutral, target: string }
IConformanceMethodName { neutral: string; memberPath, positionalArguments: string[]; hasParamsArgument: boolean }
```

**Pinned:**
- **Startup.**
  - `driver.ts` takes its input from `argv[2]` and writes its report to `argv[3]`.
  - It reads `<root>/conformance/name-map.json`, where the root is `__dirname` up three levels.
  - It installs the guard first, and only then runs `await import(<root>/build/sdk/src/index)`.
- **Running.** It runs the calls in order and writes an `IDriverReport`. It exits 0, because call errors
  are outcomes.
- **The guard** (D70 layer 3) replaces `globalThis.fetch`:
  - it records each origin once, in first-use order;
  - for a hostname ending in `fixtureHostSuffix`, it swaps in the scheme, host and port of
    `serverOrigin` and keeps the path and query;
  - any other origin goes to `refusedOrigins`, and the fetch rejects with
    `TypeError('conformance: refused origin <o>')`.
- **The client** is built once, as `new (default export)(options)`, with the options mapped through
  `clientOptions`. If the constructor throws, no call runs, and every call's outcome is that error,
  classified as below. A `<Client>Error` is `client`. This is how an F10 scenario expects a missing
  required option.
- **The call.**
  - The driver walks `memberPath` and calls the method on its owning resource.
  - The positional values come first, in `positionalArguments` order.
  - When `hasParamsArgument` holds, the remaining `args` follow as one object keyed by wire name, which is
    what `toPropertyKey` writes.
  - The request options come last, mapped through `requestOptions`.
- **Faults.** An unknown target or option is a fault, and its call does not run.
- **Error kinds,** from the prototype chain, in this order:
  1. `APIUserAbortError` is `abort`;
  2. `APIConnectionTimeoutError` is `timeout`;
  3. `APIConnectionError` is `connection`;
  4. `APIError` with a numeric `status` is `status`;
  5. anything else is `client`.
- **`requestID`** is the error's own string `requestID`, else `null`.
- **The `await` result** is `JSON.parse(JSON.stringify(value ?? null))`.

**Tests:**
- `the guard rewrites https://api.conformance.invalid/accounts?a=1 to <server>/accounts?a=1 and records the origin`;
- `the guard refuses http://example.com/x and records it` (Review Focus 3);
- `await calls retrieve('acc_1', options) without a params argument, and retrieve('acc_1', {page_size: 2}, options) with one`;
- `error kinds: timeout before connection, abort before status, 404 is status 404, TypeError is client` (Review Focus 1);
- `a constructor that throws gives every call the error outcome, kind client, and runs no method`;
- `an unknown target is a fault, and no method runs`;
- `an unknown request option is a fault`;
- `the placement checker refuses @stainlex/sdk-model in conformance/src/`.

- [ ] **Step 1:** Write the failing tests above. **Step 2:** Run them; FAIL.
- [ ] **Step 3:** Implement. **Step 4:** PASS; `pnpm check`; `pnpm test:parity`, unchanged because `ITargetCheckCommand` keeps its shape.
- [ ] **Step 5:** Commit `feat(writer-kit,target-typescript): add the conformance driver port and the await mode`.

Tasks 15–19 continue on the [second tasks page](m2a-harness-plan-tasks-2-v1.md).
