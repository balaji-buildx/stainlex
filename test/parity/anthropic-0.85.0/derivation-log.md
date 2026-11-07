# Derivation log: `stainless.yml` for `@anthropic-ai/sdk` 0.85.0

The `stainless.yml` beside this file is **DERIVED**. It is not Stainless's config for this SDK, which
Stainless does not publish. It was built mechanically on 2026-10-31 from three inputs, and every choice is
listed here so a mismatch can be traced to the derivation rather than to stainlex.

| Input | Source |
|---|---|
| `api.md` | The SDK repository at tag `sdk-v0.85.0` (commit `43686025cc44`), MIT. It is not in the npm package. Pinned in `reference.json` by its SHA-256 and fetched by `pnpm parity:fetch` into the git-ignored `.cache/`; never committed |
| `package.json` | The same tag |
| The spec | The archived spec pinned in `reference.json` by its SHA-256 |

## Rules

- `organization.name`: `anthropic`, from the `api.md` title. `docs` and `contact` are left out, because
  `api.md` does not give them.
- `environments.production`: `https://api.anthropic.com`, the spec's `servers[0]`.
- `client_settings.opts.api_key`: `type: string`, `read_env: ANTHROPIC_API_KEY`, as the SDK's client
  reads it. There is **no** `auth.security_scheme`, because the spec defines no `securitySchemes`. The
  real config must declare the `x-api-key` credential itself, so cases about auth headers are marked
  `needsRealConfig`.
- `targets.typescript.package_name`: `@anthropic-ai/sdk`, from `package.json`.
- `resources`: one resource per `api.md` heading, with `Shared` as `$shared`. Heading depth gives
  `subresources`. A method's key is the snake_case of its `api.md` name, and its endpoint is the
  `verb path` in the method's code title.
- `models`: an `api.md` type name is kept only when the spec has a component of the same name. 287 names
  had none and were dropped. They are SDK-side names, for example `MessageParam`.
- A method with no endpoint in `api.md` is skipped, because it is a hand-written helper: `stream`.
- `edition` is left out, because it is unknown. Stainlex reads a missing edition as the oldest.

The full derivation has 33 methods in four top-level sections: `$shared`, `messages`, `models` and
`beta`. Nesting reaches three levels (`beta.messages.batches`, `beta.skills.versions`).

## Trimmed to the current milestone

The committed config holds only what the current milestone builds.

| Milestone | Resources kept | Why |
|---|---|---|
| M0 | `models`: `retrieve`, `list`, and its 7 models | The parity gate plan's M0 wire cases are `models.retrieve` and `models.list` |
| **M1** | adds `messages` (`create`, `count_tokens`) with 46 models, and its nested `batches` (`retrieve`) with 2 | Wire cases for `messages.create`, `countTokens` and nested resources (F6, F7), and the `api.md` surface cases |
| M2 | adds `beta` and its nested `models`, `messages`, `files` and `skills` | Multipart, binary, JSONL, streaming and pagination (F13–F15) |
| M3 | every resource and `$shared` | All 33 methods as wire cases |

The refuse cases do not use this block. Each one replaces `resources` with its own one-method variant,
defined in `cases.ts`.

## The M1 widening (2026-11-04)

`api.md` was fetched from
`https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/sdk-v0.85.0/api.md` on 2026-11-04
(SHA-256 `76296e8d…17c93e73`). The M1 rows apply the rules above to three `api.md` headings, matched by
their full path (`Messages > Batches` is not `Beta > Messages > Batches`).

| Heading | Methods kept | Types listed | Kept as models | Dropped (no component) |
|---|---|---|---|---|
| `Messages` | `create: post /v1/messages`, `count_tokens: post /v1/messages/count_tokens` | 167 (164 distinct) | 47 | 117 |
| `Messages > Batches` | `retrieve: get /v1/messages/batches/{message_batch_id}` | 9 | 2 | 7 |
| `Models` | unchanged from M0 | 7 | 7 | 0 |

- **Methods.** Only the methods the M1 wire cases call are kept. `stream` has no endpoint and is a
  hand-written helper. The other five `batches` methods (`create`, `list`, `delete`, `cancel`, `results`)
  wait for later milestones: `results` answers JSONL (F14) and `list` is paginated (F13).
- **Models.** A name is kept when the unadapted spec has a component that names it: one of the same name,
  or one that differs from it only in the case of letters inside the `api.md` name's runs of capitals,
  since that difference is the initialism a casing declares (D53). The value is the component's name, and
  the key is the snake_case of the `api.md` name. Models are listed in `api.md` order. One name is kept by
  the case rule: `JSONOutputFormat`, whose component is `JsonOutputFormat` (`json_output_format:
  JsonOutputFormat`). `ToolSearchToolBm25_20251119` is not: its component is
  `ToolSearchToolBM25_20251119`, and `api.md` shows no run of capitals where the two differ.
- **A name listed twice is kept once.** `Messages` lists `MessageDeltaEvent`, `ContentBlockStartEvent`
  and `ContentBlockStopEvent` twice (once among the types, once among the stream-event aliases at the end).
- **snake_case keys.** A name is split into words at each capitalised word (`Base64ImageSource` is
  `base64`, `image`, `source`). A run of capitals is split by taking off, from its front, each initialism
  in Stainless's default set, and what is left is one more word. So `URLPDFSource` is `url`, `pdf`,
  `source`, and its key is `url_pdf_source`. The model's type name is cased from this key.
- **Nesting.** `batches` is kept under `messages.subresources`, as `api.md`'s heading depth gives it. The
  `flattenSubresources` adaptation, which hoisted it to `messages_batches`, is deleted at M1 (F6).

### Casings (D53)

Each run of capitals in an in-scope `api.md` name, whether or not the name is kept as a model, is checked
against Stainless's default initialism set (Stainless config reference, `custom_casings`; Q26). A run
not in the set is declared as `custom_casings.<term>: { initialism: true }`.

| Run | Names that show it | In the default set? | Declared |
|---|---|---|---|
| `PDF` | `Base64PDFSource`, `URLPDFSource` | no (Q26) | `pdf: { initialism: true }` |
| `URL` | `URLImageSource`, `URLPDFSource` | yes | nothing |
| `JSON` | `InputJSONDelta`, `JSONOutputFormat` | no: the set has `jsonl`, not `json` | `json: { initialism: true }` |

`MCP` shows a run only under `Beta`, outside the M1 headings, so it is not declared. Without the `pdf`
entry, stainlex writes `Base64PdfSource` and `URLPdfSource`. Without the `json` entry and the
`json_output_format` model, `JSONOutputFormat` is not exported. `surface.acronym-casing` fails on
exactly these.

## M2a: raw responses (client task 23)

`Milestone.m2a` sits between `m1` and `m2`, and `currentMilestone` is now `m2a`. Two cases name it.

| Case | Compares | Status |
|---|---|---|
| `wire.models.retrieve.raw-response` | Both SDKs call `.withResponse()`; the `result` aspect compares `{ status, data }` | Promoted from planned work (F18-a) |
| `wire.models.retrieve.request-id` | `request_id` from `.withResponse()` | `needsRealConfig`: the real SDK reads `request-id`, the generated runtime reads `x-request-id` from one constant (M2-Q15, UNCONFIRMED) |

## M2a: platform headers and `User-Agent` (client task 32, 2026-11-07)

- `client_settings.default_timeout: 600000` is added. It is the SDK's own default of 10 minutes
  (`BaseAnthropic.DEFAULT_TIMEOUT`, `client.ts:402`), not a value read from a Stainless config, so each
  attempt of the generated client has the real one's time limit.
- **Correction, 2026-11-07 (task 32 fix round 1, ruling OD-42).** The first version of this entry said
  the real SDK sends `x-stainless-timeout: 600` on a call that sets no timeout. The recorded request
  has no such header: `buildHeaders` reads the call's own options (`client.ts:939`), not the copy that
  `client.ts:937` fills with the client's timeout. Neither SDK now sends the header for such a call, so
  the `stainless-headers` comparison no longer depends on this default.

| Case | Compares | Status |
|---|---|---|
| `wire.models.retrieve.stainless-headers` | Every `x-stainless-*` header; OS, arch, runtime version and package version by presence | Promoted from M2 to M2a: the generated client now sends the six platform headers beside the retry count (F18 contract 9), and no timeout header for a call that sets none (OD-42) |
| `wire.models.retrieve.user-agent` | `<client class>/JS ` exactly, the version after it by presence (ruling N4) | Promoted from M2 to M2a: the generated client sends `Anthropic/JS 0.1.0-alpha.1`, and the version is the one part no config sets (N3) |

Both promotions were first predicted by reading the code. The controller's parity run found
`stainless-headers` failing on `x-stainless-timeout`, which led to OD-42. After fix round 1 the case was
re-run, filtered, and passes.
