---
title: M1 design (v1) — the pipeline to spec, plus the first real API built end to end
version: 1
status: approved 2026-10-31 (D29–D42)
milestone: M1
---

# M1 design

This page describes what milestone M1 of **stainlex** must deliver. Stainlex is the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration. The page is the input to the
M1 task plans. It records the user's answers of 2026-10-31 as decisions; the builder's own calls are marked
**(builder's call)**.

## 1. Intent

M0 proved the seams: an unchanged `stainless.yml` and one OpenAPI file go in, and a type-checked, tested
TypeScript SDK comes out. The first try on a real API showed where it stops. Building an SDK for the Atoa
API (41 operations, spec rebuilt from docs.atoa.me) failed:
- one method needs query parameters and a body together;
- three methods need two path parameters;
- 23 of 74 generated tests were rejected by the mock, because test values ignore enums, formats and bounds.

M1 has two jobs:
1. **Finish the spec pipeline** (F1–F8) to every acceptance criterion: everything between reading the inputs
   and the SDK model.
2. **Make a real API build end to end.** The Atoa SDK builds with all 41 operations and its generated tests
   pass. The features that needs are pulled forward from M2.

M1 is done when a user can point stainlex at a real-world spec and config and get a working SDK, or a
located, actionable diagnostic for each thing that is not supported yet, never a silent gap.

## 2. Decisions (user, 2026-10-31; recorded as D29–D42 in the decision log)

| # | Decision |
|---|---|
| D29 | M1 includes making the Atoa SDK build with all 41 operations. This pulls forward from M2: test values that respect enums, formats and bounds; query and body in one method; methods with two or more path parameters |
| D30 | Acceptance criteria that need TypeScript-output features owned by later milestones are proven on real output: their **TypeScript owners are pulled into M1** |
| D31 | Criteria that need Go, Terraform, the docs site or code samples are proven at the SDK-model level in M1, and re-checked on output when those targets ship |
| D32 | F2's "real customer `stainless.yml`" comes from public repositories found on GitHub (licence permitting), plus a synthetic config covering every documented key |
| D33 | F5's worked transform examples (S12) are recovered from archive.org, paraphrased into fixtures with their expected results |
| D34 | Normalizer `v2`: implement every documented v1→v2 difference. When `v2` is on, a Warning says that undocumented differences may remain. This replaces G49's Error for that switch |
| D35 | `--allow-remote-refs` fetches remote `$ref`s over the network: opt-in, verified, cached. Without it, `Schema/ExternalReference` and no network. It is the only networked path |
| D36 | A target without `output_path` is still refused (exit 2) with an actionable message; no invented default |
| D37 | The output-folder rule stays strict until F37 (phase 2) |
| D38 | Where Stainless behaviour is UNCONFIRMED: research archive.org first; if still unknown, choose the closest documented behaviour, label it UNCONFIRMED in the wiki, record a ruling with its cost if wrong, and keep building |
| D39 | `fail_on` stays a CLI flag only (`--fail-on`). "`fail_on` in config" is dropped from M1, and the wiki contradiction is fixed |
| D41 | The Atoa check passes with no workarounds: M1 also builds deepObject query serialisation (`metadata[key]=value`), test values that match a schema's `pattern`, array `minItems`/`maxItems`, and a model for `properties` together with `additionalProperties` |
| D42 | Normalizer `v1` reproduces Stainless's v1 output exactly, including its documented bugs, and raises a Warning at each place a v1 bug changes the output, pointing at normalizer `v2` |
| D40 | Execution is like M0: versioned plans approved first, then subagent-driven tasks, each reviewed and committed on a local branch; push or merge only on the user's say-so |
| — | The Atoa check lives **outside** stainlex, in `C:\AtoaWorkspace\atoa-sdk`. Stainlex stays free of Atoa-specific code, names and configuration |
| — | Scale: a repeatable benchmark on a large public spec reports lint and build time and memory. No hard gate in M1; the target is set from the numbers |

## 3. Goals

**A. The spec pipeline, F1–F8, to full acceptance.** Every numbered criterion on the eight feature pages,
plus F42 acceptance 3 and 5, as named tests `<feature>-acceptance-<n>`. Highlights:
- **F1:** Swagger 2 upgrade; multi-file specs with per-file locations; several root specs with conflict
  detection; remote refs per D35; deterministic hash and order.
- **F2:** discovery from subdirectories; the JSON schema for editor completion; real configs give 0 Errors.
- **F3:** the full edition registry; generator pinning; `Config/UnknownEdition`.
- **F4:** `ignored` rules (the three `location` forms), stale-ignore Notes, refusing to ignore a Fatal,
  byte-stable JSON.
- **F5:** every transform command, with `Transform/Failed` and `Transform/Useless`.
- **F6:** subresources, positional parameters, aliases, `skip`/`only`, `unspecified_endpoints`,
  `unwrap_response_fields`, endpoint accounting.
- **F7:** shared and inlined models, unions and enums in the SDK model, `custom_casings`, title vs ref
  naming, normalizer v1 and v2 (D34).
- **F8:** the whole extension catalogue with placement checks, typo suggestions and config-vs-spec conflicts.

**B. TypeScript owners pulled forward from M2** (D29, D30). Only the parts the criteria and the Atoa API need:

| Owner | What M1 builds |
|---|---|
| F6 / F21 | Methods with two or more path parameters, following F6: by default only the last one is positional and the others go in the params object (as in the Anthropic reference, `versions.retrieve(version, { skill_id })`) |
| F19 | Query and body in one method; deepObject query objects (D41); presence and `x-stainless-empty-object` / `x-stainless-useDefault` |
| F11 | Auth through `x-stainless-auth` and the documented `client_settings` forms; API-key header auth |
| F13 | Pagination where the F8 criterion needs `x-stainless-pagination-property` to change output |
| F21 | `x-stainless-typescript-use-array-suffix`; enum and union types written as TypeScript unions |
| F35 | Test values that respect enums (first value), formats (`uri`, `email`, `uuid`, `date`, `date-time`), numeric bounds, string lengths, `pattern` (a deterministic value matching the regex) and array `minItems`/`maxItems` (D41) |
| F7 | `properties` together with `additionalProperties` modelled as an object with an index signature (D41) |

**C. No silent gaps.** Every shape M1 does not write is a located diagnostic raised at the SDK-model stage, so
`lint` reports it and `lint` and `build` agree (closes G22 and G47-I5). This also covers the silent drops the
parity plan left for M1:
- `allOf` beside `properties`;
- a parameter with no `in`, or an invalid one;
- a `requestBody` with no or empty `content`;
- a `default`-only response;
- a JSON success response with no schema.

`application/json; charset=utf-8` and `+json` media types are read as JSON.

**D. The CLI commands of M1:** `lint --watch`, `schema`, `spec --transformed` and `workspace init|status`.

**E. Checks that prove M1 against real input.**
- **Parity gate:** the M1 cases pass, and `flattenSubresources` is removed. The cases are `messages.create`,
  `countTokens` and the invalid-body error class; a nested resource (`messages.batches.retrieve`); and the
  surface checks for `api.md` type names and acronym casing (`Base64PDFSource`).
- **Atoa check:** in `atoa-sdk`, all 41 operations are configured with nested resources and `stainlex build`
  passes its own generated tests against the mock, with no skips or spec adaptations (D41).
- **Benchmark:** a large public spec, with a report only.

## 4. Non-goals

- **Targets other than TypeScript.** Go, Python, Terraform, docs and code samples are proven at model level only (D31).
- **Phase 2 work:** adopting existing SDK repositories (F37), publishing, releases and change detection.
- **Relaxing the output-folder rule** (D37).
- **Byte parity** with Stainless output ([D15](../../06-decisions/decision-log.md)).
- **A config `fail_on` key** (D39).

## 5. Anti-goals: failure even if the tests pass

- Any construct silently dropped or written as code that cannot work.
- Any invented Stainless key, default, diagnostic or behaviour presented as confirmed (D38 governs the unknowns).
- Any network access without `--allow-remote-refs`.
- Any regression of M0 determinism (P3), atomic output (G32) or the output-folder guard (G41).
- Atoa-specific code, names or configuration inside the stainlex repository.

## 6. Inputs and fixtures

- **Synthetic fixture** `test/fixtures/acme/m1/`, grown to exercise every M1 feature.
- **Real `stainless.yml` files** from public GitHub repositories (D32), with licence and source recorded.
- **The Swagger 2 petstore** (Apache-2.0, swagger-api) for F1 acceptance 1.
- **The S12 transform examples** recovered from archive.org (D33).
- **The parity reference**, Anthropic 0.85.0 ([D27](../../06-decisions/decision-log-phase-1.md)).
- **The Atoa check:** the spec and config in `atoa-sdk`, run against the built stainlex (outside the repo).
- **A large public spec** for the benchmark: Cloudflare's published OpenAPI spec, or another of similar size
  if its licence does not allow fetching it **(builder's call)**.

## 7. Items carried into M1

From the M0 rulings ([m0-rulings-v1](m0-rulings-v1.md)):
- **R3:** tighten the config schema.
- **R13:** located diagnostics instead of the config-syntax and workspace exceptions.
- **R14:** `.stainlex` versus `.stainless` precedence, the `project` Note and the discovery Notes.
- **R15:** subresources.
- **R22:** `Config/UnverifiedEdition`.
- **R26:** `Schema/ExternalReference` and `--allow-remote-refs`.
- **G22 and G47-I5:** unwritable shapes become diagnostics.
- **G47-I3:** the package name, docs URL and README example move into the SDK model; generated tests import
  the package by name.
- **P6:** an empty generated test suite.
- **P12:** the silent drops.

**Moved out of M1 (builder's call):**
- **R17**, the `targets.node` alias, goes to M2 with F21.
- **G47-I6** (process control) and **G53** (output-path edge cases) stay with M2 and F37.

## 8. Shape of the work (builder's call; the task plans may refine it)

M1 is about twice M0's size, so it splits into two halves, each with its own task plan and final review:

- **M1a, the pipeline.** The phase-1 plan's order: F4 model half → F2 → F4 ignore rules → F3 → F1 → F5 → F8
  catalogue → F7 → F6 → F8 conflicts. Then the CLI commands and the no-silent-gaps work.
- **M1b, real APIs build.** The pulled-forward owners (§3B), the M1 parity cases, the Atoa check and the
  benchmark.

Starting M1b needs F6 and F7 from M1a (nesting, enums and unions in the model). Inside each half, tasks run
in order, as in M0.

## 9. Wiki fixes M1 makes on the way

- F1 and F4 disagree on the codes for an empty `additionalProperties` and for `propertyNames`.
- F4 says `fail_on` is "not a stainless.yml key" but also lists it for M1 (D39 settles this).
- F42 says no command makes a network request; D35 makes `--allow-remote-refs` the one exception.
- F1 uses `NoHTTPMethodFound` for a spec with no operations, while the catalogue means "no endpoints are
  configured".
- The plan says F7 acceptance 5 is checked on the synthetic fixture only, while the parity plan makes
  Anthropic's `api.md` names an M1 case. Both apply: the criterion on the synthetic fixture, the parity
  case on Anthropic.
- The phase-1 plan still names lithic-node for M3 (D27 replaced it).
- F2 and R17 put the node alias in M1, but F21 is in M2.
- F1 and F2 still call the hash UNCONFIRMED, though D24 settled it.
- F42's JSON result has no failure flag, yet acceptance 5 needs a published schema.
- `open-questions.md` lists no open questions, although these items were open.

## 10. Names the plans will propose for confirmation

Diagnostic codes for:
- the R13 diagnostics;
- the `.stainlex`-wins Warning, the `project` Note and the discovery Notes;
- an alias pointing at a non-HTTP method or another resource;
- a method under `$shared`;
- a constant that is not emitted;
- each unwritable-shape and silent-drop refusal;
- the resolved-editions report.

CLI shape:
- `workspace init|status`: folder, arguments, overwrite behaviour;
- `lint --watch`: what it watches, debounce, use of the stage cache;
- `spec --transformed`: print to stdout as YAML **(builder's call)**;
- where the result JSON schema lives and how it is versioned.

## 11. Acceptance for M1

- Every F1–F8 criterion and F42 acceptance 3 and 5 pass as named tests. Go, Terraform, docs and code-sample
  parts are asserted on the SDK model (D31).
- `pnpm check` is green; `pnpm test:parity` has every M1 case passing and nothing left to promote.
- The Atoa check passes: 41 of 41 operations, generated tests green against the mock.
- The benchmark report exists, with numbers.
- `python tools/verify-wiki.py` passes. Built features are marked `status: built`, and the §9 fixes are made.
- The `ISdkModel` design review (phase-1 plan §9) is held at the end of M1a, before M1b builds on the model.

## 12. Builder's calls already made

- **Parity surface case scope:** `surface.api-md-type-names` covers the resources in the M1 parity config
  (`models`, `messages`, `messages.batches`). Names that only the real Stainless config can produce, such as
  `MessageParam`, are marked `needsRealConfig`.
- **F7 acceptance 5 on the synthetic fixture:** the expected names come from the naming rules and worked
  examples on the F7 page, never from guesses.
- **`--allow-remote-refs` (D35):**
  - "Verified" means HTTPS only, the document must parse, and there are size and time limits.
  - "Cached" means fetched once per run. No cache file is kept between runs in M1, so no new file format.
  - The fetched bytes are part of the spec hash, so a changed remote document shows up as a changed build.
- **Editor completion (F2 acceptance 4):** stainlex ships its JSON schema and documents the `yaml.schemas`
  setting that maps `stainless.yml` to it. The test checks that the schema offers `read_env` under
  `client_settings.opts.*`.
- **Shape of the work:** M1a then M1b (§8). R17, G47-I6 and G53 move out of M1 (§7).

## 13. Left to the builder

Task granularity and ordering inside each half; fixture contents; internal names (proposed for confirmation
per the naming rules); the choice of benchmark spec; how each UNCONFIRMED item is resolved under D38.
