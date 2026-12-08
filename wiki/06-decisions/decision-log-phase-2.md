---
title: Decision log — phase 2
count: 16
date: 2026-11-10
---

# Decision log — phase 2

These are the decisions about **stainlex**, the open-source SDK generator with the full functionality of
Stainless and native `stainless.yml` migration, taken for phase 2: Python, Go and migration. They continue
the numbering of [decision log — phase 1, M2](decision-log-phase-1-m2.md), which ends at D96 (phase 1 closed).

- **D97–D100** are the user's answers to the four questions asked while planning phase 2 (2026-11-10).
- **D101** approves the [phase 2 plan](../07-implementation/phase-2-plan-v1.md).
- **D102** records the phase 2 build vs buy re-check, and **D103** approves the [M4 design](../07-implementation/phase-2/m4-design-v1.md).
- **D105** sets the Go v2 conformance floor to the evidence ceiling (2026-11-28). D104 is left free, because the M4 plan's task 330 reserves it for the M4 sign-off.
- **D106** approves one online seed of the baseline test toolchains, and **D107** re-owns the fixtures refused by later-phase keys to phase 3 (2026-12-04).
- **D108** re-owns hypeman's wire-equality part of F23 acceptance 3 and F21 acceptance 4 to phase 3 (2026-12-05), and **D109** closes F22 acceptance 3 on lumaai-python with its 10 check 2 rows accepted as a measured runtime-version difference (2026-12-06).
- **D110** adds `build --integrate --target` selection; with no `--target` every enabled target still needs a mapped clone (2026-12-06).
- **D111** re-owns anthropic-ts's check 1 to phase 3 and leaves `nock` unseeded, and **D112** re-owns anthropic-go to phase 3 (2026-12-06).
- **D113** has Go leave out a declared model no method reaches, unless `force_generation` keeps it (2026-12-06, UNCONFIRMED).
- **D114–D128**, the phase 2 close rulings (2026-12-06 and 2026-12-08) and the sign-off draft (D127), are in [decision log — phase 2, close](decision-log-phase-2-close.md).

---

### D97 — Phase 2 may pin new sources, read-only, by commit SHA

Decided by the user on 2026-11-10. It lifts M3's "no new network reads" rule for phase 2's evidence work.
- Published Stainless-generated Python and Go SDKs, their specs and any public `stainless.yml` may be fetched and pinned
  by commit SHA, read-only, the way Anthropic TS 0.85.0 was ([D27](decision-log-phase-1.md)).
- The fetch is an M4 task. Builds and tests still read no network: their dependencies come from seeded caches.
- Why: without pinned Python and Go references, F22 and F23 parity can only be asserted, never measured
  ([build order](../05-roadmap/build-order.md), reference fixtures come first).

**Dated note, 2026-12-06 (task py-adopt): a re-pin under D97.** lumaai-python's `reference.json` gained its
`.release-please-manifest.json`, `release-please-config.json` and `CHANGELOG.md` at the same commit `6360134a`, through
`pnpm reference:fetch` only. The 90 earlier SHA-256s did not move ([reference SDKs v2 §9](../03-stainless-reference/reference-sdks-v2.md)).

### D98 — Go is installed locally

Decided by the user on 2026-11-10.
- Go is installed on the development machine, as Node was through nvm in M3. The local pre-push check then covers Go.
- CI gains a Go job, still on ubuntu and run by hand only ([D87](decision-log-phase-1-m2.md)).

### D99 — Both Go surfaces are built in phase 2

Decided by the user on 2026-11-10.
- [F23](../02-spec/f23-go.md) builds both Stainless Go surfaces: v1 (lithic-go style, `param.Field[T]`) and v2
  (openai-go style, `param.Opt[T]`, `OfX` unions).
- Why: an adopted SDK on v1 must regenerate as v1 without breaking its users. The cost is about 1.6× the Go work,
  reduced by building a shared core first, then v2, then v1.

### D100 — Every phase 1 carry-over item is in phase 2, gated on evidence

Decided by the user on 2026-11-10.
- Every item phase 1 moved to phase 2 gets a task.
- An item blocked on a missing Stainless source first gets an evidence task in M4. If no source turns up, it is re-owned
  with a reason on its F-page and never guessed.

### D101 — The phase 2 plan is approved, with four milestones

Approved by the user on 2026-11-10: [phase 2 plan v1](../07-implementation/phase-2-plan-v1.md).
- The milestones are M4 (evidence and seams), M5 (targets), M6 (workflow), and M7 (migration, parity proof and close).
  Each has one design, one proof and one sign-off. Lanes run in parallel inside a milestone.
- The user asked for fewer milestones than the six (M5 to M10) first proposed, so lanes replace separate milestones.
- The integration branch is `p2-integration`, cut from `origin/main` at `479fd2f7`. Task numbers continue from 300.
- Nothing is coded until each milestone's design is approved. M4 comes first.

### D102 — Build vs buy re-checked at the start of phase 2: D8 stands

Recorded 2026-11-10, from the [M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.1 (recon R3).
- None of the three triggers fires: stainful has no adoption and is dormant; Forge reads no `stainless.yml` and ships
  no SDK; Stainless is not open-sourced.
- The [build vs buy](build-vs-buy.md) page is corrected in M4:
  - stainful now emits TypeScript too;
  - Speakeasy's generator is open source under AGPL-3.0 (a reference-only watch item);
  - Ferrule is new;
  - Fern and liblab were acquired by Postman;
  - a fourth trigger is added: a vendor ships a `stainless.yml` importer with repo adoption.
- Re-check again at the start of phase 3.

### D103 — The M4 design is approved

Approved by the user on 2026-11-10, with every proposed decision as written ([M4 design](../07-implementation/phase-2/m4-design-v1.md) §6):
1. **Fixtures.** Seven reference fixtures: the anthropic Python and Go releases that share the TypeScript parity
   spec, isaacus, OneBusAway, hypeman-go and knock-go. openai-python v2.54.0 is a surface-only reference.
2. **Provenance.** A file counts as Stainless evidence only by the generated-file banner (Python, TS), the fixed-runtime
   rule (Go), or a codegen commit for a single line. Castiron output never counts.
3. **Formatters.** Ruff is bundled as pinned WASM. The Go writer emits gofmt-canonical source, checked by the pinned
   gofmt.
4. **Unsourced items** are owned by "phase 3, re-check on new evidence", and their diagnostics stay.
5. **Method names** are scoped per resource, amending D38, with its own mini-design in M5c.
6. **CI.** Python and Go jobs join the manual run. If a run costs more than about $1.50, the full matrices run only
   locally.
7. **Vintage.** stainlex reproduces the newest observed Stainless vintage for the newest edition, and an older vintage
   only where a pinned SDK shows it.
8. **Mock server.** Generated `scripts/mock` uses the vintage's mock server (Steady for current output). stainlex's own
   tests keep Prism.
9. **Names** as proposed: `IToolchain`, `ToolchainKind`, `ILanguageProfile`, `Toolchain/NotFound`,
   `reference-sdks-v1.md`, the two seed tools, `hosted-stainless-identifiers.constant.ts`, `check:matrix`,
   `test/reference/`.
10. **Toolchains are required.** `pnpm check` and the pre-push hook need uv, Python and Go, and fail with
    `Toolchain/NotFound` and an install hint.

### D105 — The Go v2 conformance floor is the evidence ceiling

Decided by the user on 2026-11-28, on the M5 gate 463 ([M5 Go plan](../07-implementation/phase-2/m5-go-plan-tasks-2-v1.md)).
Items 1, 2 and 4 are the user's ruling. Item 3 is the controller's ruling under it.
1. **The floor.** The Go v2 `f23-acceptance-1` floor is the evidence ceiling, not the planned `pass + divergence` ≥ 101.
   At gate 463 it is **58**: 44 pass and 14 divergence.
   - The ceiling is measured **per fixture**, because a refused shape refuses its whole fixture build (M5 design
     §3.0.4, "fixture isolation"). The task 463 evidence survey judged each fixture, and a fixture builds only when
     every shape in it is pinned on v2 or written as private behaviour (M5 design decision 1).
2. **The 40 scenarios.** The pagination (14), serialisation (13) and uploads (13) scenarios on the nine fixtures the
   writer refuses on v2 are re-owned to "phase 3, re-check on new evidence", as Go `notWritten` with `buildVariant: v2`.
   - The survey found that every one of the nine fixtures holds at least one shape that no pinned Stainless Go SDK shows
     on v2. openai-go is Castiron-generated, so it does not count (D103 item 2).
   - **26 of the 40 call a method that is itself refused.** Their reasons quote that method's shapes.
   - **14 are notWritten as fixture casualties.** Their own method uses no refused shape, and their reason names the
     sibling method the fixture is refused for:
     - `accounts.list`: f13-acceptance-2, -4-a;
     - `items.update`, `items.count` and `items.retrieve`: f19-acceptance-2-a, -2-b, -3-a, -4, -5,
       f19-unknown-fields-kept;
     - `items.issue`: f19-const-filled, whose own `x-stainless-const` body field is UNCONFIRMED as a top-level field;
     - `files.download`, `put_raw`, `put_note` and `summary`: f15-acceptance-5, f15-download-complete,
       f15-binary-body, f15-text-body, f15-text-response.

     They are re-checked when their fixture builds. Splitting those fixtures, or refusing per method, would let them
     be measured; that is a phase 3 option, and no task owns it yet.
3. **Three client behaviours (controller ruling).** A client option's `default` (any transport), its `server_variable`,
   and `client_settings.omit_stainless_headers` have no v2 pin either: per the survey, the header default is PARTIAL with
   no option, and the other two are NOT PINNED.
   - The Go writer now refuses them as `Unsupported/NotYetWritten`, owned by phase 3, as for any unpinned shape. They
     were `Unsupported/BehaviourNotWritten` Warnings before.
   - Their three scenarios (`f10-acceptance-5`, `f10-server-variable`, `f18-acceptance-5-b`) are `notWritten` on both
     surfaces.
   - **Cost:** the real config `test/fixtures/config/real/open-mrp-api` (`omit_stainless_headers: true`, with a Go
     target) now refuses its Go build. Before, it built with a Warning.
4. **The never-invent rule holds.** No shape is written without a pin. A new pin re-opens the re-owned scenarios.

**Dated note, 2026-11-28 (task 463), against D67.**
- Go writes a resource's `default_request_options.headers` in A's pinned form. The service options are merged with
  `opts = slices.Concat(r.Options, opts)`, and then the headers are prepended (A betafile.go:53-54@80df704).
- So in Go, a header set by the client's options beats a resource default header. D67 places resource headers after
  the client defaults, so this is the reverse order. That A's header comes from a resource config key is UNCONFIRMED.
- No scenario shows the difference yet, because Go does not write client default headers (still a Warning).
- Whoever writes client default headers for Go has to settle the order against D67.

**Dated amendment, 2026-11-28 (task 464, controller ruling under D105): the v1 floor.** D105's rule applies to the v1
surface the same way. The pinned non-Castiron v1 Go SDKs are L (lithic-go @008aeaf), K (knock-go @4b86a0d) and O
(OneBusAway Go @f279718). openai-go is Castiron and never counts (D103).
1. **The v1 floor is the v1 evidence ceiling:** `pass + divergence` = **41** (30 pass, 11 divergence), 0 fail,
   `notApplicable` 4, `notWritten` 76. The gate asserts the exact lists (`f23-acceptance-1 (v1, 1.27.3)`). Neither 87,
   92 nor 101 binds.
   - 41 is today's ceiling, not a permanent one. When follow-up 464-P lands (item 3), `f13-acceptance-5` leaves
     `notWritten`, and 464-P updates the exact v1 counts and the gate's lists.
2. **`notWritten` (76)** is v2's 59 plus:
   - the 14 streaming scenarios: no pinned v1 Go SDK streams (task 440), so 456's refusal stands;
   - the 3 `basic` scenarios (`f18-acceptance-1`, `f18-acceptance-4`, `harness-smoke-1`). They are fixture casualties
     of `accounts.list`. Its `cursor_page`, a next-cursor field with `has_more`, is PARTIALLY PINNED: K has a
     next-cursor field with no `has_more` (K pagination.go:255-354), and L has `has_more` only with `cursor_id`.
3. **The 40 pagination, serialisation and uploads scenarios carry their own `buildVariant: v1` reasons**, from the task
   464 v1 survey. The casualty split differs from v2:
   - **Pagination:** body cursor, backward `cursor_id`, cursor_url, offset, page_number, the top-level-array fake_page
     and `continue_on_empty_items` are NOT PINNED on v1.
     - `f13-acceptance-5` (`pagination-single`) is the one pinned shape: L's `CursorPage` (pagination.go:14-121). It
       is refused only because v1 writes no page types or auto-pager yet. That is a writer gap, owned by follow-up
       **464-P** (M5, F23; the controller's ruling from the task 464 review), not by phase 3.
     - The engine's v1 refusal is split to match: L's forward `cursor_id` form names 464-P and is owned by F23 (M5).
       Every other scheme is an evidence gap owned by phase 3.
   - **Serialisation:** a nullable params field is NOT PINNED. K's and L's specs are not pinned, and O's pinned spec
     (c42d3d0a) has no nullable parameter. That refuses `items.list` (its `cursor`) and `items.update` (its `nickname`).
     - The inline query object `filter` is pinned on v1 (K message.go:1380, 1434-1452), but writing it alone unlocks
       nothing.
     - Also not pinned: `x-stainless-useDefault` (`UseDefaultParam` has 0 callers) and `nested_format: dots`.
     - The scalar header param is PARTIALLY PINNED (L card.go:1324).
   - **Uploads:** multipart params, binary and text bodies and responses, and the form-urlencoded body are NOT
     PINNED on v1. Every uploads scenario's own method is refused there, so none is a casualty on v1.
4. **Divergences (11):** v2's 14, less `f14-acceptance-2`, `f14-acceptance-4` and `f18-acceptance-4`, whose
   scenarios are notWritten on v1. Each remaining one is the same on O, and its scenario file now cites O. No v1-only
   divergence is pinned.
5. **The v1 name clashes are refused (the 460 review's carry).** `NameCollisionService.listV1Collisions` refuses,
   as `Unsupported/NotYetWritten`:
   - a v1 `client_name`, or its `New<Name>`, that equals the name of a written runtime, service, constructor, params
     struct or model type;
   - 450's member clashes on v1: a resource field against `Client`'s `Options` and runtime methods, and a method named
     `options` against its service's `Options`.

**Dated amendment, 2026-11-28 (task 464-P, controller ruling under D105): the new v1 ceiling.** Follow-up 464-P writes
every v1 page form that a pinned v1 SDK shows whole ([Go output observed, part 10](../03-stainless-reference/go-output-observed-v1-10.md)):
- L's forward `cursor_id` page (L pagination.go:14-121@008aeaf);
- K's top-level next-cursor page, with no `has_more` (K pagination.go:255-354@4b86a0d);
- K's next-cursor page with its cursor in `page_info` (K pagination.go:13-133@4b86a0d).

Each comes with its auto-pager, the v1 paged method and its `AutoPaging` twin (L card.go:92-112@008aeaf), and driver
support.
1. **The v1 ceiling is now 42**: 31 pass, 11 divergence, 4 notApplicable, 75 notWritten, 0 fail. `f13-acceptance-5`
   passes, and its v1 `notWritten` entry is removed. No other scenario builds, because each other paged fixture also
   holds a form no pin shows. The gate asserts the new exact lists. v2 is unchanged (44, 14, 4, 59, 0).
2. **Every other v1 page form stays an evidence gap owned by phase 3.** That includes `basic`'s next cursor with
   `has_more`, a backward `cursor_id`, a body cursor, cursor_url, offset, page_number, a top-level-array fake_page
   and `continue_on_empty_items`. The engine's refusal names the written forms.
   - **Fix round 1 (2026-12-04).** Also refused: a request or response field with no purpose, an item id nested in
     the item, and a nested request parameter.
     - K sends `query_options.cursor` as a dotted key (K pagination.go:289@4b86a0d), but there the method's own param
       is the object `query_options` (K providerslack.go:214), which v1 does not write.
     - The SDK model matches the leaf's name, so the dotted key would follow a first request that sent `cursor`.
     - The cursor parameter is now found by its purpose. The counts are unchanged.

### D106 — One online seed of the baseline test toolchains

Decided by the user on 2026-12-04, so the M7 parity proof can run the baseline SDKs' own test suites. It permits one
online seed, only through the project's pinned reference and seed tools (`pnpm reference:fetch <pin>`,
`tools/seed-sdk-store.mjs`, `tools/seed-python-wheelhouse.mjs`, and extensions of them).
1. **TypeScript.** Each TS parity baseline's lockfile and jest config are re-pinned: they are added to that fixture's
   `reference.json` pinned files at the **same** pinned commit, and no pin moves to another commit. These go into the
   pnpm store:
   - `@swc/core`, including its non-Windows platform binaries, so CI's Linux runner works;
   - `typescript` 5.8.3, `@types/node` ^20, `dockerode` ^4 and `@types/tar-stream`;
   - whatever exact versions the re-pinned lockfiles resolve for the jest toolchain they need (jest, ts-jest or
     @swc/jest, and so on). The versions come from the pinned lockfiles, never "latest".
2. **Python.** The `docstring_parser` and `inline_snapshot` wheels go into the wheelhouse, at the versions in the pinned
   anthropic-sdk-python lock (`requirements-dev.lock` or `uv.lock` at 40155da).
3. **pyright.** `pnpm seed:pyright` is part of the same approval, for F22 acceptance 5.
4. **Nothing else touches the network.** No registry install happens during a build or a test.

**Dated note, 2026-12-04 (seed task): what the seed read into D106, for the user to ratify.**
- **The re-pins.** The re-pin added only these files at the pinned commits, and every earlier SHA-256 stayed the same:
  - `anthropic-0.85.0` (43686025) and `isaacus-typescript-3c85fd30`: `yarn.lock` and `jest.config.ts`;
  - `hypeman-ts-22f83f9d` and `grid-js-sdk-f876a478`: `pnpm-lock.yaml` and `jest.config.ts`.
- **The Python lock was not pinned.** To read the versions from it, `requirements-dev.lock` and `uv.lock` were
  pinned for `anthropic-sdk-python-0.90.0` at 40155da, in the same way.
- **Five more wheels.** inline_snapshot cannot install without its dependencies, so these were added at `uv.lock`'s
  versions and hashes: asttokens, executing, rich, markdown-it-py (4.0.0 from Python 3.10, 3.0.0 below) and mdurl.
- **Which lock was used.** `uv.lock` was chosen over `requirements-dev.lock` because it carries the hashes.
- **The non-Windows binaries.** These are read as Linux x64 glibc, the CI runner's platform.
- **anthropic's runtime dependency.** anthropic pins no `package.json`, so its seed manifest also lists its runtime
  dependency `json-schema-to-ts`.
- **What the TypeScript seed keeps.** The seed installs only the baselines' runtime dependencies and jest toolchain.
  Linters, formatters and the `tsc-multi` GitHub tarball are left out. It refuses any version the pinned lockfile
  does not hold.

**Dated note, 2026-12-04 (seed task): the TypeScript store seed stops at the workspace trust policy.** The seed holds
its scratch install to the workspace's own supply-chain block (`minimumReleaseAge`, `trustPolicy: no-downgrade`,
`trustPolicyExclude`, `blockExoticSubdeps`).
- pnpm refuses `undici-types@6.21.0` with `ERR_PNPM_TRUST_DOWNGRADE`. It is a dependency of `@types/node` 20.19.11,
  which every baseline lockfile resolves.
- pnpm's cached registry metadata shows that 6.13.0 to 6.19.2 carry provenance attestations. 6.19.3 (2024-07-22)
  onwards carry none, and 6.21.0 was published on 2024-11-13.
- So this is a drop on the same line, not the backport pattern that `semver@6.3.1`'s exclusion records. The
  exclusion list was not widened.
- The TypeScript store seed waits for a user ruling: either exclude that version for the seed's scratch install
  only, or keep the refusal.

**Dated amendment, 2026-12-04 (user decision, relayed by the controller): one trust exception.**
- `undici-types@6.21.0` is exempt from `trustPolicy`, and only in the baseline-test seed's scratch install. It is the
  `trustPolicyExclude` field of `tools/seeds/typescript-baseline-tests.json`, which is appended to the workspace's list
  in the scratch `pnpm-workspace.yaml`. The workspace's own `pnpm-workspace.yaml` and its trust settings are unchanged.
- **Any further package pnpm refuses is reported, not excluded.** Each further exclusion is the user's call.

**Dated amendment, 2026-12-04 (user decision, relayed by the controller): ratifications and three more packages.**
- Two items from the first dated note are ratified:
  - the re-pin of anthropic-sdk-python's `requirements-dev.lock` and `uv.lock`;
  - the five extra wheels.
- Also approved: `zod`, `@modelcontextprotocol/sdk` and `deep-object-diff`, at the anthropic TS baseline's locked
  versions, through the same seed tool.
  - Their specifiers come from the pinned `yarn.lock`: `@modelcontextprotocol/sdk@^1.24.2` resolves to 1.24.2, and
    `deep-object-diff@^1.1.9` to 1.1.9.
  - `zod` is `^3.25.0 || ^4.0.0`, the yarn key that is not `@modelcontextprotocol/sdk`'s own `^3.25 || ^4.0`. It
    resolves to 4.1.11 in the lock, and both 4.1.11 and 4.1.13 are locked.
  - That these are the repository's own root specifiers is UNCONFIRMED. anthropic 0.85.0 pins no `package.json`.
- Running the seed showed the published `package.json` of `@anthropic-ai/sdk` 0.85.0 (`pnpm.overrides`,
  `overrides` and `resolutions`) sets `minimatch: ^9.0.5`. Without that override, `pnpm import` resolved `minimatch`
  3.1.5, `brace-expansion` 1.1.22 and `concat-map` 0.0.1, which the yarn lock does not hold. The seed refused them, but only after that install had fetched them.
  The anthropic manifest now carries the override, from the published file rather than an inference.
- **The result.** anthropic, isaacus and hypeman are seeded. grid is not: pnpm refuses its pinned lockfile's
  `tsc-multi@1.1.9` (`ERR_PNPM_MISSING_TARBALL_INTEGRITY`, a GitHub tarball with no integrity field). It is refused
  even though the pruned manifest leaves it out. It is reported for the user's call, not worked around.
- **Resolved (controller ruling, 2026-12-04): grid stays unseeded.** It is a D107 phase 3 fixture, and its pinned
  lockfile is not edited.

**Dated amendment, 2026-12-04 (user decision, relayed by the controller): the Go parity baselines' modules.**
- **What is allowed.** A one-time online seed of exactly the module versions in the pinned `go.mod` and `go.sum` of
  the three Go parity baselines, only through `tools/seed-go-modules.mjs` and its seed files (task 635 concern 4,
  rows GH2 and GO3):
  - hypeman-go @8dd4897, including its own tree's dependencies such as go-containerregistry and gorilla/websocket;
  - OneBusAway Go @f279718, such as gjson v1.14.4;
  - anthropic-sdk-go @80df704, such as aws, go-vcr, jsonschema, oauth2 and the Google API modules.
- **The pins.** All three `go.mod` and `go.sum` files were already pinned at those commits, so nothing was re-pinned.
- **How the seed works.** `tools/seeds/go-baselines.json` lists the baselines. The seed fetches each pinned tree,
  copies it into a scratch directory and runs `go mod download` there. Go downloads the modules that tree's packages
  and tests need, and checks each one against the pinned `go.sum`.
- **The cache key.** The `go.mod` and `go.sum` hashes join the Go module cache key, so the key changes. A miss still
  names `pnpm seed:go`.

**Dated amendment, 2026-12-05 (user decision, relayed by the controller): nox for the Python type-check gate.**
- **What is allowed.** The `nox` wheel and its dependencies are seeded into the wheelhouse at the versions in lumaai-python's
  pinned `requirements-dev.lock` (`6360134a`), only through `tools/seed-python-wheelhouse.mjs` and
  `tools/seeds/python-wheels.txt`: nox 2025.11.12, argcomplete 3.6.3, colorlog 6.10.1, dependency-groups 1.3.1, humanize
  4.13.0, virtualenv 20.35.4, distlib 0.4.0, filelock 3.19.1 and platformdirs 4.4.0.
- **The pin.** That lock was added to `lumaai-python-6360134a`'s `reference.json` at the same commit; no earlier SHA-256
  moved.
- **The hashes.** One read-only lookup per seeded package of PyPI's JSON metadata for that exact version (nine), plus
  two unused lookups, attrs 25.4.0 and packaging 25.0 (checked, not seeded). No other lookup. The seed then verifies every download against them with `--require-hashes`.
- **Existing pins kept** (controller ruling): attrs 26.1.0, tomli 2.5.0, packaging 25.0 and typing-extensions 4.15.0
  already satisfy nox's and virtualenv's requirements, so the lock's attrs 25.4.0 and tomli 2.3.0 are not added.
  importlib-metadata and zipp are not added either: nothing seeded requires them.
- **The cache key.** The pin list changes the wheelhouse key, so CI re-seeds. A miss still names `pnpm seed:python`.

### D107 — Fixtures refused by later-phase keys are re-owned to phase 3

Decided by the user on 2026-12-04.
1. The parity fixtures whose builds are refused by keys a later phase owns are re-owned to **phase 3**: isaacus
   (TypeScript and Python), honcho and grid.
2. Their refusals are kept as recorded ([P1](../01-principles/principles.md)). No key is silently dropped to make a
   fixture build.
3. M7's acceptance closes on the fixtures that build, where possible.

### D108 — Hypeman: the wire-equality part goes to phase 3

Decided by the user on 2026-12-05 (recorded 2026-12-06; until then only in the M7 close progress ledger).
- Hypeman's wire-equality part of F23 acceptance 3 and F21 acceptance 4 is re-owned to **phase 3**. Its one check 3
  difference is that the baseline's tests send no request (H6), so a wire comparison proves nothing
  ([output parity](../04-migration/output-parity.md), round 2 note).
- Those acceptances close on checks 1 and 2 where hypeman reaches 0.

### D109 — F22 acceptance 3 closes on lumaai-python, its check 2 rows a measured runtime-version difference

Decided by the user on 2026-12-06.
- F22 acceptance 3 closes on the adopted lumaai-python `6360134a`. Checks 1 and 3 pass.
- Check 2's 10 rows are accepted as a **measured runtime-version difference**. All of them are additive optional
  keyword arguments: `content` on the client's `post`, `put`, `patch` and `delete` (8 rows, sync and async), and
  `options` on the `Stream` and `AsyncStream` constructors (2 rows).
- The pinned anthropic-sdk-python changelog dates both members after lumaai's 1.18.2 (2025-12-19): 0.76.0 (2026-01-13)
  "add support for binary request streaming" and 0.84.0 (2026-02-25) "add request options to SSE classes".
- The rows are not stainlex bugs: the runtime's cited edition, OneBusAway python-sdk `@b90fe1f`, has both members.
- No config key selects the older vintage (lumaai's config has no `edition`), so this is a ruling, not a fix row.
- **Owner:** a phase 3 re-check (`python-parity-expectations.ts`).
- **Limit:** this settles the parity verdict only. A real adoption of the pinned tree still refuses on these rows
  (`Adoption/PublicSurfaceDrift`).

### D110 — `build --integrate --target` selection; no `--target` keeps the every-target rule

Decided by the user on 2026-12-06. It closes the [F46](../02-spec/f46-stainless-migration.md) open row "`build --integrate` needs a mapped clone for every enabled target".
- `stainlex build --integrate --target python` integrates only the named targets. A customer whose one `stainless.yml` drives several repositories (lumaai: node and python) can integrate the one clone the workspace maps.
- `--target <target>` is **repeatable**, as `--spec`, `--scenario` and `--repo` are. A comma is part of the name, not a separator.
- With **no `--target`** the rule is unchanged: every enabled target needs a mapped clone, or the run is refused.
- A name the config's `targets` does not list, or lists with `skip: true`, is a usage error (exit `2`, `targetSelectionInvalid`) naming the target, raised before anything is built. The unknown-name rule is the user's decision; the disabled (`skip: true`) case is the controller's, added in the task brief of 2026-12-06 ("an unknown or disabled target name is a usage error"). A skipped target being unselectable is consistent with [P1](../01-principles/principles.md): selecting it would override its `skip: true` without saying so.
- A target stainlex has no writer for is refused the same way (implementer's call), because the build would otherwise write nothing for it without saying so (P1).
- `--target node` is refused with a reason that names the fix: the loader reads `targets.node` as `targets.typescript`, so the message says it is built as the typescript target and to pass `--target typescript` (implementer's call; no alias).
- **Plain `build` honours `--target` too** (implementer's call under this decision). F42's command table has listed `stainlex build [--target <t>...]` since phase 1, and the selection is one rule in the pipeline, applied to both paths, so it is never silently ignored.
- The SDK model is still built from every enabled target, so a selected target's files are byte for byte what a build of every target writes for it (the reserved type names, D46 and D52, do not change). `cli-program.acceptance.spec.ts` proves it on two mapped targets, with a nested type name that only the unselected python target reserves.
- Stainlex's own rule, UNCONFIRMED: Stainless documents no local target selection.

### D111 — anthropic-ts: check 1 goes to phase 3, and nock is not seeded

Decided by the user on 2026-12-06, on the M7 parity round 5 report (`p2-anthropic-ts5`).
- anthropic-sdk-typescript 0.85.0's check 1 is re-owned to **phase 3**. None of its 39 rows can be cleared by a
  stainlex fix:
  - 28 are hand edits inside generated files and the implicit-`any` rows that follow from them (`stream`, `parse`,
    `toolRunner`, `ToolError`, `BetaToolRunner`, `APIError#type`;
    [typescript output observed 2](../03-stainless-reference/typescript-output-observed-2.md) AN-M7 12);
  - 8 are names that come only from Anthropic's private config (`BetaRawMessageStreamEvent`, `BetaMessageParam`,
    `BetaToolUnion`, `BetaToolResultBlockParam`, `completions`);
  - 3 are `nock` rows.
- **`nock` is not seeded.** D106 is not widened.
- **hypeman-ts stays the tier A TypeScript fixture.**
- **Owner:** phase 3, in `typescript-parity-expectations.ts`.

### D112 — anthropic-go goes to phase 3

Decided by the user on 2026-12-06, on the read-only anthropic-go refusal survey (M7 close ledger).
- anthropic-sdk-go 1.31.0 is re-owned to **phase 3**. Its 91 `Unsupported/NotYetWritten` refusals stay recorded
  (P1).
- Writing all 91 would still leave check 1 failing on hand edits inside generated files at `80df704`, the same
  blocker as D111:
  - the `Input json.RawMessage` field marked as a custom modification (`message.go:1457-1458`,
    `betamessage.go:1863-1864`), which hand-written `messageutil.go:48-51` reads as bytes;
  - the hand-written `CalculateNonStreamingTimeout` (`client.go:134-159`) that `MessageService.New` calls.
- **Owner:** phase 3, in `go-parity-expectations.ts`.

### D113 — Go leaves out a declared model no method reaches

Decided by the user on 2026-12-06.
- The Go target does not write a model the config declares when no method reaches it, as hypeman-go shows: hypeman's
  config declares `build_policy` and `port_mapping` (stainless.yml:90, 196@ebac695), no method's types reach either
  schema, and hypeman-go 0.21.0 writes neither (`8dd4897`).
- `force_generation: true` keeps such a model. The config reference describes the key as generating a model even when
  no endpoint uses it ([config reference, resources](../03-stainless-reference/config-reference-resources.md)).
- **UNCONFIRMED:** one pin, plus that wording. No second Go pin shows the case; hypeman-ts declares the same two
  models ([Go output observed, part 23](../03-stainless-reference/go-output-observed-v1-23.md), section 2).
- TypeScript keeps writing such models, as hypeman-ts does (src/resources/builds.ts:157@22f83f9). Python is unchanged.
- The SDK model records the fact as `IModelDefinition.isMethodReached`, beside `wireUse`, and the closure of the forced
  models as `isForcedReached`: Go writes every model either reaches, so a forced model's references are written with it. *(Note 2026-12-08: now `isReachedByMethod` and `isReachedByForcedModel`.)*
- **Conservative scope (fix round 2 ruling, 2026-12-06).** A model a bound operation names anywhere in the spec, an error
  response or an envelope `unwrap_response_fields` removes included, counts as reached, so Go writes it as before D113.
  D113 removes only what the pin shows removed.
- **Owner:** a phase 3 re-check against more Go pins, and of anthropic-go's stream event models (D112: its derived config
  links no `stream_event_model`) against the real config if it is ever published.
