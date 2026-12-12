---
title: M8 evidence plan, tasks 2 (v1) — tasks 720–737, the seams, the skeletons and the close
version: 1
status: draft 2026-12-09, awaiting the user's approval
milestone: M8
---

# M8 evidence plan, tasks 2

This page continues the [M8 evidence plan](m8-evidence-plan-v1.md) for **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. The global constraints and the review
focus are on the main page and apply to every task here. The design is [M8 design](m8-design-v1.md) §3.4–3.5.

**Signatures.** The canonical bodies of every interface named below are in the
[design appendix](m8-design-appendix-v1.md) §B, and nowhere else. A Produces block pins each export to its package,
file and §B subsection; the M9 and M10 plans consume exactly those.

## Model and config seams

### Task 720: `ITypeScriptTargetModel`, `IMcpServerModel` and the MCP config (L)
- **Files.**
  - `packages/config/src/interfaces/`: `i-mcp-server-config.ts`, `i-mcp-oauth-resource-metadata-config.ts`,
    `i-mcp-code-exec-permissions-config.ts`, `i-mcp-oauth-authorization-flow-config.ts`,
    `i-mcp-server-publish-config.ts`, `i-mcp-docker-publish-config.ts`, `i-mcp-server-host-config.ts`;
    `i-typescript-options.ts` gains `mcp_server`. Exports in `index.ts`.
  - `packages/sdk-model/src/interfaces/`: `i-typescript-target-model.ts`, `i-mcp-server-model.ts`,
    `i-mcp-oauth-resource-metadata-model.ts`, `i-mcp-oauth-authorization-flow-model.ts`,
    `i-mcp-code-permissions-model.ts`, `i-mcp-docker-publishing-model.ts`; `i-sdk-model.ts` gains `typescriptTarget`
    (`cliTarget` is 721's).
  - `packages/sdk-model/src/services/target-option-model.service.ts`: `buildTargets` returns `typescriptTarget`;
    a private `buildMcpServer(config: IStainlessConfig, sdkPackageName: string): IMcpServerModel | null`. If the
    file would pass 300 lines, the MCP reading moves to `mcp-server-model.service.ts` in the same folder.
  - Every `ISdkModel` literal: let `pnpm typecheck` find each one; update each with `typescriptTarget: null`.
- **Behaviour.** `targets.typescript.options.mcp_server` (or `targets.node.options.mcp_server`, read as the same
  key) of `true` or an object gives a model; absent or `false` gives `null`. Defaults only with a source: both tools
  on, registry `docker.io`, package name `<sdk package>-mcp`. `publish.docker` as a string is the image name; as
  `true` with no name it stays `null` until 707 rules. Deprecated keys get no field. The keys stay
  `Config/NotYetHonoured` (M9 honours them).
- **Tests.** `it('builds a null typescriptTarget.mcpServer when mcp_server is absent')`;
  `it('builds defaults for mcp_server: true')`; `it('reads targets.node.options.mcp_server as the typescript key')`;
  `it('keeps isHttpGetAllowed null when allow_http_gets is unset')`; `it('reads publish.docker as a string image
  name')`. The determinism check, not a spec: `hash-build-output.mjs` before and after, then
  `compare-determinism.mjs` exits 0 (exact commands in the main page's global constraints), recorded in the ledger.
- **Commit:** `feat(sdk-model): the TypeScript target model and the MCP server options`.
- **Depends on:** —. **Consumes:** `IConfiguredTargetModel`, `ISharedPublishConfig`.
- **Produces** (canonical bodies in §B.1, §B.2):
  - `@stainlex/config`: `IMcpServerConfig`, `IMcpOauthResourceMetadataConfig`, `IMcpCodeExecPermissionsConfig`,
    `IMcpOauthAuthorizationFlowConfig`, `IMcpServerPublishConfig`, `IMcpDockerPublishConfig`,
    `IMcpServerHostConfig`; `ITypeScriptOptions.mcp_server`.
  - `@stainlex/sdk-model`: `ITypeScriptTargetModel`, `IMcpServerModel`, `IMcpOauthResourceMetadataModel`,
    `IMcpOauthAuthorizationFlowModel`, `IMcpCodePermissionsModel`, `IMcpDockerPublishingModel`;
    `ISdkModel.typescriptTarget: ITypeScriptTargetModel | null`.

### Task 721: `ICliTargetModel` and the CLI config (M)
- **Files.**
  - `packages/config/src/constants/target-schema-fragments.constant.ts`: `outputFormats` becomes `as const` (its
    `choice` callers still compile); `interfaces/`: `i-cli-target-config.ts`, `i-go-sdk-options-config.ts`,
    `i-cli-publish-config.ts`, `i-cli-homebrew-publish-config.ts`; the type `CliOutputFormatName` exported beside
    `outputFormats` (the config package has no `types/` folder);
    `i-targets-config.ts`: `cli?: ICliTargetConfig`.
  - `packages/sdk-model/src/enums/cli-output-format.enum.ts`; `interfaces/i-go-sdk-dependency-model.ts`,
    `i-cli-target-model.ts`; `i-sdk-model.ts` gains `cliTarget`, which the builder fills. Every `ISdkModel` literal:
    let `pnpm typecheck` find each one; update each with `cliTarget: null`.
- **Behaviour.** `targets.cli` present and not skipped gives a model; `edition` absent means `cli.2025-10-08`;
  everything else absent stays absent. Publishing keys are not modelled here (M10, on `IRegistryPublishingModel`).
- **Tests.** `it('builds a null cliTarget when targets.cli is absent')`; `it('reads binary_name, the formats and
  the go_* options')`; `it('defaults the edition to cli.2025-10-08')`; `it('builds stainless-v0 and grid')`.
- **Commit:** `feat(sdk-model): the CLI target model`.
- **Depends on:** 720. **Produces** (§B.1, §B.2): `@stainlex/config` `ICliTargetConfig`, `IGoSdkOptionsConfig`,
  `ICliPublishConfig`, `ICliHomebrewPublishConfig`, `CliOutputFormatName`; `@stainlex/sdk-model` `CliOutputFormat`,
  `IGoSdkDependencyModel`, `ICliTargetModel`, `ISdkModel.cliTarget: ICliTargetModel | null`.

### Task 722: method and resource MCP and CLI exposure (M)
- **Files.** `packages/config/src/interfaces/`: `i-resource-mcp-config.ts`, `i-method-mcp-config.ts`,
  `i-method-cli-config.ts`; `i-resource-config.ts` and `i-method-config.ts` gain `mcp`/`cli`;
  `schemas/resources-config.schema.ts`: `methodCli.format` gains `jsonl`. `packages/sdk-model/src/interfaces/`:
  `i-mcp-resource-exposure-model.ts`, `i-mcp-exposure-model.ts`, `i-method-cli-model.ts`; the resource and method
  model builders fill them.
- **Behaviour.** `isExposed` is false only when `mcp: false` sits on the method, its resource or an ancestor; tags,
  tool name and description come from the object form. `cli.isEnabled` defaults to true ([SCH]). Always present on
  every method and resource. `enable_all_resources` changes nothing here until 710's verdict lands as a dated note.
- **Tests.** `it('marks a method unexposed under a resource with mcp: false')`; `it('reads tags, tool_name and
  description')`; `it('defaults cli.isEnabled to true')`; `it('accepts cli.format: jsonl on a method')`;
  the determinism check as 720, recorded in the ledger.
- **Commit:** `feat(sdk-model): MCP and CLI exposure on methods and resources`.
- **Depends on:** 721. **Produces** (§B.1, §B.2): `IResourceMcpConfig`, `IMethodMcpConfig`, `IMethodCliConfig`;
  `IMcpResourceExposureModel`, `IMcpExposureModel`, `IMethodCliModel`; `IMethodModel.mcpExposure`,
  `IMethodModel.cli`, `IResourceModel.mcpExposure`.

## Package, release and docs seams

### Task 723: the TypeScript sub-package layout (M)
- **Files.** `packages/targets/typescript/src/constants/sdk-build-script.constant.ts`: a variant of
  `sdkBuildAllScript` (`scripts/build-all`, which already documents that the sub-package loop belongs there) with the
  `packages/*` build loop after `scripts/build`; `typescript-package-files.service.ts` picks it when
  `model.typescriptTarget?.mcpServer` is set (a new small service if the file would grow past its cap).
- **Behaviour.** In the shape 706 observes; until then design §3.2's isaacus facts: a standalone package with its own
  manifest and lockfile, built after the root by the loop. The loop goes in `scripts/build-all`, unless 706's evidence
  places it elsewhere, in which case 706 wins. No `packages:` list in `pnpm-workspace.yaml` unless 706 shows one.
  With `mcp_server` absent, nothing changes.
- **Tests.** `it('writes the packages build loop into scripts/build-all only when mcp_server is set')`;
  `it('keeps pnpm-workspace.yaml without a packages list')`; the determinism check as 720, recorded in the ledger.
- **Commit:** `feat(target-typescript): the sub-package build layout`. **Depends on:** 706, 720.
  **Consumes:** `IMcpServerModel`, 706's layout. **Produces:** the sub-package build layout M9 writes into.

### Task 724: release extra-files and the second npm publish (M)
- **Files.** `packages/sdk-model/src/interfaces/i-target-package-model.ts` (`directory`, §B.5) and the builder (the
  MCP package as a second `typescript` entry); `packages/release/src/services/npm.registry-publisher.ts` (every npm
  package; `contents: write` when an MCP package exists); `constants/npm-publish.constant.ts`;
  `release-config.service.spec.ts`, `extra-files-updater.service.spec.ts`; the publish-release check in the model
  builder or `release` reading, whichever owns `publish.release` today.
- **Behaviour.** The two-package workflow follows `is-ts publish-npm.yml:34-48@3c85fd3` and
  `scripts/publish-packages.ts:60`, unless 707 shows a newer shape. A single npm package writes today's bytes. A
  differing `mcp_server.publish.release.{branch, prerelease}` raises `Config/KeyNotApplicable` (Warning) naming the
  SDK's value.
- **Tests.** `it('publishes the root and packages/mcp-server in one workflow')`; `it('grants contents: write only
  with an MCP package')`; `it('writes today's workflow for one npm package')`; `it('bumps
  packages/mcp-server/package.json $.version from the isaacus config')`; `it('raises Release/ExtraFileMissing for a
  listed yarn.lock stainlex did not write')`; `it('still refuses a second release-please package')`;
  `it('warns when mcp_server.publish.release.branch differs from the SDK')`.
- **Commit:** `feat(release): publish the MCP package beside the SDK`. **Depends on:** 720. **Consumes:**
  `IMcpServerModel`, `NpmRegistryPublisher`, `ExtraFilesUpdaterService`, the isaacus pin.
- **Produces:** `ITargetPackageModel.directory` (§B.5); the npm publisher's multi-package behaviour for M9.

### Task 725: `packages/docs-index` (M)
- **Files.** New package `packages/docs-index` (`@stainlex/docs-index`, depends on `sdk-model`, `writer-kit`):
  `src/interfaces/i-docs-index-record.ts`, `i-docs-index.ts`, `i-docs-index-module.ts`,
  `src/services/docs-index.service.ts`, `src/docs-index.module.ts`, `src/index.ts`.
  `packages/writer-kit/src/enums/artefact-kind.enum.ts` (`docsIndex`); `packages/core/src/constants/artefact-names.constant.ts`
  (the `docsIndex` entry of `artefactNames`); `packages/core/src/services/target-build.service.ts` (the `builders`
  map entry, and `reportUnwrittenArtefacts` skips `ArtefactKind.docsIndex`) and `target-build.wiring.ts`; the TS
  profile's `artefactSupport.writtenArtefacts`.
- **Behaviour.** One record per written, documented, exposed method, sorted by `methodPath`; the signature from
  `renderApiMdMethodLine`, whose `IApiMdMethodOwner` (`{ clientPath, filePath }`) is computed the same way
  `packages/artefacts/src/services/api-md-file.service.ts` and `api-md-method-line.service.ts` compute it, from the
  language profile (`docs-index` cannot import `artefacts`); Markdown from the description, parameters and the
  model's examples and snippets; LF only. Core writes the serialised index into the MCP package only when
  `isDocsToolEnabled`. `reportUnwrittenArtefacts` loops over every `ArtefactKind` today, so without the skip every
  Python, Go and CLI build would gain a `Unsupported/BehaviourNotWritten` Warning; with it they raise none.
- **Tests.** `it('writes the same bytes on two runs')`; `it('leaves out a method with mcpExposure.isExposed false')`;
  `it('leaves out an undocumented method')`; `it('writes no index when the docs tool is off')`; `it('writes no index
  without mcp_server')`; `it('raises no docs-index warning for a python or go build')` (target-build spec); the
  determinism check as 720, recorded in the ledger.
- **Commit:** `feat(docs-index): a deterministic local docs index (D131)`. **Depends on:** 722. **Consumes:**
  `ILanguageProfile.renderApiMdMethodLine`, `IMcpExposureModel`.
- **Produces** (§B.3): `IDocsIndexRecord`, `IDocsIndex`, `IDocsIndexModule`, `DocsIndexService`
  (`build(model)`, `serialize(index)`), `createDocsIndexModule(languageProfile)`; `ArtefactKind.docsIndex`.

## Target and driver seams

### Task 726: `@stainlex/target-go/naming` and its placement exception (M)
- **Files.** `packages/targets/go/src/naming.ts` (§B.5's exports, each confirmed to exist); `package.json` `exports`
  gains `./naming`; `tools/check-file-placement.mjs` (a specifier-level allowance) and its spec in
  `tools/harness.spec.ts` or a sibling.
- **Behaviour.** Only that specifier, only from `packages/targets/cli/src/`. The root `@stainlex/target-go` stays
  refused to every target; `artefacts` still imports no target.
- **Tests.** `it('allows @stainlex/target-go/naming from targets/cli')`; `it('refuses @stainlex/target-go from
  targets/cli')`; `it('refuses the naming subpath from targets/python')`; `it('still refuses a target import from
  artefacts')`.
- **Commit:** `feat(target-go): a naming subpath for the CLI target`. **Depends on:** —. **Consumes:**
  `GoNamingService` and the listed files.
- **Produces** (§B.5): the `@stainlex/target-go/naming` export list M10 §2.2 names.

### Task 727: `packages/targets/cli` scaffold (M)
- **Files.** `packages/targets/cli/` (`@stainlex/target-cli`): `src/cli.module.ts` (`createCliModule`),
  `src/services/cli.writer.ts` (`CliWriter implements ITargetWriter`, `releaseState: preview`),
  `src/services/cli.language-profile.ts`, `src/constants/cli-target.constant.ts` (`cliTarget = 'cli'`),
  `runtime/` and `conformance/` (empty placeholders with a README line), `package.json`, `tsconfig.json`;
  `packages/core/src/target-build.wiring.ts` registers it; `apps/action/tools/ship-assets.mjs` lists both trees.
- **Behaviour.** The writer emits nothing beyond what 732 adds; `apiMd` is not in its written artefacts.
- **Tests.** `it('registers the cli writer as preview')`; `it('keeps targets.cli at the Warning tier with a preview
  writer')`; `it('ships packages/targets/cli/runtime and conformance')`.
- **Commit:** `feat(target-cli): the CLI target scaffold (preview)`. **Depends on:** 721, 726.
  **Consumes:** `ITargetWriter`, `ILanguageProfile`, `ICliTargetModel`. **Produces:** `@stainlex/target-cli`,
  `CliWriter`, `createCliModule`, `cliTarget` for 728, 732 and M10.

### Task 728: CLI driver protocol and dependency targets (L)
- **Files.** `packages/writer-kit/src/ports/conformance-driver.port.ts` (`dependencyTargets`, `buildTarget` is 729's);
  `src/interfaces/i-cli-command-map.ts`, `i-cli-command-entry.ts`, `i-cli-flag-entry.ts`,
  `src/enums/cli-body-input.enum.ts`; `packages/core/src/services/conformance-fixture.service.ts` (writes each
  dependency target under its own driver's `sdkDirectoryName` with that driver's overlay default, in the same
  staged config); `packages/targets/cli/src/services/cli.conformance-driver.ts` (`target: 'cli'`,
  `dependencyTargets: ['go']`, a `builtBinary` driver, one build variant `v2` with empty `targetOptions`, §B.4);
  `packages/targets/cli/conformance/` (a Go `main.go` that reads `input.json`, runs the built CLI per call from the
  command map, writes `report.json`) with a mirrored-types spec. That spec is new: no Go driver template has one
  today, so there is no precedent to copy.
- **Behaviour.** The harness builds each dependency with that dependency driver's build variant of the same name:
  the CLI's `v2` builds `go` with Go's `v2` (`{ enable_v2: true }`, `go-conformance-driver.constant.ts:9`); a
  dependency with no such variant raises `ConformanceBuildVariantUnknownException`. `await` runs one command;
  `iterateAll` runs it with `--format jsonl` (F30 acceptance 1); every other `CallMode` is N/A until 709 says
  otherwise, through scenario `targetExceptions` (`notApplicable`, owner F30, reason) added by M10 per scenario, never
  a blanket skip. Errors map from the exit code and the error output: that mapping and the flag form are UNCONFIRMED
  until 708 settles them; if 708 leaves them open, a call fails on a non-zero exit, with the error read as JSON from
  stderr.
- **Tests.** `it('stages the go sdk beside the cli under sdk-go')`; `it('applies the go overlay default to the
  dependency target')`; `it('builds the go dependency on the v2 surface')`; `it('leaves single-target drivers
  unchanged')`; `it('mirrors ICliCommandMap in the driver template')`.
- **Commit:** `feat(conformance): the CLI driver protocol and dependency targets`. **Depends on:** 727, 708 (exit
  codes, flag form). **Consumes:**
  `IConformanceDriver`, `conformance-fixture.service.ts`, `GoConformanceDriver`'s overlay default.
- **Produces** (§B.4): `IConformanceDriver.dependencyTargets`; `CliBodyInput`, `ICliFlagEntry`, `ICliCommandEntry`,
  `ICliCommandMap`; the staging rule.

### Task 729: MCP driver protocol, `buildTarget` and the `mcp` key (M)
- **Files.** `conformance-driver.port.ts` (`buildTarget`); `packages/writer-kit/src/interfaces/i-mcp-driver-manifest.ts`,
  `src/enums/mcp-driver-transport.enum.ts`; `conformance-fixture.service.ts` and `conformance-runner.service.ts`
  (overlay and build `targets.<buildTarget ?? target>`); `packages/targets/typescript/src/services/mcp.conformance-driver.ts`
  (`target: 'mcp'`, `buildTarget: 'typescript'`, variant `mcp_server: true`), exported and registered in
  `createTargetModules`' `drivers`; the template under `packages/targets/typescript/conformance/mcp/` with a
  mirrored-types spec.
- **Behaviour.** Each SDK call becomes one code-tool script `client.<path>(args)`; the result is the tool's JSON text;
  a tool error is the outcome's error. Tool names from 706, else raw 06 §11's.
- **Tests.** `it('finds the mcp driver by the mcp key')`; `it('overlays targets.typescript.options.mcp_server for the
  mcp driver')`; `it('defaults buildTarget to target')`; `it('mirrors IMcpDriverManifest in the driver template')`.
- **Commit:** `feat(conformance): the MCP driver protocol`. **Depends on:** 720. **Consumes:**
  `IConformanceNameMap`, `conformance-runner.service.ts`, the seeded MCP SDK (718).
- **Produces** (§B.4): `IConformanceDriver.buildTarget`; `McpDriverTransport`, `IMcpDriverManifest`; the `mcp` key.

### Task 730: the guard's hosts in `--sdk-output` (S)
- **Files.** `tools/check-no-hosted-stainless.mjs` and its spec.
- **Behaviour.** In `--sdk-output` only, also ban `stainless.com` and `stlmcp.com`. With `--config <file>` (design §6
  row 2, if the user approves), a hit inside a string value of that config passes.
- **Tests.** `it('fails sdk output naming stlmcp.com')`; `it('fails sdk output naming api.stainless.com')`;
  `it('does not scan repo source for stainless.com')`; `it('passes a homepage the config supplies')`; every existing
  fixture SDK stays clean.
- **Commit:** `chore(tools): ban the Stainless MCP hosts in generated output`. **Depends on:** —.
  **Consumes:** the guard. **Produces:** the guard M9 runs for F31 acceptance 5.

## Skeletons and close

### Task 731: MCP walking skeleton (L)
- **Files.** Flat `packages/targets/typescript/src/services/mcp-*.service.ts` files (the smallest file set from 706;
  `tools/check-file-placement.mjs` needs the parent folder to be exactly `services`, so no `mcp-server/` subfolder)
  and `runtime/mcp-server/`; `test/e2e/m8-mcp-skeleton.e2e.spec.ts`.
- **Behaviour.** With `mcp_server: true` on the basic fixture, write `packages/mcp-server`, install offline from 718,
  start it over stdio through the 729 driver, list tools. Code and docs tools return a fixed "not yet built" error.
- **Tests.** `it('lists exactly two tools over stdio')`; `it('installs offline from the seeded store')`; `it('writes
  byte-identical output without mcp_server')`; the 730 guard on the output.
- **Commit:** `feat(target-typescript): the MCP server walking skeleton`. **Depends on:** 718, 723, 725, 729, 730.
  **Consumes:** those seams. **Produces:** the package skeleton M9 fills.

### Task 732: CLI walking skeleton (L)
- **Files.** `packages/targets/cli/src/services/` (one command) and `runtime/`; `test/e2e/m8-cli-skeleton.e2e.spec.ts`.
- **Behaviour.** With `targets.cli` and `targets.go` (v2 surface, M10 decision 3) on the basic fixture, write a CLI
  with one command calling the Go SDK through the 726 names, build it offline, pass one `await` scenario through the
  728 driver.
- **Tests.** `it('passes client/f10-acceptance-1 through the cli driver offline')`; `it('names the go sdk method
  through the naming subpath')`.
- **Commit:** `feat(target-cli): the CLI walking skeleton`. **Depends on:** 719, 727, 728.
  **Consumes:** those seams, `@stainlex/target-go/naming`. **Produces:** the CLI skeleton M10 fills.

### Task 733: CI prepared (S)
- **Files.** `.github/workflows/ci.yml`: `setup-deno` pinned to 712's Deno; the Deno, MCP and Go CLI seed caches
  keyed by 717–719; the two skeleton e2e specs in an existing shard. Still `workflow_dispatch` only.
- **Tests.** `tools/ci-e2e-shards.spec.ts` covers the new specs. **Commit:** `ci: phase 3 seeds and skeletons
  (prepared)`. **Depends on:** 717–719, 731, 732. **Consumes:** the three seed cache keys. **Produces:** the
  prepared workflow. Never triggers a run.

### Task 734: pre-push and `check:matrix` timing (S)
- **Behaviour.** Time `pnpm check` before and after M8; anything adding more than 10 % moves to `check:matrix`.
  Record both times on the proof page. **Commit:** `chore: phase 3 checks in pnpm check and check:matrix`.
- **Depends on:** 731, 732. **Consumes:** `pnpm check`. **Produces:** the two timings for 736.

### Task 735: M8 names page (S)
- **Files.** `wiki/07-implementation/phase-3/m8-names-to-confirm-v1.md`: every new name with an alternative
  (`@stainlex/docs-index`, `@stainlex/target-cli`, `@stainlex/target-go/naming`, the §B interfaces,
  `buildTarget`, `dependencyTargets`, the `mcp` key, `seed:deno`, `seed:mcp`, the observed pages).
- **Commit:** `docs(wiki): M8 names to confirm`. **Depends on:** 731, 732. **Consumes:** the task reports.
  **Produces:** the names page.

### Task 736: M8 proof page (M)
- **Files.** `wiki/07-implementation/phase-3/m8-proof-v1.md`: each design §5 gate line with its evidence.
- **Commit:** `docs(wiki): the M8 proof`. **Depends on:** 700–735. **Consumes:** the gate evidence. **Produces:** the
  proof page.

### Task 737: M8 close (M, controller)
- **Behaviour.** The full gate on Windows (`pnpm check`, `verify-wiki`, `check-phase-gate` and `--self-test`, the
  determinism compare, the guard on every fixture SDK); the sign-off draft for the user. No CI run unless asked.
- **Commit:** `docs(wiki): M8 close`. **Depends on:** 736. **Consumes:** the proof page. **Produces:** the sign-off
  draft.

---

## Self-review

| Design item | Task |
|---|---|
| 8a build vs buy | 700 |
| 8b candidates, the network carve-out, pins, provenance classes, conditional fetcher | 701–705 |
| 8c observed pages (§A.1–A.4), unknown keys, conflicts and provenance appendix, stack v6 | 706–712 |
| Renumber (§C) and count | 713, 714 |
| F39 publish-key audit (P1) | 715 |
| Deno toolchain, pinned defaults, seeds | 716–719 |
| Model and config (§B.1, §B.2) | 720–722 |
| Sub-package layout, byte-identical when off | 723 |
| Release extra-files, second publish, `contents: write`, publish.release mismatch | 724 |
| Docs index (§B.3), built in core | 725 |
| Naming subpath and placement exception (§B.5) | 726 |
| CLI scaffold, Warning tier kept | 727 |
| Driver protocols (§B.4): dependency targets, `buildTarget`, `mcp` key, N/A rows | 728, 729 |
| Guard hosts | 730 |
| Skeletons, CI prepared, timing | 731–734 |
| Names, proof, close | 735–737 |
| Design §6 row 12, changes to the M9/M10 shapes | 720, 722, 723, 724, 729 |
| Every Produces block points to a §B subsection, none restates a body | 720–722, 725, 726, 728, 729 |
