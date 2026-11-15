---
title: Code conventions (v1)
status: enforced from M0 (phase 1)
derived_from: Amethyst/wiki/07-implementation/conventions/code-conventions-v1.md
---

# Code conventions

Stainlex is an open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. **Read this page before writing a file.** It answers three questions
mechanically: *where does this go*, *how big may it get*, and *what will fail if I get it wrong*.

These conventions are adopted from Amethyst, the role-model project in this workspace, and adapted for
a CLI and library rather than a NestJS service. Every rule is checked by `pnpm check`. None of them is a
preference.

> **The one rule behind all of it.** When a check fails, the fix is to **extract a well-named unit**.
> Never an `eslint-disable`, never a raised threshold. A suppressed cap is a file nobody will ever split.

---

## 0. Two kinds of TypeScript live in this repository

| Kind | Where | Rules |
|---|---|---|
| **Generator source** | every `packages/*/src/**` and `apps/*/src/**` | **This page**, in full |
| **SDK runtime files** | `packages/targets/*/runtime/**` | **Not this page.** These files are copied into customers' SDKs, with only two placeholder class names renamed, so they follow the shape of Stainless's published SDKs (lithic-node v0.143.0 for TypeScript). Their names, file sizes and layout are part of the public surface that parity protects ([P2](../../01-principles/principles.md), [D15](../../06-decisions/decision-log.md)). |

Applying generator rules to runtime files would break users. For example, renaming `ClientOptions` to
`IClientOptions` would change a public type, and splitting `core/` to meet the 300-line cap would move a
public import path. So the runtime trees get their **own ESLint block**:
- correctness rules stay on: no `any`, `no-floating-promises`, `strict-boolean-expressions`;
- naming and size rules are off;
- they are excluded from the placement checker.

Generated output (an SDK written to an `output_path`) is not in this repository at all, and is checked
only by the target's own `scripts/lint`.

---

## 1. Where a file goes

Placement follows from the filename. `tools/check-file-placement.mjs` enforces it inside every
`packages/*/src` and `apps/*/src`. The table below **is** the rule; the checker only reads it back.

| Filename | Folder | Holds |
|---|---|---|
| `*.service.ts` | `services/` | logic |
| `*.<role>.ts` implementing a port, e.g. `typescript.writer.ts`, `prism.mock-server.ts` | `services/` | an adapter. Its suffix is the port's role noun, as in Amethyst's `env-secret.provider.ts` |
| `*.clock.ts`, `*.random.ts` | `services/` | the `IClock` and `IRandom` adapters: `system.clock.ts`, `crypto.random.ts` |
| `*.formatter.ts` | `services/` | an `IFormatter` adapter, e.g. `prettier.formatter.ts` |
| `*.file-system.ts` | `services/` | an `IFileSystem` adapter, e.g. `node.file-system.ts` |
| `*.remote-document-fetcher.ts` | `services/` | an `IRemoteDocumentFetcher` adapter, e.g. `node.remote-document-fetcher.ts`: the one networked path, behind `--allow-remote-refs` (D35) |
| `*.file-watcher.ts` | `services/` | an `IFileWatcher` adapter, e.g. `node.file-watcher.ts`: the file-change events behind `lint --watch` |
| `*.git-host.ts` | `services/` | an `IGitHost` adapter, e.g. `local.git-host.ts`: the forge for a laptop with no forge, M6b |
| `*.registry-publisher.ts` | `services/` | an `IRegistryPublisher` adapter, e.g. `npm.registry-publisher.ts`: one registry's publish workflow and script, M6b |
| `*.review-request-host.ts` | `services/` | an `IReviewRequestHost` adapter for a forge that has no release host, e.g. `gitlab.review-request-host.ts`: merge requests, their one marked note and reviewers, M6b |
| `*.spec-support.ts` | `services/` | a helper shared by several specs, e.g. `acme-fixture.spec-support.ts` |
| `*.port.ts` | `ports/` | adapter interfaces. The file name is the interface minus `I`, kebab-cased: `ITargetWriter` → `target-writer.port.ts` |
| `i-*.ts` | `interfaces/` | `I`-prefixed interfaces |
| `*.enum.ts` | `enums/` | enumerations |
| `*.exception.ts` | `exceptions/` | typed domain exceptions |
| `*.schema.ts` | `schemas/` | JSON Schemas, bound to their interface with Ajv's `JSONSchemaType<I…>` |
| `*.constant.ts` | `constants/` | shared constants, declared once |
| `*.module.ts` | the package's `src/` root | the package's wiring: one function that constructs its services with constructor injection |
| `*.spec.ts` | beside its subject | tests |
| `index.ts` | the package's `src/` root | the package's public exports. Nothing else is importable from another package |

**Create a folder only when you have a file for it.** Adding a suffix means adding a row to the checker's
table, not inventing a folder in a pull request.

**There is no dependency-injection framework.** Amethyst gets its wiring from Nest. Stainlex is a CLI, so
each package's `*.module.ts` exports a `create…Module()` function that builds its services, and
`packages/core` has the one **composition root** that joins them. Services receive collaborators through
their constructor, typed by interface. They never construct them.

## 2. How big it may get

These are the same numbers as Amethyst, from the `budget` object at the top of `eslint.config.mjs`. Blank
lines and comments do not count.

| Limit | Production | Tests |
|---|---|---|
| Lines per file | **300** | 800 |
| Lines per function | **60** | 400 |
| Statements per function | **15** | 60 |
| Cyclomatic complexity | **8** | — |
| **Cognitive complexity** | **10** | — |
| Nested block depth | **3** | — |
| Nested callbacks | **3** | 6 |
| Parameters | **4** | — |

| Cap you hit | What it usually means | Fix |
|---|---|---|
| Lines per file | the class does more than its name says | split it by responsibility |
| Lines per function or statements | several steps in one place | extract each step as a named method |
| Cognitive complexity | nesting | guard clauses and early returns |
| Parameters | the arguments travel together | give them an `I`-prefixed interface |

## 3. Rules that change what you write

- **Interfaces are `IPascalCase`; enums and type aliases are `PascalCase`.** This is enforced by
  `naming-convention`.
- **No `any`, and no unsafe member access, assignment, return or argument.** A shape that crosses a
  boundary gets an `I`-prefixed interface.
  - `unknown` is legitimate only when it is narrowed immediately. Parsed YAML and JSON are `unknown`
    until Ajv validates them against a `JSONSchemaType<I…>`, and after that they are typed.
  - No unnecessary `as`.
- **`strict-boolean-expressions`, `no-unnecessary-condition`, `switch-exhaustiveness-check` and
  `no-floating-promises`** are all on, for the same reasons Amethyst gives.
- **No `console.*` and no direct `process.stdout` / `process.stderr`**, except in
  `apps/cli/src/services/*reporter*` and `apps/action/src/services/*reporter*` (the action's reporter, accepted in M6 task 585). Diagnostics are data, and one reporter renders them
  ([P6](../../01-principles/principles.md)).
- **No `process.env` outside `EnvService`** (`packages/core/src/services/env.service.ts`) and the
  env schema it will validate against. Configuration arrives typed and validated.
  - M0 declares no environment variables of its own, so `packages/core/src/schemas/env.schema.ts` does
    not exist yet. `EnvService` only passes stainlex's environment on to child processes.
  - The first variable stainlex reads creates that schema, with its default. ESLint already exempts
    both files.
- **No clock, randomness, locale or OS-path leak into output** ([P3](../../01-principles/principles.md)).
  - Time and randomness reach services only through the injected `IClock` and `IRandom` ports.
  - Scheduling timers (`setTimeout`, `clearTimeout`) are allowed where timing never reaches output, such as `lint --watch`'s debounce or a child process's timeout. `IClock` governs any time that reaches output.
  - Output paths are POSIX inside the pipeline. The file writer is the only place that converts them for
    the operating system.
  - Collections in the SDK model are ordered arrays, never `Map` iteration order or object-key order.
- **No hosted-Stainless identifiers in product source or emitted output**: `stainless-sdks`,
  `pkg.stainless.com`, `STAINLESS_API_KEY`, `stainless-app[bot]`. This is checked by
  `tools/check-no-hosted-stainless.mjs`, the same way Amethyst greps for customer terms. Header names
  such as `X-Stainless-*` are wire-protocol parity and are exempt by an explicit allow-list
  ([F18](../../02-spec/f18-escape-hatches.md)).
- **`eslint-disable` is itself an error** when it suppresses nothing.

## 4. Errors

These follow Amethyst's `DomainException` pattern, with CLI exit codes standing in for HTTP status.

- **Diagnostics are not exceptions.** A finding about the user's spec or config is an `IDiagnostic`
  added to the collector, and the run continues ([F4](../../02-spec/f04-diagnostics.md)).
- **A Fatal diagnostic stops the run.** The stage that raises it throws `PipelineStoppedException`,
  which carries that diagnostic. The CLI renders it and exits `1`.
- **Every deliberate failure extends `DomainException`.** That means a stable `code` and an `exitCode`
  (`1` diagnostic or failed step, `2` invalid usage). The message is resolved before it is thrown.
  - No bare `Error` and no inline error strings scattered through the code.
  - New exceptions live in `exceptions/`, one per file.
- **Anything else is an internal fault and exits `3`** ([F42](../../02-spec/f42-stainlex-cli.md)). This
  is the CLI's equivalent of Amethyst's "internal errors are 500, never 502/503". A bug in stainlex must
  never be reported as a problem with the user's input.

## 5. Formatting, comments, logging

- **Formatting.** Prettier owns it, and `eslint-config-prettier` is loaded last. Two-space indent, single
  quotes, trailing commas, semicolons, LF endings, 100 columns. `.gitattributes` forces `eol=lf`, so a
  Windows checkout cannot change the bytes stainlex writes.
- **Comments.** Comment the **why**, never the what.
  - Every exported class, method and interface gets detailed JSDoc: a description, `@param`,
    `@returns`, and `@remarks` wherever a caller needs a constraint or the reason a decision went this
    way.
  - A rule without its reason gets deleted by the next person.
- **Logging.**
  - The generator logs **anomalies only**, as diagnostics.
  - Progress output is the reporter's job, and only under `--format pretty`.
  - `--debug` adds stack traces for exit `3`; it never adds noise to a successful run.

## 6. Compilation and tests

- Each package compiles with `tsc -b` from `tsconfig.base.json`, which is Amethyst's base with `target`
  and `lib` set to ES2024 for Node 24 ([D19](../../06-decisions/decision-log-phase-1.md)).
- **Tests are Vitest.** Unit tests sit beside their subject as `*.spec.ts`.
- **End-to-end tests** live in `test/e2e/`. They run the CLI against fixtures in `test/fixtures/`.
- Fixture names may be realistic; product source may not hard-code them.
- **The generated SDK's checks run with stainlex's own toolchain**, at the same versions the SDK's own
  `package.json` declares. The check runner resolves `tsc` and Jest from stainlex's installation, and
  runs them with check-only configs held **outside the SDK tree** that point at that toolchain by
  absolute path. Prism has no check config: the mock-server adapter resolves it. Nothing links
  `node_modules` into the SDK. The end-to-end suite therefore needs no network
  after one `pnpm install`.

## 7. Supply chain

`pnpm-workspace.yaml` carries Amethyst's four settings unchanged, because stainlex writes code that ships
into other companies' products:

| Setting | Effect |
|---|---|
| `minimumReleaseAge: 10080` | no version published within the last seven days |
| `trustPolicy: no-downgrade` | fails when a package's provenance is weaker than its last release |
| `blockExoticSubdeps: true` | transitive dependencies come from the registry only |
| `allowBuilds` | an install script runs only if the package is named there |

## 8. The gates

| Command | Catches |
|---|---|
| `pnpm harness` | misplaced files; hosted-Stainless identifiers; a runtime file importing generator code |
| `pnpm lint` | every rule and cap in §2–§3 (runs `harness` first) |
| `pnpm typecheck` | types |
| `pnpm test` | unit behaviour |
| `pnpm test:e2e` | the CLI end to end on fixtures, including the generated SDK's own tests against the mock server |
| `pnpm check` | all of the above. **Run it before asking for review** |

`pre-commit` runs `lint-staged`, which is fast enough that nobody bypasses it. `pre-push` runs
`pnpm check`.

## Amendments after M0 (2026-10-29)

Corrected in place where the page was wrong about what M0 built. Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- §0: runtime files are written fresh to lithic-node's public surface, not copied from it, and ship
  with two placeholder class names renamed (G20).
- §1: rows for the `.clock`, `.random`, `.formatter`, `.file-system` and `.spec-support` suffixes
  (G46), which M0 files already used.
- §3: there is no `env.schema.ts` yet; `EnvService` is a pass-through.
- §6: checks resolve the toolchain from stainlex's own installation through configs outside the SDK
  tree (G42).

## Errata (M1a)

- §1: a row for the `.remote-document-fetcher.ts` suffix, the `IRemoteDocumentFetcher` adapter
  (M1a spec plan, Task 10).

## Ratified after M1b (2026-11-05): a memo on a stateless service

Decided by the user on 2026-11-05 (M1b names page, decision M6; [D57](../../06-decisions/decision-log-phase-1.md)).
Services are stateless, so a shared service may hold no mutable state of its own. One exception is
ratified: a service may keep a `WeakMap` memo only when all three conditions hold.

| Condition | Why |
|---|---|
| The memoised function is **pure**: the same input always gives the same result. | A memo of anything else would make output depend on call order, which breaks determinism ([P3](../../01-principles/principles.md)). |
| The memo is **keyed by an immutable input object**, such as the SDK model. | A `WeakMap` entry is released with its key, and an immutable key means a hit can never be stale. |
| The memo is the service's **only state**. | A second field makes the service stateful, and the exception no longer describes it. |

Three services use it today: `TypePositionService`, `MemberExclusionService` and `NamingOverrideService`.
A service that needs anything else (a counter, a cache keyed by a string, a memo of an impure call) is
not covered by this ruling. Compute the value once in the caller and pass it in.

## Related

- [Naming conventions](naming-conventions-v1.md): what to call things, once you know where they go
- [Phase 1 plan](../phase-1-plan-v1.md): §5, the engineering-standards table these conventions implement
- [Architecture v2](../architecture-v2.md): the packages and their ports

## Amendment, 2026-11-06 (M2a step 0, D61, D71)

This amends §0 above; the text above stays as written.
- The runtime reference is `@anthropic-ai/sdk` 0.85.0 (D61), not lithic-node v0.143.0.
- "Copied into customers' SDKs, with only two placeholder class names renamed" now reads: **copied with three
  placeholder names renamed** (`StainlexClient`, `StainlexError`, and `BaseStainlexClient` to `Base<Client>`),
  **and one templated file**. The templated file is `client-base.ts`, whose named value slots the writer fills
  from the SDK model and writes into the generated `src/client.ts`; it is never shipped as its own file.
- The runtime ESLint block also covers `client-base.ts`.
- The §1 rows for the new adapter suffixes, and their placement checks, are added by the M2a harness plan;
  the sentence on several `*.module.ts` files a package is added by foundation task 3, below.

## Amendment, 2026-11-06 (M2a foundation task 3, R33)

This amends the §1 `*.module.ts` row; the text above stays as written. A package whose wiring passes the file
cap splits it across several `*.module.ts` files at `src/`, each exporting one `create…` function. Only the
entry module (`create…Module`) is exported from `index.ts`. The placement checker already accepts any
`*.module.ts` at a package root, so it does not change. `sdk-model` is the first split:
`sdk-model-schema.module.ts` exports `createSchemaModelServices`.

## Amendment, 2026-11-06 (M2a foundation task 6, ledger issue P-flake)

This amends §6 and §8; the text above stays as written. **A spec that starts a real process through
`ChildProcessService` (`run` or `launch`), Prism included, and then waits on it against a clock (a start-up
limit, a command time limit, a kill grace, a "within N seconds" assertion) is listed in `processSpecs` in
`vitest.config.ts`.** That list is the `unit-process` Vitest project, and `unit` excludes it. `pnpm test` (so
`pnpm check`) and every package's `test` script run both projects. `unit-process` runs after every `unit`
file has finished (`sequence.groupOrder: 1`), one file at a time in a single fork.

- **Why:** under the parallel `unit` run, the tsc-compiling acceptance specs take every core. A Prism start
  or a Jest run then outlasted its limit, and `prism.mock-server.spec.ts` and
  `check-command-runner.service.spec.ts` timed out in 2 of 3 full runs while passing alone. Raising the
  limits would only hide that.
- **Not listed:** a spec that runs a process to completion only for its output, under no limit of its own
  beyond the project `testTimeout` (30 s). Examples are `spawnSync` of tsc in a target acceptance spec and a
  `tools/` script. Those specs stay parallel, because they are the CPU load, not its victims, and listing them
  would serialise several minutes of compiling (about 700 s of test time across the target acceptance specs).
  Their exposure is the 30 s `testTimeout` alone. If one of them ever times out in a full run, the remedy is
  to cap `unit`'s worker count (`poolOptions.forks.maxForks`), not to list it here or raise the timeout.
  **Amended 2026-11-06 (M2 overnight decision OD-3):** the `unit` `testTimeout` is 90 s. The cap-the-workers
  remedy assumes the suite's own workers are the load; with several M2 worktrees building and testing on one
  machine the load is external, a 20 s tsc compile measured 36 s, and capping `unit` would not help. A hung test is
  still caught, 60 s later.
- **Ctrl-C under a test runner (POSIX).** A process started through `ChildProcessService` leads its own
  process group, so a terminal's Ctrl-C does not reach it. The CLI ends it: its first SIGINT or SIGTERM
  calls `stop` (`stopAll`), and a repeat calls `kill` (`killAllNow`) (`CliProgramService.runStoppingOnSignals`,
  covered by `cli-program.service.spec.ts`). A test harness has no such handler, so an interrupted
  `unit-process`, e2e or parity run on Linux or macOS can leave Prism or a check command running. Kill it by
  hand. Windows is unaffected.
- **The mock-server package spawns nothing** (G47-I6). Its spec uses a fake `IProcessLauncher`. Real Prism
  is exercised in `@stainlex/core`, which binds the launcher (`prism-launch.acceptance.spec.ts`).

## Amendment, 2026-11-07 (M2a harness task 19)

This amends §1; the text above stays as written. The rows below are already in
`tools/check-file-placement.mjs` (harness tasks 11, 16 and 18); this page now states them.

| Filename | Folder | Holds |
|---|---|---|
| `*.scripted-server.ts` | `services/` | an `IScriptedServer` adapter, e.g. `node.scripted-server.ts` in `@stainlex/conformance`: the localhost server a conformance scenario scripts |
| `*.conformance-driver.ts` | `services/` | a target's `IConformanceDriver` (the writer-kit port), e.g. `typescript.conformance-driver.ts` |
| `*.driver-runner.ts` | `services/` | an `IDriverRunner` adapter, e.g. `child-process.driver-runner.ts` |

- **`IDriverRunner` is bound in core.** The port lives in `@stainlex/conformance`
  (`ports/driver-runner.port.ts`); `createStainlexCore` binds it to `ChildProcessDriverRunner`, which runs the
  driver through core's single `ChildProcessService`, so `stop` and `kill` reach it.
- **`packages/targets/*/conformance/` is a template, under the runtime rule.** It holds a target's
  conformance driver, compiled beside a generated SDK where no `@stainlex/*` package exists. Like
  `runtime/`, it is exempt from the placement table, and a non-spec file there may import no `@stainlex/*`
  package and nothing outside its own `conformance/` tree. Its specs are exempt, as under `src/`.
- **Data, not source, sits outside placement.** `packages/conformance/scenarios/<row>/<id>.yml` (the
  scenarios), `packages/conformance/fixtures/<name>/` (the fixtures: `openapi.yml`, `stainless.yml` and
  `.stainless/workspace.json`) and `packages/conformance/.fixtures/` (the SDKs and drivers built from them on
  every run, git-ignored, D78) are not under `src/`, so the placement table does not apply to them; the
  checker also skips any `.fixtures` directory. Their layout is the scenario loader's rule, on the
  [harness plan](../phase-1/m2a-harness-plan-v1.md#adding-a-scenario).
## Amendment, 2026-11-07 (M2b step 0, task 60)

This amends §0 (**SDK runtime files**); the text above stays as written, as does the
[2026-11-06 amendment in architecture v2](../architecture-v2.md#amendment-2026-11-06-m2a-step-0-d61-d71).
- The runtime files that are **templated** rather than copied byte for byte are, after M2b: `client-base.ts` and
  `internal/utils/query.ts` (M2a), and `internal/uploads.ts` and `core/streaming.ts` (M2b). See the
  [architecture v2 amendment of the same date](../architecture-v2.md#amendment-2026-11-07-m2b-step-0-task-60).
- A templated runtime file follows §0's runtime ESLint block like any other runtime file: correctness rules on,
  naming and size rules off, excluded from the placement checker.

## Amendment, 2026-11-13 (M4 task 327, D103 items 9 and 10)

This amends §8; the text above stays as written. **`pnpm check` needs uv, Python and Go**, and runs the Python and
Go walking skeletons end to end. Two gates are added:

| Command | Catches |
|---|---|
| `pnpm check:toolchains` | a missing uv, Python or Go, or a uv that cannot find the skeleton's Python (3.12, the wheelhouse's ABI). Each is one `Toolchain/NotFound` line with its install hint, and the step exits 1. It runs inside `pnpm check`, after `pnpm build` (it uses core's `ToolchainService`, the lookup the product uses) and before `pnpm test`, because the unit suite already needs Go |
| `pnpm check:matrix` | the skeletons across the runtime matrix: Python 3.9 and 3.14 × Pydantic v2 and v1 (v1 on 3.14 skipped: Pydantic v1 does not support it), and Go 1.22.12 (the `go 1.22` directive a new SDK declares) and 1.27.3. **Not part of `pnpm check` or the pre-push hook.** |

- **One version per language in `pnpm check`.** It runs `test/e2e/m4-python-skeleton.e2e.spec.ts` on Python 3.12 ×
  Pydantic v2 and `test/e2e/m4-go-skeleton.e2e.spec.ts` on the `go` on `PATH` (1.27.3), offline, from the seeded
  caches. A missing cache fails naming `pnpm seed:python` or `pnpm seed:go`; nothing in a check reads the network.
- **The matrix cells are declared once**, in `matrixLegs` (`tools/check-matrix.mjs`). Each cell runs its skeleton spec
  in its own Vitest process, with the cell in `STAINLEX_MATRIX_PYTHON`, `STAINLEX_MATRIX_PYDANTIC` or
  `STAINLEX_MATRIX_GO` (`GOTOOLCHAIN=go<version>`, read from the seeded module proxy). Before a cell runs, its
  interpreter is looked up offline: `uv python find` for a Python, and for a Go version, the `go` on `PATH` or its
  `golang.org/toolchain` module in the seeded cache. A missing one fails that cell with `Toolchain/NotFound` and its
  install hint; every other cell still runs and is reported, and the command exits 1 if any cell failed.
- **On 2026-11-13 the matrix is red by design** until M5 seeds its interpreters: Python 3.9 and 3.14 are not
  installed (M5 design §3.0.6 seeds them), and the Go 1.22.12 toolchain module is not yet seeded (M5 task 465). Go
  1.27.3 passes. M5 tasks 426 and 465 make the cells green by extending `matrixLegs` and the seeds, not the runner.
- `.husky/pre-push` is unchanged: it runs `pnpm check`.

### The specs that were timing-sensitive under load (M4 task 327)

This also amends §6 and the 2026-11-06 P-flake amendment, whose rule stands: a timeout from **load** is fixed by
capping workers, never by raising a limit. Three causes were found and fixed at the source:
- **A PID file read before it held the PID.** The process-kill specs (core `child-process.service.spec.ts`, the CLI's
  SIGINT/SIGTERM specs) waited for a child's PID file to exist, then read it. `writeFileSync` creates the file before
  it writes, so a loaded machine let the spec read `''`, PID `0` (7 of 200 polls on 2026-11-13). The children now
  write a temporary file and rename it into place. The core spec also fails a child that ended without a PID with
  how it ended (a spawn error), not as a PID that never came.
- **A spawn Node throws on.** Node throws, rather than emits, every spawn failure but `EACCES`, `EAGAIN`, `EMFILE`,
  `ENFILE` and `ENOENT`, and Windows reports a refused `CreateProcess` as `EPERM`. `ChildProcessService.run` then
  rejected and `launch` threw, against their contracts; both now report it as the outcome's `spawnError`, or as a
  launch already exited with the reason. Why Windows refuses the spawn under load is not known.
- **A Go command that compiles is genuinely slow on a cold Go build cache**, not starved: on 2026-11-13, idle, the Go
  surface reader's first `go run` took 23 s and `go vet` over the client-core SDK 55 s, which load has pushed past
  the unit project's 90 s. Those specs alone take `goColdBuildTimeoutMs` (300 s, `test/support/go-build-limit.mts`),
  the Go reader's own cold-cache limit. This is the one kind of spec that may raise its limit, because the work
  itself, not the load, is slow.

The process-timeout spec keeps its 3 s limit, on a fake clock (`vi.useFakeTimers` for `setTimeout` only) that the
spec advances once the child has recorded its grandchild. On a real clock a loaded machine could reach 3 s before the
child had started, so the child's readiness no longer depends on the limit. The fix round of 2026-11-13 replaced a
first fix that had raised the limit to 15 s, which this amendment's rule forbids.

## Amendment, 2026-11-14 (M5 task 473)

This amends the §1 table; the text above stays as written. A new adapter suffix, `*.test-value-type-reader.ts`, goes
in `services/`. It holds a target's `ITestValueTypeReader`, the writer-kit port the test-value deriver reads a
target's types through, for example `typescript.test-value-type-reader.ts`. The placement checker has the row.

## Amendment, 2026-11-14 (M5 task 474)

This amends the 2026-11-06 amendment (M2a foundation task 3); the text above stays as written. A package may export,
beside its entry `create…Module`, one more `create…Module` from its own `*.module.ts` when the consumers that wire it
are built before the entry module is. `writer-kit`'s `test-value.module.ts` exports `createTestValueModule(target)`:
every target's own module wires the test-value deriver through it, and the target modules are the `writers` that
`createWriterKitModule` takes, so the deriver cannot ride in the entry module. One factory replaces the three copies
of the wiring that task 473 left (its review, minor 5), and its return type `ITestValueModule` is a production
interface, replacing the spec-only `ITestValueDeriverSetup` (minor 6). The placement checker already accepts any
`*.module.ts` at a package root, so it does not change.

## Amendment, 2026-11-15 (M6 task 561)

This amends the §1 table; the text above stays as written. A new adapter suffix, `*.merge-grammar.ts`, goes in
`services/`. It holds an `IMergeGrammar`, the port the AST merge (F37) parses a language through, for example
`typescript.merge-grammar.ts`; `tree-sitter.merge-grammar.ts` is the base class the web-tree-sitter grammars share.
The placement checker has the row.

## Amendment, 2026-11-15 (M5 task 426)

This amends the 2026-11-13 amendment; the text above stays as written. Each Python cell of `pnpm check:matrix` runs
the conformance gate (`m5-python-conformance.e2e.spec.ts`), with the cell in `STAINLEX_PYTHON_VERSION` and
`STAINLEX_PYDANTIC_MAJOR` (proposed names), which replace the unread `STAINLEX_MATRIX_PYTHON` and `_PYDANTIC`. Core
reads them, the conformance driver and the target-python process specs follow them, and a bad value exits 2.
