---
title: M7 interface delta (v1) — what M7 consumes from M5 and M6, as built and as planned
version: 1
status: recorded 2026-11-10 (task 602) at p2-integration commit dcf8ae5e; planned rows are re-checked as M5 and M6 tasks land
milestone: M7
---

# M7 interface delta (2026-11-10, task 602)

The [M7 design](m7-design-v1.md) §0 named M7's inputs before M5 and M6 code existed. This page records what exists at
`p2-integration` commit `dcf8ae5e`. M6 is partly built and M5's Python and Go writers are not. **Built** rows give the
exact exported symbol, package and file. **Planned** rows give the name the accepted [M6 plans](m6-design-tasks-v1.md)
commit to, with the task. Nothing here goes beyond those plans. Task 602 stays open for the planned rows: each is
re-checked against the code when its task lands, by diffing this table.

## Built

| Consumed by M7 | Exported symbol | Package | File | Note |
|---|---|---|---|---|
| Public surface model | `IPublicSurface { target; symbols }`, `ISurfaceSymbol { path; kind; typeText; isOptional; isNullable; parameters }`, `ISurfaceParameter { name; passing; isOptional }`, `ISurfaceChange { kind; path; renamedFrom; base; head }` | `@stainlex/surface` | `src/interfaces/i-public-surface.ts`, `i-surface-symbol.ts`, `i-surface-parameter.ts`, `i-surface-change.ts` | As planned (M6 task 532) |
| Surface enums | `SurfaceSymbolKind`, `ParameterPassing`, `SurfaceChangeKind`, `CompatibilityVerdict` | `@stainlex/surface` | `src/enums/*.enum.ts` | As planned |
| Surface reader port | `ISurfaceReader { readonly target: string; read(sdkDirectory: string): Promise<IPublicSurface> }` | `@stainlex/surface` | `src/ports/surface-reader.port.ts` | As planned. No module factory and no service yet |
| Read-only git | `GitRepositoryService(runner: IProcessRunner, gitExecutable: string)`: `resolveRevision(repositoryPath, revision): Promise<string>`, `archiveRevision(repositoryPath, revision, targetDirectory): Promise<void>`, `findBaseline(repositoryPath, releaseBranch): Promise<string \| null>` | `@stainlex/repo` | `src/services/git-repository.service.ts` | **Delta:** `findBaseline` takes the release branch (M6 task 533 wrote `findBaseline(repo)`). Order: the `breaking-change-baseline` tag, the local branch, then `origin/<branch>` |
| Git exceptions | `GitCommandFailedException`, `RevisionNotFoundException` | `@stainlex/repo` | `src/exceptions/*.exception.ts` | As planned |
| Git constants | `breakingChangeBaselineTag`, `releaseBranchRemote`, `gitCommandTimeoutMs`, `gitOutputLimitChars`, `gitIdentityEnvironment` | `@stainlex/repo` | `src/constants/*.constant.ts` | Not exported from the package index |
| Process port | `IProcessRunner { run(request: IChildProcessRequest): Promise<IChildProcessOutcome> }`, `IChildProcessRequest`, `IChildProcessOutcome` | `@stainlex/writer-kit` | `src/ports/process-runner.port.ts`, `src/interfaces/i-child-process-*.ts` | Bound by core's `ChildProcessService` (`implements IProcessLauncher, IProcessRunner`) |
| Registered writers | `TypeScriptWriter` only, from `createTypescriptModule` | `@stainlex/target-typescript` | `src/services/typescript.writer.ts` | `core.module.ts`: `writers = [typescriptModule.typeScriptWriter]` |

`@stainlex/repo` depends only on `@stainlex/diagnostics` and `@stainlex/writer-kit`.

## Planned (not in the tree yet)

| Consumed by M7 | Name the plan commits to | Where | Task |
|---|---|---|---|
| Surface diff | `SurfaceDiffService.diff(base: IPublicSurface, head: IPublicSurface): ISurfaceChange[]` | `@stainlex/surface`, `src/services/surface-diff.service.ts` | M6 535 |
| Classifier | `BreakingClassifierService`; `ICompatibilityRules { readonly target; judge(change): CompatibilityVerdict }` | `@stainlex/surface`, `src/services/breaking-classifier.service.ts`, `src/ports/compatibility-rules.port.ts` | M6 536 |
| Surface readers | `TypeScriptSurfaceReader` (`target: 'typescript'`); the Python and Go readers (class names not fixed by the plan) | `@stainlex/surface`, `src/services/` | M6 534, 537, 539 |
| Baseline compile check (M7's `ICompileCheck`) | `baseline-compile-check.service.ts`; `ISurfaceReader` gains `baselineTests: IBaselineTestLayout` and `parseCheckFailures(output): IBaselineTestFailure[]` | `@stainlex/surface` | M6 541 |
| Git writes | `commitTree`, `pushFastForward(repo, remote, branches)`, `fetch(repo, remote)` on `GitRepositoryService`; `IGitTrailer { key; value }` | `@stainlex/repo` | M6 555 |
| Generated commit | `GeneratedCommitService` | `@stainlex/repo`, `src/services/generated-commit.service.ts` | M6 556 |
| Merge chain (M7's `IMergeChain`) | `MergeChainService` (cherry-pick, queue), `AstMergeService`, `ConflictReviewService` | `@stainlex/repo`, `src/services/` | M6 558, 560, 564 |
| Invariant | `CustomCodeInvariantService` | `@stainlex/repo`, `src/services/custom-code-invariant.service.ts` | M6 559 |
| Forge ports | `IReviewRequestHost`, `IReleaseHost`, `IGitHost` (extends both), `LocalGitHost`; the GitHub adapter in `github.git-host.ts` (class name not fixed) | `@stainlex/repo`, `src/ports/`, `src/services/` | M6 566, 568 |
| Release state (M7's `IReleaseState`) | `ReleaseConfigService`, `ReleaseManifestService`, `ExtraFilesUpdaterService`, `IReleaseConfig`; `Release/UnsupportedOption` | `@stainlex/release` (new package) | M6 571, 572 |
| Registry publisher | `IRegistryPublisher { registry; listFiles(model); listDoctorChecks(model) }`; `npm.registry-publisher.ts` | `@stainlex/release` | M6 579 |
| Action | modes `build`, `preview`, `merge`, `sync`, `release` | `apps/action` | M6 585 |
| Hosted identifiers | `hostedStainlessIdentifiers` (`stainless_api_key`, `stainless-app[bot]`, `stainless-sdks`) | `@stainlex/repo`, `src/constants/hosted-stainless-identifiers.constant.ts` | **M6 585** |
| Commit trailers | `Stainlex-Generator`, `Stainlex-Spec-Hash`, `Stainlex-Config-Hash` (556); `Stainlex-Generated-Commit` (558) | commit messages built by `GeneratedCommitService` and `MergeChainService` | M6 556, 558 |
| Python and Go writers | `packages/targets/python` and `packages/targets/go`, each "created and registered in `core.module.ts`"; registering flips `Config/NotYetHonoured` for `targets.python` and `targets.go` on what they write. Writer class names are not fixed by the plans | `@stainlex/target-python`, `@stainlex/target-go` | M4 325, 326 ([M4 design](m4-design-v1.md)); M5 |

## Resolutions

1. **The hosted constant is created by M6 task 585**, in `packages/repo`, with `apps/action`. The M7 plan said M6 names no
   creating task; 585 is it. Tasks 618 and 625 therefore wait for 585, not only 533. Dated notes are on both.
2. **`findBaseline` takes the release branch.** No M7 task calls it in the old shape; adopt and the parity tasks pass the
   configured release branch.
3. **The four trailer names are as the M7 plan wrote them**, character for character.
4. **No other M7 brief changes.**
