---
title: M6 design (v1) — workflow
version: 1
status: accepted 2026-11-10 by the controller on the user's overnight delegation (ON-15); pending the user's review
milestone: M6
---

# M6 design

This page describes what milestone M6 of **stainlex** must deliver. Stainlex is the open-source SDK generator with
the full functionality of Stainless and native `stainless.yml` migration. M6 is the workflow milestone of phase 2
([phase 2 plan](../phase-2-plan-v1.md) §5). Its two lanes are:
- **M6a**, the public surface and breaking-change detection ([F41](../../02-spec/f41-breaking-change-detection.md));
- **M6b**, the repo workflow: custom-code preservation ([F37](../../02-spec/f37-custom-code-preservation.md)),
  versioning and release ([F38](../../02-spec/f38-versioning-and-release.md)), publishing
  ([F39](../../02-spec/f39-publishing.md)), and preview builds and CI ([F40](../../02-spec/f40-preview-builds-and-ci.md)).

The task table is on its own page: [M6 design, tasks v1](m6-design-tasks-v1.md). The design argues from the F-pages,
[repo adoption](../../04-migration/repo-adoption.md), [output parity](../../04-migration/output-parity.md),
[publishing handover](../../04-migration/publishing-handover.md),
[repos and releases](../../03-stainless-reference/repo-and-release.md),
[platform workflow](../../03-stainless-reference/platform-workflow.md), [reference SDKs](../../03-stainless-reference/reference-sdks-v1.md),
[architecture v2](../architecture-v2.md) and recon R2 (`.superpowers/sdd/m4-recon/r2-toolchain.md`, git-ignored).
Anything Stainless did that no pinned source shows is **UNCONFIRMED** with an evidence task, never guessed.

---

## 1. Decisions already taken

- **D97:** pinned read-only fetches are allowed. M6 uses this for its two evidence tasks (531, 551).
- **D101:** M6 runs as two lanes. It is proved on TypeScript first, then on Python and Go as M5's writers land.
- **D103 item 8:** generated `scripts/mock` uses the vintage's mock server, while stainlex's own tests keep Prism.
- **The hosted-name guard** admits exactly one file, `packages/*/src/constants/hosted-stainless-identifiers.constant.ts`
  (overnight ruling ON-3, on `p2-integration`). M6 creates that file (§3.2.8).
- **D87:** CI on ubuntu, by hand only. **D13:** LLM help only through the off-by-default assist plugin. **D15:** parity
  on the public surface. **Phase 2 plan §7:** no test publishes or opens a real PR; everything runs on local fakes.
- **The workspace supply-chain rules** (`pnpm-workspace.yaml`) bind every new dependency: a 7-day
  `minimumReleaseAge`, `trustPolicy: no-downgrade`, `blockExoticSubdeps` and no install scripts.

---

## 2. Goals and non-goals

**Goals.**
1. Promote the parity surface tools into `packages/surface`, with one surface reader per language.
2. Detect breaking changes two ways: a surface diff, and the compile check of the baseline's tests. Run both with
   `stainlex diff --breaking` and in CI, with the same result.
3. Carry custom code through regeneration: the branch model, the merge chain, the conflict PR, the queue, rerere,
   `keep_files`, and the custom-code invariant. Never force-push.
4. Keep release-please file compatibility: versions, the changelog, the release PR, tags and forge releases.
5. Generate the npm, PyPI and Go publish paths and the release doctor.
6. Ship the CI action (`build`, `preview`, `merge`, `sync`, `release`), fork-safe, and a GitLab template.
7. Prove every F37–F41 criterion on local fixture repos and the fakes.

**Non-goals.** `migrate` and `adopt` (M7; M6 builds the invariant service adopt reuses); GitLab-hosted SDK repos
(Stainless production repos were GitHub-only); registries other than npm, PyPI and Go; LLM conflict resolution,
commit messages and `guess_config` (D13); the UNCONFIRMED 60-day pause.

---

## 3. Workstreams

### 3.1 M6a — surface and breaking changes (F41)

1. **The neutral surface model** (`@stainlex/surface`).
   - **Why a new model.** `test/parity`'s `ISdkSurface` is TypeScript-shaped, and its `SurfaceDifferenceClass`
     (`fix`, `configInput`, `phase2`) sorts parity work. It does not judge compatibility.
   - **The shape.** `IPublicSurface` is a flat, sorted list of `ISurfaceSymbol`, one per path (`Client.messages.create`,
     `Message#role`). Each symbol carries:
     - its kind;
     - its normalised type text;
     - its optionality and nullability;
     - its parameters, each with its name, its passing kind (positional, keyword or rest) and its optionality.
   - **Why parameter names stay.** TS passes arguments by position (names are not surface); Python by keyword.
   - **What stays test-side.** The parity triage classifier stays in `test/parity` and consumes the package.
2. **`ISurfaceReader`, one per language, reading emitted code.**
   - **Why emitted code.** A Stainless baseline has no SDK model, so one path serves both F41 and the M7 parity proof.
     This reading replaces F41's wording, "SDK model public surface"; task 548 amends the page.
   - **TypeScript.** `test/parity/surface-extractor.ts` and its walker, describer and type-text files move behind the
     port, using the compiler API (D86).
   - **Python.** A pinned stdlib-`ast` script (`read_surface.py`, no dependencies) runs through `IToolchain` under the
     uv-managed Python.
     - It follows `__init__.py` re-exports and `__all__`.
     - It records classes, methods with `@overload`s, TypedDict `Required`/`NotRequired`, Pydantic fields and
       `Literal` members.
     - It emits canonical JSON.
     - It replaces griffe in output parity §4, which amends that page.
   - **Go.** A stdlib-only program (`go/parser`, `go/ast`, `go/printer`) runs with `go run` under the pinned toolchain,
     so it needs no module download and works on any baseline checkout. It records exported types, functions,
     methods, struct fields, interface method sets and constants. Decision 6 covers apidiff.
   - **What gates the readers.** Every reader is proved on the pinned reference SDKs, which need no M5 writer:
     - anthropic-sdk-python v0.90.0 and isaacus;
     - hypeman-go (v2) and knock-go (v1).
3. **The diff and classification.**
   - **The diff.** It is generic: a symbol is added, removed or changed. A removed and an added symbol under one
     parent, with an identical member set, are paired as **renamed** and reported with both names (F41 acceptance 1).
   - **The verdicts.** Each change is `breaking`, `additive` or `neutral`, decided by per-language rules:
     - **TypeScript:** parameter names are not surface; a new optional member is additive.
     - **Python:** a renamed keyword is breaking; positional to keyword-only is breaking; a field moving from
       `NotRequired` to `Required` is breaking.
     - **Go:** adding a method to an interface is additive only when the interface is sealed (it has an unexported
       method); a new struct field is additive, following apidiff's documented exemptions.
   - **Attribution.** When both sides are stainlex builds, an SDK-model diff adds the config key responsible and the
     default-behaviour changes that the surface cannot see (a timeout, retries). The same diff feeds F38's commit
     messages (§3.2.4).
   - **The gate for the move.** After the move, the parity run's `surface-differences.json` must be byte-identical.
4. **The baseline compile check.** `compile-runner.ts` is generalised.
   - **Steps.**
     1. Take the baseline's generated public-API tests.
     2. Lay them over the new output in a scratch directory.
     3. Run the target's existing type-check step (its F20 `checkCommands`).
   - **Per language.** Each reader declares its test layout and a parser for the failure output:
     - **TypeScript:** `tests/`, checked with `tsc --noEmit`.
     - **Python:** `tests/api_resources` and the client tests, checked with pyright `--outputjson` (and mypy when
       seeded).
     - **Go:** `*_test.go`, checked with `go vet ./...` and `go test -run '^$' ./...`.
   - **The baseline.** It is the SDK repo's `breaking-change-baseline` tag, else the release branch. It is read with
     the read-only git service that M6a creates in `@stainlex/repo` (task 533), so M6a does not wait on M6b.
5. **Acknowledging a break (decision 7).**
   - **The mechanism.** A break is the diagnostic `Breaking/SurfaceChanged` or `Breaking/BaselineTestFailed`. An
     owner acknowledges it with an F4 list-form ignore entry carrying a `reason`. F4 gains one location form, the
     surface symbol as the diagnostic prints it (`typescript:Client.messages.create`).
   - **Why this way.** It reuses F4's suppression, with the reason required (P6). It reads the same offline and in CI
     (acceptance 4). A stale entry becomes `Config/UnusedIgnore` once the baseline moves past it.
   - **Where the reason surfaces.** F38 writes it into the generated commit's `BREAKING CHANGE:` footer, so it reaches
     the release PR and the changelog (acceptance 3 and 5).
6. **`stainlex diff <base> [<head>] [--breaking] [--sdk-repo <dir>]` (decision 8).**
   - **Revisions.** `base` and `head` are revisions of the repo holding the spec and config, as for
     `preview --base`. `head` defaults to the working tree.
   - **The build.** Both sides are built into scratch directories, never into an output path.
   - **The baseline.** Without `--sdk-repo`, the compile check uses the base build's generated tests. With it, as in
     CI, it uses that repo's baseline (item 4).
   - **Output.** The result (`--format json`) joins the result schema. `diff` leaves the later-phase stub list.
7. **The generated workflow.** When `codeflow.detect_breaking_changes` is true, each SDK gets:
   - `.github/workflows/detect-breaking-changes.yml`;
   - `scripts/detect-breaking-changes`, the self-contained compile check in the SDK's own toolchain.

   Their shape comes from evidence task 531, because openai-python's script is customer-owned and its Stainless
   origin is UNCONFIRMED.

### 3.2 M6b — the repo workflow (F37–F40)

1. **Packages and ports.**
   - **`@stainlex/repo`.** It owns:
     - `GitRepositoryService`: git run through `ChildProcessService` with an isolated environment,
       `core.autocrlf=false` and a fixed identity per call;
     - the merge chain;
     - the invariant service;
     - the hosted-identifier constants (§3.2.8).
   - **`IGitHost`, composed of two narrow ports:**
     - `IReviewRequestHost`: find, open and update a pull or merge request, and upsert its one comment. It has
       GitHub and GitLab adapters.
     - `IReleaseHost`: create or find a release and upload its assets. It is GitHub only.

     A `LocalGitHost` adapter serves a laptop with no forge: a conflict "PR" is its two branches plus a printed
     instruction.
   - **The GitHub adapter.** REST over Node 24's `fetch`, with no Octokit. The token comes from the action input or
     `GITHUB_TOKEN`.
   - **Never force-push, by construction.** The push method takes branch names, not refspecs. It builds no `--force`,
     no `--force-with-lease` and no `+` prefix. A unit test asserts the argument lists, and every e2e remote sets
     `receive.denyNonFastForwards`.
2. **The branch model and the generated commit** (F37).
   - The branches are exactly F37's table.
   - **`build --integrate`.** It builds into a scratch directory, then commits the tree onto `generated` through a
     scratch `git worktree`. It never writes the user's checkout.
   - **D37 changes in one place.** With `--integrate`, a target's `output_path` must be a clone of `production_repo`:
     a `.git` there is required, not refused. Plain `build` keeps D37 unchanged.
   - **Trailers (decision 4).** Every generated commit carries `Stainlex-Generator: <version>`,
     `Stainlex-Spec-Hash: <md5>` and `Stainlex-Config-Hash: <md5>`. The MD5s match `.stats.yml` (D24).
     - A build whose three values equal `generated`'s tip commits nothing, which makes builds idempotent.
     - The action skips pushes that carry these trailers (the loop guard).
   - **`keep_files` and `examples/` are enforced on `generated`.** Before the commit, every such path is carried
     forward from `generated`'s previous tree: never deleted, never overwritten. Each case raises `Repo/KeepFileKept`.
     Because the change never reaches the cherry-pick, `next` cannot lose the file (acceptance 3).
3. **The merge chain.**
   1. **Cherry-pick** the generated commit onto the integrated branch, with `rerere.enabled`. Git's merge-ort is
      already a per-file 3-way merge with the histogram diff, so the plan's "per-file 3-way" is this step, not a
      separate one. The integrated commit carries `Stainlex-Generated-Commit: <sha>`.
   2. **AST merge** each file still in conflict (decision 1).
      - **The engine.** web-tree-sitter with vendored grammar WASMs for TypeScript, Python and Go. mergiraf is GPL,
        so it is not bundled.
      - **The method.** Parse the base (previous `generated`), ours (integrated) and theirs (new `generated`). Split
        each into top-level declarations and class or struct members, keyed by kind and name. Then 3-way each
        declaration:
        - a side that alone changed wins;
        - identical changes are taken once;
        - import blocks merge as a set union;
        - a declaration deleted on one side and edited on the other is a conflict.
      - **The output.** It is spliced from the original bytes, never re-printed.
      - **The safety rule.** The result must re-parse with no `ERROR` node and keep every changed declaration of both
        sides. Otherwise the file goes to step 3. Each resolved file raises `Repo/SemanticMergeApplied`.
   3. **Conflict PR.** Stainless's exact PR shape is UNCONFIRMED, so this shape is stainlex's own.
      - `integrated--merge-conflict` is a `-s ours` merge of the previous generated commit into the integrated tip.
      - `generated--merge-conflict` points at the new generated commit.
      - The PR goes from the second into the first. Its merge base is the previous generated commit, so the forge
        shows exactly the cherry-pick's conflict and can resolve it in its UI. The body explains the local route.
      - Merging produces a real merge commit. The integrated branch then **fast-forwards** to it.
      - `Repo/ConflictPrOpened` is raised.
4. **Pause, queue and resume, read from the repo alone.** No CI memory is needed.
   - **Paused.** Integration is paused while `integrated--merge-conflict` exists unmerged. Builds then commit to
     `generated` only, raising `Repo/IntegrationPaused`.
   - **The queue.** It is every `generated` commit after the newest `Stainlex-Generated-Commit` on the integrated
     branch's first-parent chain. Trailers are used, not patch-ids, because a resolution changes the patch.
   - **Resume.** It runs on the next action run, or with `stainlex build --integrate --resume`:
     1. check the merge;
     2. fast-forward the integrated branch;
     3. delete both conflict branches (deleted and recreated, never force-pushed);
     4. cherry-pick the queue in order (F37 acceptance 2).
   - **Changelog history.** Merge commits bring `generated`'s history into the integrated branch's ancestry, so F38
     reads **first-parent history only**.
   - **Concurrent runs.** The generated workflows use a `concurrency` group per SDK repo. A non-fast-forward
     rejection refetches and redoes the integration, at most three times, then raises `Repo/PushRejected`.
5. **rerere without CI state (decision 10).**
   - **The problem.** `.git/rr-cache` dies with an ephemeral checkout.
   - **The fix.** Before integrating, stainlex retrains rerere from history, the way git's `contrib/rerere-train.sh`
     does. It replays the conflict-resolution merges found on the first-parent chains of `next` and every
     `integrated/<B>` since their fork points, capped at 50 merges.
   - **Config branches.** A config branch's merge copies its branch-only custom code to the parent. The same
     resolution then replays (F37 acceptance 4) and raises `Repo/ResolutionReplayed`.
6. **The invariant** (shared with M7's adopt).
   - **Why not a literal diff.** After the first release, `CHANGELOG.md`, the manifest and the `extra-files` differ
     on `next`, so a literal `git diff generated..next` comparison fails.
   - **The check**, as in repo adoption §4: the custom-code patch before integration, `diff(G_prev, I)`, and after,
     `diff(G_new, I')`, both with release-managed paths excluded, have an empty interdiff. Hunks are normalised with
     `git patch-id --stable`. Hunks resolved by the AST merge or a human are listed and exempt.
   - **On failure.** `Repo/CustomCodeChanged` (Fatal): the local refs are reset, and nothing is pushed.
7. **Release (F38; decision 2).**
   - **The engine.** stainlex implements the rule subset that Stainless repos use. These are the fields in repo
     adoption §5:
     - `versioning: prerelease`, `prerelease`;
     - `bump-minor-pre-major`, `bump-patch-for-minor-pre-major`;
     - `include-v-in-tag`, `include-component-in-tag`;
     - `pull-request-header`, `pull-request-title-pattern`;
     - `changelog-sections`, `extra-files`.

     Any other field is `Release/UnsupportedOption` (Error). The oracle is the real `CHANGELOG.md`, manifest and tag
     history of the pinned reference SDKs (task 551), plus release-please 17.11.2 as a devDependency if spike 553
     shows it installs under the supply-chain rules.
   - **Versions.** Commits are parsed as Conventional Commits from first-parent history since the last tag.
   - **Commit messages.** They are deterministic, built from the SDK-model diff: `feat(api)`, `fix(api)` or a
     breaking `!`, with a body listing the added, removed and changed methods. A break found by F41 adds `!` and a
     `BREAKING CHANGE: <symbol>: <reason>` footer, whatever the base type (acceptance 5). An empty model diff falls
     back to Stainless's `feat(api): api update` default.
   - **The release PR.**
     - It runs from `next` to the release branch.
     - The branch name reuses an existing `release-please--branches--*` branch, else the observed pattern (task 551).
     - The title and header come from the config, and `codeflow.reviewers` are requested.
     - The body is the changelog section, then the detected breaks with their reasons.
   - **The title override.** A title a human edited to `release: <semver>` wins. The `release` mode re-renders the PR
     branch at that version. A malformed or lower version is `Release/TitleVersionInvalid`, and the computed version
     is kept.
   - **On merge.** The action tags `vX.Y.Z`, then creates the forge release with the section as notes, the
     `prerelease` flag and the `release_assets`. A run is a no-op when the tag already exists.
   - **The first version.** It is `0.1.0-alpha.1` when there is no manifest.
   - **`stainlex release status`** prints the next version, the changelog preview and the maturity-ladder position.
8. **Publishing (F39).** `IRegistryPublisher` has one adapter per registry. Each writes, through the build, a publish
   workflow, a `bin/publish-*` script and its release-doctor lines.
   - **npm.** `publish-npm.yml`. With OIDC it has `id-token: write` and no `NPM_TOKEN`; otherwise it raises
     `TypeScript/PublishingWithoutOIDC`. The dist-tag is the pre-release word when a stable version exists, else
     `latest`. Publishing is idempotent through `npm view <name>@<version>`.
   - **PyPI.** `publish-pypi.yml`, through `uv publish`. Without OIDC it raises `Python/PublishingWithoutOIDC`. OIDC
     without uv is `Publish/OidcRequiresUv`.
   - **Go.** No workflow: the tag is the publication.
   - **Other registries.** Every other registry key raises `Config/NotYetHonoured`. With
     `codeflow.publish_packages: false`, no publish job is written.
   - **The release doctor.** `release-doctor.yml` and `bin/check-release-environment` check the token registries
     only (F39 acceptance 1 and 2).
   - **Shapes.** File names, triggers and script text come from evidence task 551. Every action version is pinned by
     a SHA recorded in a task, never from memory.
   - **The hosted-identifier constants** live in `packages/repo/src/constants/hosted-stainless-identifiers.constant.ts`
     (ON-3's one file). They are `stainless_api_key`, `stainless-app[bot]` and `stainless-sdks`, and M7's adopt
     imports them.
   - **The action metadata.** `action.yml`, its `build/`, `preview/` and `merge/` sub-actions, and the GitLab template
     would each name `stainless_api_key`. So they are **build outputs** generated from that constant into
     `apps/action/dist/`, which the guard skips. Source therefore holds no hosted identifier, and the guard is
     unchanged.
9. **The action (F40), `apps/action`.** One bundled Node action. The mode comes from the sub-action path, so only the
   `uses:` line changes (acceptance 2). It takes the F40 inputs; `stainless_api_key`, `org` and `project` raise
   `Migration/HostedServiceKey` (its F4 row is widened to cover action inputs).
   - **`build`.** On a push: `build --integrate --push`.
   - **`preview`.**
     - Builds the base and head.
     - Reports the diagnostics delta, the SDK diff and F41's result.
     - Packs the artefacts: `npm pack`, `uv build`, and a Go module commit on `codegen/preview/<ref>`.
     - Writes `preview-comment.json`, with one editable commit-message block per target.
   - **`merge`.** Rebuilds at the merge commit, reads the edited messages from the comment, then integrates. An
     unparsable block is `Action/CommitMessageUnreadable`, and the computed message is used.
   - **`sync`.** Spec polling: fetch the URL, and open a spec PR when it changed.
   - **`release`.** Runs in the SDK repo, keeping the release PR up to date and tagging (item 7).
   - **Fork safety.** The `pull_request` workflow has `contents: read` and no secrets. It uploads the artefacts and
     the comment JSON, and raises `Action/ForkPreviewReadOnly`. A separate `workflow_run` job posts the comment. It
     validates the JSON against a schema and a size cap, and never checks out or runs PR code.
   - **GitLab.** A template with the same modes and upper-case variables, commenting through the GitLab adapter with
     `GITLAB_TOKEN`. It serves only an API repo hosted on GitLab (decision 3).
   - **`guess_config`.** With the assist plugin off, it falls back to `stainlex init` and raises
     `Action/GuessConfigWithoutAssist`.
10. **Local fakes and test strategy.** Nothing reaches a real forge or registry.
    - **Git remotes:** bare local repos with `receive.denyNonFastForwards`.
    - **A scripted GitHub API** and **a scripted GitLab API:** in-process HTTP servers implementing only what the
      adapters call. They record every request.
    - **npm:** an in-process registry fake (packument `GET`, `PUT` publish, dist-tags), driven by the real npm CLI.
      verdaccio's dependency tree is weighed against `trustPolicy` in spike 554.
    - **PyPI:** an in-process fake with the legacy upload endpoint for `uv publish` and a PEP 503 static index.
    - **Go:** a `file://` `GOPROXY` built from the tag with `git archive --format=zip --prefix=<module>@<version>/`.
      This is UNCONFIRMED by a run, so spike 554 runs it first.
    - **How workflows are tested:**
      - YAML structural assertions;
      - the `bin/*` scripts run against the fakes;
      - the action entrypoint run with `INPUT_*` variables and a fake event JSON against the scripted APIs.

### 3.3 New diagnostics

Seventeen new stainlex-only codes (`Breaking/*`, `Repo/*`, `Release/*`, `Publish/*`, `Action/*`), the reused codes
and five new exceptions are listed on [M6 design, tasks v1](m6-design-tasks-v1.md#new-diagnostics). Tasks 530 and 550
add them to F4 before any code raises them.

---

## 4. Acceptance — the M6 gate

Each row is a test named `<feature>-acceptance-<n>`. "TS now" means it closes on TypeScript in M6. Python and Go
re-run the same test once M5a or M5b registers its writer. If one slips, it moves to M7a's parity proof.

| Criterion | Proof | Targets |
|---|---|---|
| F41-1 rename is breaking in both checks, old and new named | Config rename fixture; `Breaking/SurfaceChanged` (renamed) plus `Breaking/BaselineTestFailed` | TS now; Py/Go readers on reference pairs now, writers at M5 |
| F41-2 optional parameter is not breaking | Additive verdict, no diagnostic | as above |
| F41-3 a break at `1.3.0` gives `release: 2.0.0`, listed | F41 to F38 footer, release PR body on the scripted API | TS (M6b) |
| F41-4 `diff --breaking` offline equals CI | Same JSON bytes from the CLI and the action entrypoint | TS now |
| F41-5 acknowledged break passes and reaches the notes with its reason | Ignore entry; `BREAKING CHANGE` footer; CHANGELOG | TS (M6b) |
| F37-1 `src/lib` method survives 10 regenerations; invariant shows only it | 10 spec variants, invariant after each | TS now; Py/Go at M5 |
| F37-2 conflict PR; two builds queue; both reach `next` in order after merge | Bare remote + scripted API | TS |
| F37-3 `keep_files` path untouched | Generator deletes it; `Repo/KeepFileKept` | TS |
| F37-4 resolution on `feature-x` is not reopened on `next` | rerere retraining | TS |
| F37-5 never force-push | Argument test, deny-non-fast-forward remotes, grep check | all |
| F38-1 to F38-5 versions, title override, manifest continuation, changelog, F41 major | Fixture histories; oracle against pinned changelogs | TS; Go and Python tags at M5 |
| F39-1 OIDC: `id-token: write`, no `NPM_TOKEN`, no doctor check | YAML assertions | npm |
| F39-2 doctor fails naming `PYPI_TOKEN` | Run `bin/check-release-environment` | PyPI (reference SDK) |
| F39-3 dist-tags `beta` and `latest` | `bin/publish-npm` against the npm fake | npm |
| F39-4 `publish_packages: false`: a release and no publish job | Build output + scripted API | all |
| F39-5 no `STAINLESS_API_KEY` or Stainless endpoint in workflows | `check-no-hosted-stainless --sdk-output` on every fixture SDK | all |
| F40-1 one comment: success, one new method, no break, working install | Action `preview` + install from the artefact | TS now; Py/Go at M5 |
| F40-2 swapped `uses:` line works, one Note per ignored input | Stainless input set as `INPUT_*` | TS |
| F40-3 `fail_on: warning` fails; `never` never | Action exit codes | TS |
| F40-4 fork PR comment without write tokens | Fork event; no write call on the scripted API | TS |
| F40-5 edited message reaches `generated` and `next` | Edited comment, then `merge` | TS |
| Success criterion 7: spec change to npm, PyPI and the Go proxy | Against the fakes | M6b dry run (TS); with M7a for all three |
| F42-1 against D36 | Decision 11: F42 acceptance amended | wiki task 598 |

**The gate.** Every row passes on its targets; `pnpm check`, the guard, `verify-wiki` and `check-phase-gate` pass;
one manual CI run is green (asked for first); the proof section and the names page are written.

---

## 5. Re-owned, with reasons

- **GitLab-hosted SDK repos:** phase 3. Stainless linked GitHub repos only, and no config key names a forge.
- **JSR, Maven, RubyGems, Packagist, NuGet, Terraform, Homebrew, Docker and PGXN:** their target phases. Until then
  they raise `Config/NotYetHonoured`. JSR has no local fake protocol yet.
- **The 60-day pause:** not implemented (UNCONFIRMED); M7 keeps `Adoption/StaleReleasePr`. **Studio links:** F43,
  phase 3. **`checkout-pr-ref`:** not in F40's honoured list. **apidiff:** only if decision 6 is overturned.

---

## 6. Decisions for the controller

| # | Decision | Options | Recommendation | Cost if wrong |
|---|---|---|---|---|
| 1 | AST-merge technique | (a) tree-sitter declaration 3-way with splice and re-parse safety; (b) line merge only, else a conflict PR; (c) mergiraf as a user-installed driver | **(a)**, TS, Python and Go; others go to a conflict PR | More conflict PRs, never lost code: the safety rule falls back to a PR |
| 2 | release-please | (a) embed the library; (b) reimplement the observed subset with oracles; (c) emit upstream release-please-action | **(b).** (a) needs Octokit and TypeScript ^4.6, its offline manifest flow is UNCONFIRMED, and it has no title override or break annotation. (c) splits `release status` from the real engine. Fallback if spike 553 fails: oracle from the pinned histories only | An edge-case changelog divergence, caught by the oracle; (a) can later sit behind the same service |
| 3 | Forge scope | (a) GitHub full, GitLab only for the API repo (MR comment, sync MR); (b) full GitLab; (c) GitHub only | **(a)**, matching Stainless (GitHub SDK repos) and F40's GitLab text | A GitLab-only customer cannot host SDK repos there until phase 3 |
| 4 | Trailer names | `Stainlex-Generator`/`-Spec-Hash`/`-Config-Hash`/`-Generated-Commit`; or one `Generated-By` | **Prefixed set** (one value per key, git convention) | A rename before the first release costs nothing; after it, the loop guard reads both |
| 5 | Names | `@stainlex/surface`, `@stainlex/repo` (it holds the constants), `@stainlex/release`, `apps/action`; `IPublicSurface`, `ISurfaceSymbol`, `ISurfaceReader`, `IGitHost` = `IReviewRequestHost` + `IReleaseHost`, `IRegistryPublisher`; the action modes `build\|preview\|merge\|sync\|release` | **As listed** (suggest-and-confirm) | Renames before M7 imports them |
| 6 | Go surface reader | (a) stdlib `go/ast` program, compile check as backstop; (b) apidiff (`golang.org/x/exp`, `go/types`, needs the deps resolved, no compatibility promise) | **(a).** Deviates from plan §9 #4, following R2. apidiff can be added behind the reader | A subtle type-identity break that no test covers is missed |
| 7 | Acknowledgement storage | (a) F4 ignore entry plus a surface-symbol location; (b) a `.stainlex/breaks.yml`; (c) commit footers only | **(a)**: one suppression mechanism, the reason required, read the same offline and in CI | A config edit per acknowledged break |
| 8 | `diff` revisions | (a) spec and config repo revisions, plus `--sdk-repo` for the baseline; (b) SDK repo revisions | **(a)**, as `preview --base` | One flag's meaning |
| 9 | Conflict PR shape | (a) `-s ours` base branch, a real merge; (b) a commit with conflict markers | **(a)**: forge UI resolution, rerere-trainable, fast-forward only | Synthetic merge commits in `next`'s history |
| 10 | rerere persistence | (a) retrain from resolution merges; (b) a dedicated ref holding `rr-cache` | **(a)**: stateless and forge-agnostic | Replay time on long histories (capped at 50) |
| 11 | F42 acceptance 1 against D36 | Keep D36 and amend F42; or invent a default output path | **Keep D36** (plan §9 #9) | None: no default path is invented |
| 12 | Registry fakes | In-process npm and PyPI fakes; or verdaccio and pypiserver | **In-process**, unless spike 554 finds verdaccio clean | A protocol subset gap, met by driving the real clients |

---

## 7. Plan shape and estimate

The tasks are numbered **530–599**: M6a is 530–549, and M6b is 550–599. Sizes, dependencies and order are on
[M6 design, tasks v1](m6-design-tasks-v1.md).

**The order.** Each lane starts with its F4 rows and an evidence read; M6b's three spikes (tree-sitter,
release-please, fakes) precede their workstreams; M6a's readers run in parallel with M6b's git and merge work; F38
needs F41's classifier (536) and the SDK-model diff (542); the action needs F37 and F38.

**The estimate** is **45–70 agent hours**: about 17 for M6a and about 40 for M6b, plus review and fix rounds. It is
calibrated on M4's 12–20 hours for 31 tasks.

**Risks.** The tree-sitter grammar ABI is UNCONFIRMED (spike 552 pins versions older than 7 days; web-tree-sitter
0.27.2 is from 2026-11-07, too new). Stainless's workflow shapes are UNCONFIRMED until task 551. M5's timing decides
when the Python and Go rows close.
