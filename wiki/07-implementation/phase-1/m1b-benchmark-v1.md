---
title: M1b large-spec benchmark (v1)
version: 1
status: harness built; numbers provisional (taken under load), to be re-run serially
milestone: M1b
---

# M1b large-spec benchmark (v1)

Task 47 of the [M1b proof plan](m1b-proof-plan-v1.md) (design §3E, §6) measures how `stainlex lint` and
`stainlex build` behave on a spec far larger than the parity case. There is **no gate**: the page records
what the generator does, so a later regression or improvement can be seen.

## The spec and its licence

| Field | Value |
|---|---|
| Spec | Cloudflare's published OpenAPI document, `openapi.json` in https://github.com/cloudflare/api-schemas |
| Pinned commit | `37e7a4ae9c5123a2c58929a100c42cb4584edc57` (2026-10-02), the last commit before the Cloudflare SDK reference commit used in Task 25 |
| Download URL | `https://raw.githubusercontent.com/cloudflare/api-schemas/37e7a4ae9c5123a2c58929a100c42cb4584edc57/openapi.json` |
| SHA-256 | `c6c066c4360a21c4cb8d3e3dc9341e9a8538635e6f804ef6cc8d6700c1eee31a` |
| Size | 26,672,955 bytes (OpenAPI 3.0.3; 3,645 operations, 577 distinct first tags) |
| Licence | BSD-3-Clause, `Copyright (c) 2022, Cloudflare`. Source: the repository's `LICENSE` at the pinned commit, https://raw.githubusercontent.com/cloudflare/api-schemas/37e7a4ae9c5123a2c58929a100c42cb4584edc57/LICENSE, retrieved 2026-11-03 (SHA-256 `592676df…65c9`). Cited in [Task 25 research §17](../../99-method/raw/09-m1b-research.md) (Q27, row [CS]) |

**Third-party material.** The spec is Cloudflare's, not stainlex's. It is **never committed**: `pnpm
benchmark:fetch` stores it in the git-ignored `test/benchmark/.cache/` beside the licence text
(`cloudflare-LICENSE.txt`, SHA-256 `592676df…65c9`), so the copyright notice stays with the copy. The
repository holds only the pin, `test/benchmark/benchmark-reference.json`.

## Method

1. `pnpm benchmark:fetch` downloads the spec and the licence, refuses either unless its SHA-256 is the
   pinned one, and renames it into the cache only after the check. The benchmark never fetches. With the
   cache missing or its hash wrong, `pnpm benchmark` stops with a message naming `pnpm benchmark:fetch`.
2. **The config is derived mechanically.** One resource per first tag (snake_case), one method per
   operation named by its snake_case `operationId`, a clashing name numbered (`name_2`). The spec's own
   path and verb order is kept, so the same spec derives the same config. No tuning, no Stainless config
   exists for it.
3. **`lint` runs on the whole derived config.**
4. **`build` runs on the config pruned of what the TypeScript writer cannot write yet.** Every spec
   node an `Unsupported/NotYetWritten` diagnostic points at is found. A method is dropped when its
   operation is pointed at, or when its operation (or its path's own `parameters`) reaches, through
   `$ref`s, a reusable part that is (a nested type of a shared model fails every method that returns the
   model). A pointer into a path but not into one verb (`/paths/<path>/parameters/...`) points at
   something every verb shares, so it drops every method of that path. The pruned config is linted
   (not timed) until it reports no `Unsupported/NotYetWritten`; this took one round.
5. Each command runs **three times** in a child process; the result is the **median** wall time and the
   median peak resident set size. The CLI process reports its own `process.resourceUsage().maxRSS` as it
   exits (a `node --import` probe), because Node reports no peak memory for a child. Diagnostics are
   counted from the last run.

Run it with `pnpm benchmark` (it builds first). It writes `test/benchmark/.tmp/results.json`.

## Method counts

| Config | Resources | Methods |
|---|---|---|
| Full (linted) | 575 | 3,645 |
| Pruned (built) | not recorded | 1,627 |

The 3,645 operations carry 577 distinct first-tag spellings but make 575 resources, because two pairs
of tags are the same name in snake_case: `brand_protection` and `Brand Protection`, `webhooks` and
`Webhooks`. Each pair is one resource, and a method name that clashes across the pair is numbered
(`name_2`).

The full config lost 2,018 methods to pruning. The count of `Endpoint/NotConfigured` notes in the build
(2,018) agrees.

## Results (provisional, taken under load)

Taken on 2026-11-03 on win32 10.0.26300, 13th Gen Intel Core i5-13450HX, Node v24.16.0, **while other
test suites were running on the machine**. Do not quote these numbers; the plan is to re-run
`pnpm benchmark` serially and replace the table.

| Command | Methods | Wall time (median of 3) | Peak RSS (median of 3) |
|---|---|---|---|
| `lint`, full config | 3,645 | 137.8 s | 1.88 GiB |
| `build`, pruned config | 1,627 | 89.7 s | 2.23 GiB |

Diagnostics of the full lint include 3,323 `Unsupported/NotYetWritten` errors, 325
`Config/NotYetHonoured` errors and 6,987 `Name/Collision` warnings; the complete counts by code are in
`results.json`.

## Finding: the pruned build does not write its target

The pruned build **fails at the TypeScript target's lint step** (`LinterCommandError`, no target
written). tsc rejects 7 generated test files, for example
`tests/api-resources/token-validation-token-rules.test.ts(11,86): error TS2345: Argument of type '{}' is not assignable to parameter of type 'string'`;
that file is the generated test of `get /zones/{zone_id}/token_validation/rules`.

**Cause: the mechanism is confirmed on a reduced fixture**, by a unit test and an acceptance compile
of the generated `tests/` (commits `23f0db6` and the fix round that followed it). `TestValueService` treated
an `allOf` as an object: the failing operation's query parameters use the schema `api-shield_uuid-2`, which
the report reads as an `allOf` of a string and a `$ref` to a string model, written as the intersection
`Uuid & string`. The writer kept only the object-literal values of the parts, so it wrote `{}`. A composition
of scalars now takes the one value that satisfies every part (one primitive kind, and the one value its
enums and constants share); any other composition of scalars is refused as `Unsupported/NotYetWritten`
(owner F35, M2) rather than written with a value that fails tsc. The 7 Cloudflare files are not re-verified
and may have other causes: that happens at the serial benchmark re-run.

The benchmark records the failure (`buildFailedTargets` in `results.json`) instead of gating on it, so
the build time above is the time to that failure, **not** the time of a build that passes its checks.
Re-run once that fix has landed to measure a build that passes its checks.

**Appended 2026-11-04 (ruling P12-a): the benchmark config binds credentials.** The 401 failures at the test
step were not a generator bug in the AND pair: the derived config had no `client_settings`, so the client had no
option bound to any security scheme and sent no credential (stainlex builds credentials only from
`client_settings.opts.*.auth`). `writeBenchmarkConfig` now declares three non-nullable string options,
`api_token`, `api_key` and `api_email`, each with `auth: { security_scheme: <same name> }`, the three
header schemes the operations' security alternatives use (`user_service_key` is never needed alone). A check
over the cached spec finds all 3645 operations satisfiable by those three. The generator now refuses the general
case (ruling P12-b, [pending work](../../05-roadmap/pending-work.md) §2), so a config without them fails at
lint as `Unsupported/NotYetWritten`. Re-run the benchmark for the numbers of a build that passes its tests.

**Appended 2026-11-04 (ruling P12-d).** The earlier count of 3645 satisfiable operations assumed the generator
dropped scheme names the spec does not define. It no longer does: such a name stays in its alternative and raises
`Security/SchemeNotFound` (Error) at the operation's `security`. The 3 operations on the undefined
`pages_upload_token` therefore fail lint. The harness prunes the methods located by `Security/SchemeNotFound` the
same way it prunes `Unsupported/NotYetWritten`, so the pruned method count falls by those 3 (the generator absorbs
nothing).

**Appended 2026-11-06: acceptance run passes.** At commit `8a64ded` (branch `m1-pipeline`, the M1b test-value
fixes D1–D6), on the same machine (13th Gen Intel Core i5-13450HX, Windows 11, Node v24.16.0), three runs per
command, with a 6 GiB heap cap per process:

| Command | Methods | Median wall time | Max RSS |
|---|---|---|---|
| `lint`, full config | 3,645 | 92.4 s | 1.89 GiB |
| `build`, pruned config | 3,296 | 367.0 s | 3.75 GiB |

`buildFailedTargets` is empty: the generated TypeScript SDK passes its type-check and all of its generated tests
against the Prism mock (6,592 generated tests, none failed; the run records no per-test counts, and the run at
`92f91ec` had 40 skipped). The build time
is now the time of a build that passes its checks. The pruned config leaves out 349 of the 3,645 methods: those
the writer cannot write yet (`Unsupported/NotYetWritten`) and those reaching such a shape through a `$ref`.
The run before this one, at `92f91ec`, failed 6 tests; the two causes (the mock honouring a `readOnly` only on a
`$ref` target, and a `not` over `anyOf` alternatives) were fixed in D6.
