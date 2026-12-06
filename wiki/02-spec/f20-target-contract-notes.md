---
id: F20
title: Target contract, dated update notes
status: notes
area: target
phase: 1
depends_on: [F20]
stainless_keys: []
---

# Target contract: dated update notes

Dated notes moved out of [Target contract and conformance suite](f20-target-contract.md) to keep that page under the
400-line budget. Front matter and `stainless_keys` stay on the main page. The sections below are verbatim.

## Update, 2026-11-11: behaviours a writer does not write yet (M4 task 325, ON-25)

A writer may also raise `Unsupported/BehaviourNotWritten` (**Warning**) for a behaviour it leaves out. Two cases exist:
- an artefact its language profile does not provide, which core skips and reports;
- a client behaviour a preview writer always omits, which the writer lists among its inspection warnings.

Each one names the target, the behaviour and the feature and milestone that write it. The target is still written. A
preview writer moves to shipped only with none of these on its acceptance fixtures.


## Update, 2026-11-13: per-target exceptions, five outcomes and divergence selection (M5 task 401)

Stainlex-only conformance growth from the [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.4 item 3
and decision 6. The Python and Go drivers need it.
- **`targetExceptions`.** A scenario may list `{target, kind, owner, reason}` entries beside `divergences`, with an
  optional `buildVariant` and `runVariant`, each holding for every variant when absent. A `notWritten` entry may not
  name a `runVariant`: the build is shared by every run variant, so a refused build fails them all. Go's v1-only
  refusals use `buildVariant` ([Go plan](../07-implementation/phase-2/m5-go-plan-v1.md), correction 4). `kind` is `notApplicable` or `notWritten`.
  - A `notApplicable` scenario is not run. Its fixture is not built for that target when every selected scenario on
    it is `notApplicable`.
  - A `notWritten` scenario's fixture is built. A build the writer refuses with `Unsupported/NotYetWritten` reports
    `notWritten`.
  - If the build succeeds and the scenario passes, the scenario fails with `Conformance/ExceptionNowPasses`
    ([F4](f04-diagnostics.md)), so a stale exception cannot linger.
- **Five outcomes.** Each result carries `outcome`: `pass`, `fail`, `divergence`, `notApplicable` or `notWritten`.
  This replaces `isPassed`.
  - The gate is zero `fail`.
  - A contract row whose every scenario is excepted is listed in the report's `exceptedRows`, not in
    `uncoveredRows`, and does not fail the run.
- **Divergence selection.** A divergence applies when its `target` is the run's target and its `editions` list the
  edition the fixture writes at `targets.<target>.edition`.
  - The edition registry has no per-target default. So when the fixture writes no edition for the target (none of
    the 20 does), the divergence applies only if `editions` lists every registered edition of that target.
  - An applied divergence's `routes` and `timeoutMs` (optional) replace the scenario's routes and the 60 000 ms
    limit, and its `expect` is compared.
  - A pass under a divergence reports `divergence`. This replaces the M2a refusal of any divergence naming the run's
    target.
- **Isolation audit.** At load time, for a fixture with a `notWritten` entry for a target and build variant, every
  scenario on that fixture must carry an entry (of either kind) that holds there. Otherwise loading fails with
  `scenarioInvalid`, naming the fixture, the target and the first scenario without one.

**Note, 2026-11-13 (M5 task 401 fix round, ruling ON-53).** The divergence-selection bullet above is corrected on
two points.
- **Which edition is used.** The update above says the edition registry has no per-target default. That is wrong.
  [F3](f03-editions.md) resolves a target with no edition to that target's oldest registered edition. So a
  divergence is selected when its `editions` list the edition the fixture builds under for the run's target:
  - the fixture's `targets.<target>.edition`, when it writes one;
  - otherwise the target's oldest registered edition.

  The "every registered edition" rule is withdrawn. The top-level `edition:` still never cascades. A target with no
  registered edition and none written selects no divergence.
- **Entries that can never be selected are refused at load (P1).** The loader refuses three cases with
  `scenarioInvalid`:
  - two divergences for one target that share an edition;
  - two target exceptions for one target that hold for one build variant (the same variant, or either one with
    none);
  - a divergence for a target that a variant-less `notApplicable` exception never runs.

  A `notWritten` exception, or one for a single build variant, may sit beside a divergence, because the divergence
  applies once the fixture builds.

## Update, 2026-11-13: driver port v2, the fixture overlay and the variants (M5 task 402)

Stainlex-only conformance growth from the [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.4 items 1
and 2.
- **The driver port** (`IConformanceDriver`, writer-kit) has four changes:
  - `prepareCommands` replaces the one optional compile command. It is a list, run in order once per fixture build;
    the first that fails ends the build.
  - `runVariants`: each scenario is replayed once per run variant, each on a fresh scripted-server session.
  - `buildVariants`: each `{name, targetOptions}`, and each fixture is built once per variant.
  - `runCommand(directory, runVariant)`.

  TypeScript, Go and Python each have one run variant and one build variant, both `default`. Go's `v1`/`v2` and
  Python's `sync`/`async` come with the tasks that write them. A run command may name a program a prepare command
  built (`ToolchainKind.builtBinary`, ON-11).
- **Command environment.** A command (`IToolCommand`) may carry `env`, a list of `{name, value}`. The check runner,
  the README check, the prepare commands and the driver run each set it over the environment they give the child,
  and under their own per-run variables (a scenario's `client.env` wins).
- **The fixture overlay.** Before a build, the fixture is copied to
  `.fixtures/<target>-<buildVariant>/<fixture>/source/`. The copy's config gains:
  - `targets.<target>.package_name: acme` when it names none;
  - the build variant's options at `targets.<target>.options.<key>`.

  Keys are edited in place. A config the overlay does not change keeps its bytes, so the TypeScript SDKs (down to
  `.stats.yml`) are unchanged. The copy's workspace file names only the target, written to
  `.fixtures/<target>-<buildVariant>/<fixture>/<sdk>/`, where `<sdk>` is the driver's `sdkDirectoryName` (`sdk`, or
  Go's `sdk-go`). The fixtures under `fixtures/` are never written, so the determinism manifest is unchanged. An
  `--isolated` run stages the same way inside its own `run-<suffix>/`.
  - The `output_path`s in the committed `fixtures/*/.stainless/workspace.json` are not read by the conformance run.
    Only a plain `stainlex build` in a fixture, and `tools/hash-build-output.mjs`, follow them. Leave them as they
    are.
- **Result ids.** When a driver has more than one build or run variant, each result id gains
  `@<buildVariant>/<runVariant>`. A single-variant driver's ids are unchanged.
- **Exceptions by build variant.** A `targetExceptions` entry holds for the build variant its fixture is built under.
  The loader refuses a `buildVariant` the target's driver does not build, or a `runVariant` it does not run
  (`scenarioInvalid`); reachability and the divergence-runnable rule run over build x run pairs.

**Note, 2026-11-13 (M5 task 402).** This corrects two of the unselectable-entry refusals in the task 401 note above.
Both now read the build variants each target's driver builds.
- **Target exceptions.** An exception is refused when, under every build variant it holds for, an earlier exception
  for the same target already answers. A variant-less exception holds for every variant the driver builds.
  - So `[go v1, go variant-less]` loads, because the variant-less entry holds for `v2`.
  - `[typescript default, typescript variant-less]` is refused, and so is `[go v1, go v2, go variant-less]` once Go
    builds `v1` and `v2`.
- **Divergences.** A divergence is refused only when a `notApplicable` exception answers for its target under every
  build variant. A `notApplicable` exception for `v1` alone leaves the divergence applying under `v2`.

## Update, 2026-11-28: one build variant per run (M5 task 463)

- **`stainlex conformance --build-variant <name>`** builds and runs only the named build variant of the target's driver,
  such as Go's `v2`. Without the flag, every build variant runs, in the driver's order, as before.
- Result ids keep their `@<buildVariant>/<runVariant>` suffix whenever the driver has more than one build variant, so
  a selected run's ids match a full run's.
- A name the driver lacks exits `2` (`conformanceBuildVariantUnknown`), and nothing is built.
- The Go gates run one surface each: 463 runs `v2` and 464 runs `v1`.

## Update, 2026-12-06: the Go divergence rows (M5b task 462, closed by task 471)

Two rows on the divergence table above are the Go ones task 462 pinned in the shipped scenarios (decision 4 of
[M5 design](../07-implementation/phase-2/m5-design-v1.md) §6). Both are `divergence`, reproduced, under all four Go
editions.
- **`Retry-After` is uncapped.** `retries/f12-acceptance-3` has a `go` divergence whose second 429 carries
  `retry-after: 61` and whose expected gaps are 1 500 ms and a directed 61 000 ms (band 60 975 to 61 250 ms), with
  `timeoutMs` 90 000 so the runner's 60 s kill does not fire. K caps the value below one minute, H and O do not
  ([F23](f23-go-status.md), the 2026-12-06 corrections).
- **No logger.** `escapeHatches/f18-acceptance-4`, `f18-log-query-api-key` and `f18-log-oauth-token-request` carry a `go`
  divergence with `absent` log expectations only. The driver drops `log_level` as an option with no Go equivalent.
- **The Go divergences in all.** Acceptance 1 counts 14 on v2 and 11 on v1 (the v1 count is the v2 one less the three
  whose scenarios are `notWritten` on v1), each pinned in its scenario file
  ([F23 status](f23-go-status.md), tasks 463 and 464, which names all 14).
