---
title: M10 CLI target design (v1) — F30, the generated Go CLI
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M10
---

# M10 CLI target design

This page describes what milestone M10 of **stainlex** must deliver. Stainlex is the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. M10 builds
[F30, the CLI target](../../02-spec/f30-cli-target.md): a Go command-line tool for the customer's API, generated
by wrapping the Go SDK that [F23](../../02-spec/f23-go.md) writes ([phase 3 plan](../phase-3-plan-v1.md) §5).

The task table is on its own page: [M10 design, tasks v1](m10-cli-design-tasks-v1.md). The design argues from
[F30](../../02-spec/f30-cli-target.md), the [CLI target reference](../../03-stainless-reference/targets/cli.md),
[raw 06 §10](../../99-method/raw/06-spec-targets-workflow-research.md), the cli rows of
[key mapping, targets](../../04-migration/key-mapping-targets.md) (rows 252–266) and
[key mapping, resources](../../04-migration/key-mapping-resources.md) (rows 106–109),
[F29](../../02-spec/f29-terraform.md) (the shared Go plumbing keys) and the code at `origin/main` `62180c5b`.

**Why a draft.** No pinned tree holds a generated CLI (plan §1.1). Every shape below is cited or **UNCONFIRMED** and
listed in §5 with the M8 task that settles it. The task plan follows the M8 gate and `cli-output-observed-v1.md`.

---

## 1. Goals and non-goals

**Goals.**
1. A shipped `cli` target: a writer and its language profile in `packages/targets/cli`, `go` required.
2. The command tree, flags, stdin bodies, file arguments and multipart uploads that F30 lists.
3. The seven output formats, GJSON transforms, error output, and the target and method defaults.
4. Lazy pagination into a pager, SSE output, the global flags, and credentials from `read_env`.
5. The `explore` terminal UI, shell completion and man pages, all deterministic (P3).
6. goreleaser publishing, a Homebrew cask and notarisation checks, on local fakes only (P8); a CLI conformance
   driver; `f30-acceptance-1` to `-5`.

**Non-goals.** Linux packages (F30); the Go SDK's own behaviour (F23); hosted pieces (P8); parity proof (M12).

---

## 2. Inputs from M8

M8 lands every seam M10 uses. The canonical signatures are on the
[M8 design appendix](m8-design-appendix-v1.md) §B, and M10 adopts them unchanged; a later change to §B is a dated
note there and here.

### 2.1 Tasks 721 and 722: the model types

Adopted from appendix §B.1–B.2. `goSdkOptions` is one schema object shared by `targets.terraform.options` and
`targets.cli.options` (`packages/config/src/schemas/targets-config.schema.ts:132`), so the model shares it too:
`IGoSdkDependencyModel` (the four `go_*` options), which F29 later extends instead of a parallel one.
`ICliTargetModel` extends it and `IConfiguredTargetModel` with `edition` (absent means `cli.2025-10-08`),
`binaryName?` (the writer resolves the repository-name default), `productionRepo?` and the three default formats
typed `CliOutputFormat`. `ISdkModel.cliTarget` is `ICliTargetModel | null`. Publishing keys stay on the existing
`IRegistryPublishingModel` list (F39), not on this interface.

`IMethodModel.cli: IMethodCliModel` is always present, with `isEnabled: boolean` (the config key stays
`cli.enabled`; default `true`, [cli.md](../../03-stainless-reference/targets/cli.md), resolved from the schema),
`filter?: string` and `format?: CliOutputFormat`. Resources get no CLI field: no `resources.*.cli` key exists in the
reference.

**The method-level `jsonl`.** The method-level `cli.format` choice lacked `jsonl`
(`packages/config/src/schemas/resources-config.schema.ts:136`), matching the reference, which F30 overrides: stainlex
accepts `jsonl` at both levels (UNCONFIRMED conflict). M8 task 722 adds it; M10 needs no schema change.

### 2.2 Task 726: the placement exception and the naming API

`tools/check-file-placement.mjs` lets a target import only `@stainlex/sdk-model` and `@stainlex/writer-kit`
(`targetAllowedPackages`). It checks package specifiers, not symbols. And `packages/targets/go/src/index.ts`
exports none of the naming API today. So "naming API only" is enforceable only like this (M8 task 726, §B.5):
- target-go adds a subpath export, `@stainlex/target-go/naming`, in its `package.json` `exports`;
- the placement rule allows exactly that specifier, and only from `packages/targets/cli/src/`;
- `@stainlex/target-go` itself stays forbidden to every target.

What the CLI needs through that subpath, read from the code:

| Export | Where | Why the CLI needs it |
|---|---|---|
| `GoNamingService` | `src/services/go-naming.service.ts` | The one source of Go names |
| — `.toModelWithDeclaredClassNames(model)` | same | Must run first, as the Go writer does, or every name below drifts from the SDK's |
| — `.toExportedName(name, ctx)` | same | The client's resource field (`client.Accounts`, `go-client-file.service.ts:320`) and param fields |
| — `.toServiceName(path, ctx)` | same | The service type a sub-resource hangs off |
| — `.toMethodName(name, ctx)` | same | The SDK method a command calls |
| — `.toParamsTypeName(...)`, `.toMethodResponseTypeName(...)` | same | Building params and reading the response |
| — `.toEnumConstantName(...)` | same | Enum flag values, if commands pass typed constants |
| — `.toOptionFunctionName(option, ctx)`, `.toEnvironmentFunctionName(...)` | same | `option.With…` calls for `--base-url` and environments |
| `ModulePathService.resolveModulePath`, `.requireModuleIdentity` | `src/services/module-path.service.ts` | The default `go_sdk_package` and the import path |
| `SurfaceSelectionService.selectSurface`, `.resolveNamingContext` | `src/services/surface-selection.service.ts` | v1 and v2 name some things differently |
| `IGoNamingContext`, `GoSurface` | `src/interfaces/`, `src/enums/` | The naming context type |
| `goAutoPagingSuffix`, `goStreamingMethodSuffix`, `isStreamOnly` | `src/constants/go-pagination.constant.ts`, `go-streaming.constant.ts` | `ListAutoPaging`, `CreateStreaming` |

The CLI never re-derives a Go name. Decision 1 weighs this against moving Go naming into a shared package.

### 2.3 Task 727: the package scaffold

M8 creates `packages/targets/cli` (`@stainlex/target-cli`, name confirmed on the names page, task 735) with a
`preview` `CliWriter` registered in `createTargetModules` (`packages/core/src/target-build.wiring.ts`). M10 fills
it and flips it to `shipped` in task 835. `target-dependencies.constant.ts` already maps `cli` to `go`.

### 2.4 Task 728: the CLI driver protocol

The driver protocol is unchanged: `input.json` in, `report.json` out (`child-process.driver-runner.ts`,
`driver-report.schema.ts`). M8 task 728 closes two gaps (§B.4):
- **One fixture, two writers.** The Go driver writes one SDK under `sdkDirectoryName` (`sdk-go`) and wires it with
  `require <path> v0.0.0` and `replace <path> => ../sdk-go` (`go.conformance-driver.ts`). The CLI driver needs the
  harness to write the Go SDK and the CLI side by side, with the Go driver's `fixtureOverlayDefault`
  (`stainlex.invalid/fixtures/<fixture>`) applied to the Go SDK too. `IConformanceDriver` gains the optional
  `dependencyTargets` (`['go']`); the harness writes each under its own driver's `sdkDirectoryName`. The CLI
  driver's one build variant, `v2`, has empty options; the harness builds each dependency with that dependency
  driver's variant of the same name, so `go` gets Go's `v2` (`enable_v2: true`; decision 3).
- **N/A by reason.** `TargetExceptionKind.notApplicable` exists. M10 adds one entry per inexpressible scenario
  (§3.15), never a blanket skip.

### 2.5 Tasks 719 and 712: the Go library seeds and pins

`tools/seeds/go-modules.txt` already pins `github.com/tidwall/gjson@v1.18.0` (GJSON transforms) and
`gopkg.in/yaml.v3@v3.0.1` (YAML stdin and output). 719 seeds only the rest: the CLI framework, the TUI and its
dependencies, and any completion or man generator. 712 (stack decisions v6) names them from 708's evidence. Every
library in §5 is **assumed**, not chosen.

---

## 3. Workstreams

### 3.1 The writer and its language profile

- `CliWriter implements ITargetWriter`: `target = 'cli'`, `releaseState` preview until 835,
  `languageProfile = CliLanguageProfile`.
- `inspect(model)` runs `CliUnwritableShapeFinder` (§3.5) and the prerequisites:
  - `targets.go` present and its module identity resolvable (`requireModuleIdentity`); `targets.go.production_repo`
    null is a Warning (stainlex's choice: grid sets it null with `cli` on; "public" cannot be checked offline, P8;
    the Stainless consequence UNCONFIRMED, 711);
  - the Go surface (decision 3).
- `write(model, ctx)` takes the Go-named model (`toModelWithDeclaredClassNames`), builds the command tree (§3.4),
  and returns the generated files, the copied `runtime/` files and the package files.
- **F34 for a binary.** `artefactSupport.writtenArtefacts` is `readme`, `license` and `organisationFiles`, never
  `apiMd`. The README comes from `readmeSectionPlan` and `renderReadmeSection`: install (Homebrew, `go install
  …/cmd/<binary>@latest`, release binaries), usage, formats, credentials from `read_env`, and completion. Its exact
  sections follow 708. Profile members for artefacts the CLI never writes (`renderApiMd*`) return empty.
- `runtime/` holds the fixed Go files (input, output, pager, explorer). M8 task 727 already lists it in
  `apps/action/tools/ship-assets.mjs`, which lists every target runtime directory.

### 3.2 The generated layout

Each line is cited from [cli.md](../../03-stainless-reference/targets/cli.md) or F30, or marked.

| Path | What | Source |
|---|---|---|
| `cmd/<binary>/main.go` | Entry point, so `go install …/cmd/<binary>@latest` works | F30 Layout |
| `pkg/cmd/<resource>.go` | One file per resource: its commands and sub-resource groups | F30 Layout |
| `pkg/cmd/cmd.go` | The root command, global flags, `$client` methods | file name UNCONFIRMED (708) |
| `scripts/run` | Runs the CLI from the repo; `@manpages` writes `man/man1/` | cli.md, Man pages and Local testing |
| `scripts/bootstrap`, `lint`, `test`, `format` | As the Go SDK's (`go-scripts.constant.ts`) | UNCONFIRMED (708) |
| `.goreleaser.yml` | Release builds, archives, cask, notarize | F30 Layout; shape UNCONFIRMED (709) |
| `man/man1/*.1` | Produced by `scripts/run @manpages` or the release build | cli.md; committed or not UNCONFIRMED (709) |
| completion scripts | bash, zsh, fish; bundled with Homebrew installs | cli.md; location UNCONFIRMED (709) |
| `go.mod` | The CLI module, requiring the Go SDK | §3.3 |
| `README.md`, `LICENSE`, `.github/workflows/*` | F34, F38, F39 | §3.1, §3.13 |

### 3.3 Module and Go SDK plumbing

- **The CLI's own module path.** `go_module_path_override`, else `github.com/<org>/<repo>` from
  `targets.cli.production_repo`, by the same rule as `ModulePathService` (no `/vN` suffix, UNCONFIRMED as for Go).
- **What it requires.** `go_sdk_package`, else the Go SDK's module path (`resolveModulePath(goTarget)`), at
  `go_sdk_version`. The Stainless default for an absent version is UNCONFIRMED (stainless-v0 sets `v0.30.0`).
  Proposed: the Go SDK's current version from the release manifest (F38); decision 9.
- **`go` directive.** `go_language_version`, else `1.22` (cli.md: Go 1.22 or later to build locally).
- **Same-repo and offline builds.** The shipped `go.mod` names a real version and no `replace`. Tests and the
  conformance driver never edit it: they write a throwaway sibling module or overlay that adds
  `replace <sdk> => ../sdk-go`, the pattern the Go driver already uses, and build with the seeded `GOMODCACHE`,
  `GOPROXY=off` and `GOFLAGS=-mod=mod` from `tools/seeds/go-environment.json`. Whether a `replace` in a copy of
  `go.mod` or a `go.work` is cleaner is settled in 732's walking skeleton.
- **No `go.sum`**, as the Go SDK (M5 decision 10): `scripts/bootstrap` runs `go mod tidy`.

### 3.4 The command tree and naming

- **Shape.** `<binary> <resource> [<sub-resource> …] <method>`. `$client` methods are top-level commands
  ([cli.md](../../03-stainless-reference/targets/cli.md), Command shape).
- **Names.** Command and flag names are kebab-case (`current-status`, `--full-name`) [cli.md]. Kebab comes from the
  config's snake name, through the SDK model's casing, so `custom_casings` apply.
- **Calls.** Each command calls the Go SDK method by the names in §2.2: `client.<Resource>.<Sub>.<Method>(ctx, …)`.
  Whether commands build typed params or pass the body through `option.WithJSONSet` / `option.WithRequestBody`
  (both in `runtime/common/option/requestoption.go`) is UNCONFIRMED (708); §5 row 11.
- **Collisions.** A sub-resource and a method with the same kebab name under one parent is an Error naming both,
  unless 708 shows a rule. `--help` works at every level [cli.md]; `cli.enabled: false` writes no command.

### 3.5 Parameters to flags

- **Scalars** become `--kebab-name value`; booleans are flags. **Enums** list their values in `--help` and reject
  others (rejection UNCONFIRMED).
- **Nested objects** become dotted flags: `--name.full-name` [cli.md]. **Arrays**: repeated flag or one
  comma-separated value, UNCONFIRMED (§5 row 2). Deep nesting is meant for stdin [cli.md, Requirements].
- **Required parameters**: missing ones fail before any request, unless stdin supplies them.
- **Path, query, header and body** parameters are all flags; whether path parameters are also positional is
  UNCONFIRMED (708). The generated command routes each flag to its location.
- **Unsupported methods** raise a Warning and omit the method [cli.md, Unsupported cases]:
  - `CLI/UnsupportedMethodType` for non-HTTP methods (webhook unwrap, WebSocket, per stainlex's reading);
  - `CLI/UnsupportedCookie` for cookie parameters;
  - `CLI/UnsupportedContentType` for request content types the CLI cannot send.
  All three are already in `stainless-diagnostics.constant.ts:17-19`.

### 3.6 Stdin bodies and file arguments

- A JSON or YAML body on stdin is parsed and merged with the flags [cli.md, Input]. Which wins on a clash is
  UNCONFIRMED (§5 row 12); the assumption is that a flag overrides the same stdin path.
- `@path` loads a file, also inside JSON or YAML values. For JSON endpoints the CLI sniffs the file: text is sent as
  a string, binary as base64 [cli.md]. `@file://` forces text and `@data://` forces base64 (F30). `\@` escapes a
  literal leading `@`, at top level and inside values.
- Sniffing is deterministic: a fixed rule (valid UTF-8 and no NUL byte means text), recorded on the names page and
  replaced by 708's rule if it differs.

### 3.7 Multipart uploads

A multipart endpoint's file parameter takes `@path` and sends the file as a part with its base name
(F30 acceptance 3: `--file @./a.png`). It reuses the Go SDK's multipart encoding; the CLI only opens the file.

### 3.8 Output, transforms, errors and defaults

- `--format` takes `auto`, `json`, `jsonl`, `yaml`, `raw`, `pretty` or `explore`; `auto` means `json` [cli.md].
- `--transform` applies a GJSON expression; `--transform-error` applies one to error responses [cli.md].
- `--format-error` overrides `default_error_format` (config reference, via [cli.md]); stainlex provides both error flags (F30).
- **Default precedence**, highest first: the flag; the method's `cli.format`; `default_json_get_format` for a GET
  returning JSON; `default_format`; `auto`. The middle order is from the reference's prose; exact ties
  UNCONFIRMED.
- `cli.filter` is the method's default GJSON filter; `--filter` overrides it (config reference, via [cli.md]).
- Colour and syntax highlighting only on a terminal; piped output is plain (TTY rule UNCONFIRMED, §5 row 14), so
  every test reads plain bytes.

### 3.9 Pagination, 429 and SSE

- A paginated list streams items lazily into the pager and fetches the next page as the user scrolls [cli.md],
  through the SDK's auto-pager (`…AutoPaging`). With `--format jsonl`, one item per line across pages
  (acceptance 1).
- 429 back-off follows the response headers [cli.md]. The Go SDK's retry already honours `Retry-After` (F11); the
  CLI adds nothing unless 709 shows its own loop.
- SSE: whether events print incrementally is UNCONFIRMED (cli.md, Open items). Assumed: one event per line as it
  arrives, through `ssestream` on v2.
- Raw binary downloads to a path (changelog 2026-03-03, via [cli.md], Maturity): flag name `--output` UNCONFIRMED (§5 row 10).

### 3.10 Global flags and credentials

- `--help`/`-h`, `--version`/`-v`, `--base-url`, `--format`, `--debug` [cli.md]; `--transform`,
  `--format-error`, `--transform-error` (F30). `--debug` maps to `option.WithDebugLog`; `--base-url` to
  `option.WithBaseURL`.
- Credentials come from the `read_env` variables [cli.md]. The Go SDK's client already reads them
  (`os.LookupEnv`, `go-client-file.service.ts:350`), so the CLI adds no credential flags unless 708 shows some.

### 3.11 The explore TUI

`--format explore` opens a terminal UI: vim or arrow keys navigate, `p` prints, `r` shows raw, `q` quits; it uses
`$PAGER`, default `less` [cli.md]. It lives in `runtime/`. Its model is tested by feeding a scripted key sequence
and asserting the rendered text, never a real terminal. Library: §5 row 6.

### 3.12 Completion and man pages

- bash, zsh and fish completion; man pages under `man/man1/` [cli.md]. The binary produces both from its command
  tree (`scripts/run @manpages`), not stainlex (decision 4).
- **Deterministic (P3).** Any date in a man page header comes from a fixed value (the release tag's date, or a
  constant when unreleased), never the clock. Commands and flags are emitted in tree order, which the writer
  fixes. Acceptance 5 builds twice and compares bytes.

### 3.13 The `cli.2025-10-08` edition

It is the only edition and the default [cli.md, Editions]; `edition-registry.constant.ts:268` already registers it.
The writer reads `model.cliTarget.edition`; nothing toggles on it yet; one test pins the default.

### 3.14 Publishing

- `GoreleaserRegistryPublisher implements IRegistryPublisher` in `packages/release`, registered for target `cli` in
  `createRegistryPublishers()`. Its `listFiles(model)` writes `.goreleaser.yml` and the publish workflow; its
  `listDoctorChecks(model)` returns the secrets below, each with `publish.release_environment`.
- **Homebrew.** A cask in `publish.homebrew.tap_repo`, with `homepage` and `description`; doctor check
  `HOMEBREW_TAP_GITHUB_TOKEN` [cli.md]. Cask, not formula (F30's ruling of the conflict; §5 row 9).
- **macOS.** `publish.macos` adds a `notarize` block and five doctor checks: `MACOS_SIGN_P12`,
  `MACOS_SIGN_PASSWORD`, `MACOS_NOTARY_KEY`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER_ID` [cli.md]. What `true`
  does with no secrets is UNCONFIRMED; stainlex's doctor fails and names each missing one.
- **Versions and assets.** release-please versions the CLI repo (F38); goreleaser uploads its own archives to the
  GitHub release. The action's `release` mode must not upload them twice through `IReleaseHost.uploadAsset`.
- **Local fakes only.** Tests assert the YAML, run `bin/check-release-environment` with fake variables, and run
  the action's `release` mode against `LocalGitHost`. Nothing runs goreleaser or reaches a real tap (P8).
- No generated file names a Stainless host; the guard (730) runs on CLI output.

### 3.15 Generated tests and the CLI conformance driver

- **Generated tests.** `pkg/cmd/*_test.go`, in the shape 708 observes (UNCONFIRMED), run against the mock server
  by `scripts/test`.
- **The driver** (`CliConformanceDriver`). A small Go program in `packages/targets/cli/conformance/` that reads the
  `ICliCommandMap` the writer emits (appendix §B.4), built in `prepareCommands` next to the CLI binary; `runCommand` is
  `builtBinary` (decision 5). For each scenario call it:
  - maps `target` (`cards.list`) to argv (`cards list`) through the command map's `commandPath`;
  - maps `args`: path, query and header parameters to flags, the body to stdin JSON;
  - maps `client.env` to the process environment and `serverOrigin` to `--base-url`;
  - runs `await` with `--format json`, and `iterateAll` with `--format jsonl` (one item per line);
  - reads stdout as `result`; a non-zero exit with an error body becomes `IDriverError` of kind `status` with its
    status code. Mapping connection and timeout failures needs distinct exit codes or messages (§5 row 15).
- **The N/A rule** (`notApplicable`, with a reason per scenario), mechanical:
  - by call mode: `pages`, `concurrent`, `abortAfterMs`, `withResponse`, `webSocketSession` have no CLI form;
    `downloadToFile` until `--output` is settled;
  - by method type: methods omitted under `CLI/UnsupportedMethodType`;
  - by client option: an option with no CLI flag or environment variable (`max_retries`, `timeout`, custom
    headers) unless 708 shows one. Credential options map to their `read_env` variable and stay expressible.

| Row (`packages/conformance/scenarios/<row>/`) | Files (122) | Applies through the CLI |
|---|---|---|
| client | 12 | Base URL and env rows; option-only rows N/A |
| authentication | 11 | Yes, credentials via env; the `concurrent` scenario N/A |
| retries | 9 | Yes with default retries; the `max_retries` option row N/A |
| timeouts | 1 | N/A (timeout option) |
| idempotency | 2 | Generated keys yes; the request-option key N/A |
| pagination | 14 | 12 `iterateAll` yes; `pages` scenarios N/A |
| streaming | 20 | SSE `consumeStream` per 709; WebSocket scenarios N/A (UnsupportedMethodType) |
| uploads | 13 | Multipart and bodies yes; `downloadToFile` per §5 row 10 |
| errors | 6 | Status errors yes; `abortAfterMs` N/A |
| webhooks | 11 | N/A: webhook unwrap is not an HTTP command |
| escapeHatches | 8 | Mostly N/A (`withResponse`, request options); per 708 |
| serialisation | 14 | Yes |
| harness | 1 | Yes |

- **Build variants.** Pagination is `notWritten` on Go v1 today (e.g. `f13-acceptance-1.yml`). With decision 3,
  the CLI driver builds the v2 variant only.

---

## 4. Acceptance — the M10 gate

| Criterion | Proof |
|---|---|
| `f30-acceptance-1`: `accounts list --format jsonl` prints one object per line across pages | Pagination fixture, three pages, through the built binary; decision 7 on the server |
| `f30-acceptance-2`: `echo '{"name":"Jane"}' \| <binary> accounts create` sends that body | Scripted server asserts the JSON body |
| `f30-acceptance-3`: `files create --file @./a.png` uploads multipart | Scripted server asserts one part, its name and bytes |
| `f30-acceptance-4`: `cli.enabled: false` gives no command and no `--help` line | Writer output and the binary's `--help` |
| `f30-acceptance-5`: completion and man pages identical across two runs | Two builds, byte comparison |
| Conformance | The CLI driver green on every expressible scenario; each N/A reasoned |
| No hosted name | `check-no-hosted-stainless --sdk-output` on every CLI fixture |

---

## 5. Evidence-dependent items

Each is settled by the M8 observed pages (708 part 1, 709 part 2), the conflicts task (711) or the stack decision
(712). "What changes" is the cost of the assumption being wrong.

| # | Item | Assumed now | Settled by | What changes |
|---|---|---|---|---|
| 1 | The CLI library | A Go CLI framework with nested commands and generated completion (candidates `urfave/cli` v3 or `cobra`, UNCONFIRMED) | 708, 712, seeded by 719 | `pkg/cmd` templates, flag parsing, completion |
| 2 | Flag spelling for nested and array fields | Dotted nested (cited); arrays as a repeated flag | 708 | The flag mapper (task 806) |
| 3 | Error flag names | `--format-error` and `--transform-error`, `--filter` as `cli.filter`'s override | 711 | Global flags; README |
| 4 | `jsonl` at method level | Accepted at both levels (F30) | 711 | One schema choice; a Note if rejected |
| 5 | The pager | `$PAGER`, default `less`, only on a TTY | 709 | `runtime/` pager |
| 6 | The TUI library | A Go TUI framework (candidate `charmbracelet/bubbletea`, UNCONFIRMED) | 709, 712, 719 | `runtime/` explorer |
| 7 | Completion and man generator | Produced by the binary from its command tree, fixed date | 709 | Task 813; decision 4 |
| 8 | `.goreleaser.yml` shape | goreleaser v2 config: builds, archives, checksums, cask, notarize | 709 | Publisher templates |
| 9 | Cask versus formula | Cask (published `stl`, F30) | 709, 711 | Publisher block; F39 note |
| 10 | `--output` | Raw downloads to a path, flag name unknown | 709, 711 | One flag; `downloadToFile` N/A or not |
| 11 | How commands call the SDK | Typed params from flags, body overlay through request options | 708 | Task 804's core |
| 12 | Stdin and flag merge | A flag overrides the same stdin path | 708 | Input runtime |
| 13 | Path parameters | Flags only | 708 | Command signatures |
| 14 | TTY detection and colour | Plain when piped | 709 | Output runtime |
| 15 | Exit codes | Non-zero on any error; kinds from the error body | 708 | Driver error mapping |
| 16 | Generated test shape | `pkg/cmd/*_test.go` against the mock server | 708 | Task 816 |
| 17 | `go_sdk_version` default | The Go SDK's current version (decision 9) | 708, 711 | `go.mod` |

---

## 6. Decisions for the user and controller

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| 1 | The Go SDK's names in the CLI target | (a) placement exception: `targets/cli` imports `@stainlex/target-go/naming` only; (b) move Go naming into a shared package both import | **(a)**. (b) moves a 544-line service and its constants (initialisms, keywords, method names, pagination, streaming) and its census spec out of a shipped target, with a byte-identical Go output proof | (a) is one rule line to undo; (b) later is still possible behind the same exports |
| 2 | Where the CLI's Go module lives | (a) its own repo, `targets.cli.production_repo`; (b) a sub-module inside the Go SDK repo | **(a)**. stainless-v0 gives the CLI `stainless-api/stainless-api-cli`, distinct from `stainless-api/stainless-api-go`, and `binary_name` defaults to the repository name [cli.md]. F30's "public production repo" is the Go SDK's, which the CLI's `go.mod` requires | (b) would need a nested-module release flow that no evidence shows |
| 3 | Go surface | (a) v2 only, v1 an Error; (b) both | **(a)**. `stl` wraps a v2 SDK (`enable_v2: true` in stainless-v0); v1 writes no auto-pager today, so acceptance 1 cannot pass on v1 | A v1 customer waits for (b), one variant later |
| 4 | Who writes completion and man pages | (a) the binary at build time; (b) stainlex renders them as files | **(a)**, as cli.md's `scripts/run @manpages` shows; acceptance 5 runs the binary twice | (b) duplicates the CLI library's renderer and drifts from it |
| 5 | Conformance driver form | (a) a Go program that runs the binary per call; (b) a Node runner in core | **(a)**: same protocol and `builtBinary` kind as Go, and conformance code imports no generator code | (b) needs a new runner kind |
| 6 | Driver run variants | (a) one: scalar flags plus a stdin body; (b) two: all-flags and all-stdin | **(a)**; flag mapping is proved by generated tests and acceptance 2–3 | (b) doubles CLI conformance time |
| 7 | Acceptance 1's server | (a) the scripted server; (b) the F35 mock server (Prism), as F30 says | **(a)**, by a dated note on F30: F35 runs `prism mock` static and stateless (`prism.mock-server.ts:125-133`), so it returns one example per route and cannot script three distinct pages | None for users; one F30 line |
| 8 | Names | `@stainlex/target-cli`, `CliWriter`, `CliLanguageProfile`, `CliConformanceDriver`, `GoreleaserRegistryPublisher`, `ICliTargetModel`, `IGoSdkDependencyModel`, `CliOutputFormat`; stainlex-owned diagnostics (binary name unresolved, Go surface unsupported) need a prefix unlike Stainless's `CLI/` | **As listed**, suggest-and-confirm on the names page (735) | Renames before M12 |
| 9 | `go_sdk_version` when absent | (a) the Go SDK's current release version (F38 manifest); (b) require it | **(a)**, recorded UNCONFIRMED until 708 | A wrong pin fails `go mod tidy` loudly |

**Real configs.** stainless-v0 builds a CLI. Grid cannot: its `targets.go` has `production_repo: null` and no module
path, so `requireModuleIdentity` already refuses its Go SDK. Task 836 records that and promises no grid CLI.
