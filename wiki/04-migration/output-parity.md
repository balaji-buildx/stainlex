---
title: Output parity — proving the public surface did not change
sources:
  - https://www.stainless.com/docs/enterprise/breaking-change-detection/ (retrieved 2026-10-28)
  - https://www.stainless.com/docs/sdks/test/generated-tests/ (retrieved 2026-10-28)
  - https://github.com/openai/openai-python/blob/main/scripts/detect-breaking-changes (inspected 2026-10-28)
  - https://scalar.com/resources/stainless-wind-down (retrieved 2026-10-28; competitor-authored)
  - ../99-method/raw/02-sdk-runtime-and-targets.md
  - ../99-method/raw/03-platform-and-workflow.md
  - ../99-method/raw/08-migration-research.md
---

# Output parity — proving the public surface did not change

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. **Output parity** is the property that stainlex's regenerated SDK
exposes the same **public surface** as the last Stainless build. This page defines what is compared and
how parity is proven per language. It also sets out which differences are acceptable, and what to do when
parity fails. The success bar it serves is the one in the [success metric](../00-orientation/success-metric.md):
**zero breaking changes for a migrated customer's users.** The tooling belongs to
[F41](../02-spec/f41-breaking-change-detection.md); the migration flow belongs to
[F46](../02-spec/f46-stainless-migration.md).

Parity is measured on the public surface, not on bytes. Byte parity is not a goal ([D15](../06-decisions/decision-log.md)).

---

## 1. What counts as the public surface

The [glossary](../00-orientation/glossary.md) definition is everything an SDK user's code can name or
depend on. In a migration that includes **runtime behaviour** as well as types, because users' servers,
proxies and tests observe it.

| Area | Includes | Source |
|---|---|---|
| Packaging | Package and distribution names, the Go module path, Maven coordinates, Python extras names, the CLI binary name | [key mapping: targets](key-mapping-targets.md) |
| Types | Exported type, model and enum names and members; union variant names; params type names; nullability and optionality | [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md) |
| Calls | Client class name, resource paths, method names, positional parameters, streaming method names, page classes, aliases | [key mapping: resources](key-mapping-resources.md) |
| Errors | The error class hierarchy and the status-to-class mapping | [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md) |
| Environment variables | Every `read_env` name, `<PREFIX>_BASE_URL`, `<PREFIX>_LOG` | [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md) |
| Wire behaviour | The `X-Stainless-*` request headers and their values; the idempotency header and its `stainless-retry-{uuid}` value format; retry count, backoff, retryable statuses, `X-Should-Retry` and `Retry-After` handling; the default timeout; query and multipart serialisation | [raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md) |

**Nothing in this table is renamed to "stainlex".** Changing `X-Stainless-Lang` to an `X-Stainlex-*`
header, or changing the idempotency prefix, would break servers that read those values. Stainlex keeps
the Stainless names unless `client_settings.omit_stainless_headers` is set
([key mapping: config](key-mapping-config.md)).

---

## 2. The baselines

| Baseline | What it is | Used for |
|---|---|---|
| **R0**: the last released version | The package users actually have installed, from its release tag | The final gate: the first stainlex release must not break R0 |
| **G0**: the last Stainless `generated` commit | Pure generator output for the pinned spec and config ([repo adoption §3](repo-adoption.md)) | Generator parity: G0 against G1, with no custom code involved |
| **N0**: the integrated tip before adoption | Generated code plus custom code | Whole-SDK parity: N0 against N1 |

**Comparisons run at the frozen spec.** Comparing G0 with G1 at the same spec and config isolates the
generator. Comparing R0 with the first stainlex release candidate also includes any API change made
since R0; those changes must be judged on their own merits, exactly as Stainless would have judged them.

---

## 3. Check 1: compile the previous SDK's public-API tests

This is how Stainless defined "breaking". Its breaking-change detection compiled the previous SDK's
public-API tests against the new SDK, and reported each failure as a possible breaking change. Source:
https://www.stainless.com/docs/enterprise/breaking-change-detection/, retrieved 2026-10-28
([raw 03 §5](../99-method/raw/03-platform-and-workflow.md)). It was Enterprise-only; in stainlex it is free
([P10](../01-principles/principles.md)).

**A real example.** openai-python's `scripts/detect-breaking-changes` works like this
([raw 08 §8](../99-method/raw/08-migration-research.md)):

- It checks out the previous commit's `tests/api_resources`, `tests/test_client.py` and related test
  files on top of the current SDK.
- It then runs the type checker (pyright, with a dedicated config) **instead of executing the tests**.

That is a customer repo; whether Stainless generated the script is **UNCONFIRMED**. Stainlex uses the same
shape for every language:

| Language | Old tests taken from the baseline | Compile step | Notes |
|---|---|---|---|
| TypeScript | `tests/` | `tsc --noEmit` over the old tests against the new `src/` | Type-only. No network. |
| Python | `tests/api_resources`, `tests/test_client.py` and the other client tests | pyright (or mypy) over the old tests | Mirrors openai-python's script. |
| Go | `*_test.go` | `go vet ./...` plus `go test -run '^$' ./...`, which compiles the tests without running any | Go's compiler is the type check. |

Then **run** the old tests against the stainlex mock server ([F35](../02-spec/f35-tests-and-mock-server.md)).
Compiling proves the shapes still fit. Running them proves the requests and the response parsing still
behave the same.

**Pass condition: zero compile failures and zero test failures.** Any old test that the customer
deleted on purpose before migration is listed in the report, never skipped silently.

---

## 4. Check 2: surface diffing

Tests only cover what they exercise, so stainlex also extracts and diffs the whole surface.

| Language | Extraction | Diff tool |
|---|---|---|
| TypeScript | Emitted `.d.ts` files, condensed into an API report with `@microsoft/api-extractor` | A text diff of the two reports |
| Python | The public module tree from source, extracted with griffe | `griffe check` (breaking-change mode) between the two trees |
| Go | Exported identifiers and signatures | `apidiff` from `golang.org/x/exp`, which classifies each change as compatible or incompatible |
| All | `api.md`, which lists every resource's types and methods ([F34](../02-spec/f34-readme-and-repo-scaffolding.md)) | A text diff. The Scalar wind-down page also recommends this check (competitor-authored source; retrieved 2026-10-28). |

The tool choices are the starting point for [F41](../02-spec/f41-breaking-change-detection.md), which may
replace them with an SDK-model-level surface diff. Each surface diff is classified as additive, neutral or
breaking, and is reported against the key or extension that produced the item. That way a failure points
straight at its cause.

---

## 5. Check 3: wire recording

Old tests cannot catch a change in a header value or in serialisation. Stainlex therefore runs the
baseline SDK's tests against the mock server **twice**, once with the baseline SDK and once with the
stainlex SDK, and records every request: method, path, query, headers and body.

**The recordings must be equal**, after normalising only:

- the `X-Stainless-Package-Version` value and the runtime-version headers;
- generated idempotency UUIDs, which are compared by format, not by value.

This check covers the wire-behaviour row in §1, including the retry schedule, which the mock server
exercises with `429` and `5xx` responses.

---

## 6. Acceptable and unacceptable drift

| Acceptable (no user can observe it) | Unacceptable (a user can observe it) |
|---|---|
| Formatting, whitespace, import order, comment wording | Any rename of a type, method, parameter, enum member, error class or package |
| Private helpers and internal file layout | Moving a public symbol, so that an import path no longer resolves |
| Docstring wording that does not change meaning | A parameter that changes between positional and keyword, or between optional and required |
| Additions that are strictly additive and opt-in (a new overload, a new optional parameter), only if they come from a documented stainlex default that the edition permits | A changed default (timeout, retries, base URL, serialisation format) |
| Test and scaffolding changes ([repo adoption §4](repo-adoption.md)) | A changed header name or value format, or a changed environment-variable name |
| | A changed error mapping, or a changed pagination iteration behaviour |

**When in doubt, the item is unacceptable** ([P2](../01-principles/principles.md)). Additive drift is
still drift: it appears in the adoption report, and it is never introduced silently.

---

## 7. When parity fails

Parity failures raise `Parity/PublicSurfaceChanged` (Error) for each item, giving the baseline symbol,
the new symbol, and the key or extension responsible. If a baseline cannot be built at all (the old tests
or the release tag are missing), stainlex raises `Parity/BaselineMissing` (Error).

Work through the fixes in this order, and stop at the first that works:

1. **Stainlex bug.** A documented key or extension was misread or not implemented. Fix stainlex, or wait
   for the owning feature's phase. The config does not change.
2. **Config fix.** The Stainless output depended on something the config did not state, such as an
   implicit default of an older edition. Make it explicit with documented keys, for example:
   - `custom_casings`;
   - `x-stainless-naming`, `x-stainless-variantName` or `x-stainless-model`;
   - a `positional_params` list;
   - a pinned `edition`.
3. **Compatibility shim through config.** Keep the old name alive alongside the new one using
   documented mechanisms: a method with `type: alias`, or a model with `type: alias`
   ([key mapping: resources](key-mapping-resources.md)). The old name is marked `deprecated` with a
   message.
4. **Compatibility shim through custom code.** Write the old name as a hand-written re-export in a new
   file (for example under `src/lib`). It is preserved by [F37](../02-spec/f37-custom-code-preservation.md)
   and recorded as custom code.
5. **A declared major version.** Use this only when the customer *chooses* the break. Record the decision
   on the release PR with a `!` Conventional Commit, and bump the major version through
   [F38](../02-spec/f38-versioning-and-release.md). Migration itself never forces a major; a major that
   comes only from switching generators is a migration failure.

---

## 8. Acceptance

- **v1 reference SDKs.** For each v1 language ([D3](../06-decisions/decision-log.md)), and at least three
  open-source Stainless SDKs with a public spec, checks 1–3 at the frozen spec report zero failures
  (metric M4 in the [success metric](../00-orientation/success-metric.md)).
- **A deliberate rename is caught.** Renaming a single method through `x-stainless-method` in a test
  fixture produces exactly one `Parity/PublicSurfaceChanged`, naming the extension.
- **A header change is caught.** Removing `X-Stainless-Lang` from the TypeScript target writer fails check 3.
