---
title: TypeScript output observed in public Stainless SDKs (continued)
sources:
  - https://www.npmjs.com/package/@anthropic-ai/sdk/v/0.85.0
---

# TypeScript output observed (continued)

This page continues [TypeScript output observed](typescript-output-observed.md), which reached its page
budget. Its conventions apply: behaviour is paraphrased, nothing beyond identifiers is copied, and plans cite
a row as "AN-M2c row *n*". AN is `@anthropic-ai/sdk` 0.85.0.

## The root exports (2026-11-07, M2c task 118)

Read in the installed AN package's `src/` (lane-d `node_modules`), with no network.

| Row | Observed behaviour | Location |
|---|---|---|
| AN-M2c 11 | **Observed: the client namespace.** After `class Anthropic`, one assignment per top-level resource, in the class's property order, sets the resource class as a static of the client (`Anthropic.Messages = Messages`). Then `export declare namespace Anthropic` holds, in order: `RequestOptions` as an alias of the request-options module's type; `ApiKeySetter`; for each page class an `export import` of the class from the pagination namespace, followed by its params and response types; one `export { … }` block per resource, listing its class and every type its file exports, from names `client.ts` imports one by one from each resource file; and last the shared types, each as `export type X = API.X`. Each resource block follows that resource's own `declare namespace` order, which is not always the `resources/index.ts` order (Models: the page alias `ModelInfosPage` comes before the params there, after them in the index). Stainlex lists the index's order (task 118 pin), writes every entry as an alias through `API` or `Pagination` (AN's form for shared types and page classes) so no resource name can clash with a binding of the client file: a class as `export import`, and every type-only name as `export type`, generic ones keeping their parameters (ruling OD-56), so the namespace also compiles under `isolatedModules`; and also lists the `$client` methods' types the index re-exports, a placement AN has no example of (UNCONFIRMED). Stainlex declares no `ApiKeySetter` type, so it names none | AN `src/client.ts:1072-1082` (class, assignments), `:1084-1321` (namespace: `RequestOptions` `:1085`, `ApiKeySetter` `:1087`, pages `:1089-1096`, shared `:1309-1320`); `src/resources/models.ts:256-269`; `src/resources/index.ts:194-206` |
| AN-M2c 12 | **Observed: `Logger` and `LogLevel`.** `client.ts` re-exports both types from the log utilities, so `<pkg>/client` offers them. AN's `index.ts` re-exports only `BaseAnthropic`, `Anthropic`, `type ClientOptions`, `HUMAN_PROMPT` and `AI_PROMPT` from `./client`, so the root does **not** offer them. Stainlex matches: its client file re-exports both, and its `index.ts` does not (ruling OD-56, which withdrew M2c task 118 amendment 4) | AN `src/client.ts:8`, `src/index.ts:7` |
| AN-M2c 13 | **Observed: the root modules that only re-export.** `api-promise.ts`, `error.ts`, `pagination.ts`, `resource.ts`, `streaming.ts` and `uploads.ts` are each a deprecated `export *` of the same-named `core/` module, the deprecation pointing at `./core/<name>`. `resources.ts` is an `export *` of `./resources/index`, with no deprecation. `version.ts` declares `VERSION`. Stainlex writes all seven re-export modules (the `@deprecated` tag as a block comment rather than AN's one-line form), and `pagination.ts` as the page classes when the SDK has a pagination scheme (ruling T43-b). With `client`, `index` and `version` already written, all ten AN root modules (AN-M2c 6) now resolve | AN `src/api-promise.ts`, `error.ts`, `pagination.ts`, `resource.ts`, `resources.ts`, `streaming.ts`, `uploads.ts`, `version.ts` |

## Runtime files and the client statics (2026-11-10, M3 task 223b)

Read in the installed AN package's `src/` (lane-d `node_modules`), with no network, while triaging the
surface diff's runtime rows. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| AN-M3 1 | **Observed: `toFile` is a client static.** After the error-class statics, the base client assigns the uploads module's `toFile` as a static, so `Anthropic.toFile` and `BaseAnthropic.toFile` both reach it | AN `src/client.ts:1066` |
| AN-M3 2 | **Observed: `internal/utils.ts`** is a barrel that `export *`s seven modules of `internal/utils/`: values, base64, env, log, uuid, sleep and query. In AN only hand-written `src/lib/` code imports it | AN `src/internal/utils.ts`; importer `src/lib/transform-json-schema.ts` |
| AN-M3 3 | **Observed: `internal/utils/bytes.ts`** exports `concatBytes` (joins byte arrays in order) and `encodeUTF8` / `decodeUTF8`, each lazily making one shared encoder or decoder. The line decoder and `core/streaming.ts` use them | AN `src/internal/utils/bytes.ts`; importers `src/internal/decoders/line.ts:1`, `src/core/streaming.ts:8` |
| AN-M3 4 | **Observed: `internal/utils/path.ts`** exports `encodeURIPath` (percent-encodes everything outside RFC 3986's path characters), `createPathTagFunction(encoder)` and the tag `path` built from it. The tag encodes values before a `?` or `#` with the encoder and after it as URI components; it throws the SDK's base error, listing each reason and underlining it in the built path, for a `null`, `undefined` or `toString`-less object value and for a whole `.` or `..` segment (plain or `%2e`). Every AN resource file builds its paths with it; AN's `tests/path.test.ts` pins the messages | AN `src/internal/utils/path.ts`; `src/resources/models.ts:9` and the other resource files; `tests/path.test.ts` at tag `sdk-v0.85.0` |
| AN-M3 5 | **Observed: `internal/stream-utils.ts`** holds a second copy of `ReadableStreamToAsyncIterable`, the function `internal/shims.ts` also exports. Nothing in AN's `src/` imports it | AN `src/internal/stream-utils.ts`, `src/internal/shims.ts:64` |
| AN-M3 6 | **Observed: `internal/shim-types.ts`** is type-only: it exports a `ReadableStream` type that is the global one when the type library declares it, else node's `stream/web` one, built with `any` and `@ts-ignore`. `core/streaming.ts` and `internal/shims.ts` import it | AN `src/internal/shim-types.ts`; importers `src/core/streaming.ts:2`, `src/internal/shims.ts:11` |
| AN-M3 7 | **Observed: `resources/top-level.ts`** is empty apart from its header and `export {}`. Whether Stainless writes it for every SDK or only for some config is UNCONFIRMED: this is one data point | AN `src/resources/top-level.ts` |
| AN-M3 8 | **Observed: upload types.** `Uploadable` is `File`, `Response`, a Node read stream or a `BunFile`, a local interface (a `Blob` with an optional `name`), so no Bun type library is needed. `toFile`'s options are `FilePropertyBag`, a copy of the DOM type declared in `internal/builtin-types.ts` | AN `src/internal/uploads.ts:10-12, 37`; `src/internal/builtin-types.ts:85-93`; `src/internal/to-file.ts:86` |
| AN-M3 9 | **Observed: inline shapes.** `buildRequest` resolves to an inline `{ req, url, timeout }`, `prepareRequest` takes an inline `{ url, options }`, `APIPromise`'s constructor takes its parser as an inline function type, and `withResponse` resolves to an inline `{ data, response, request_id }`. `RequestOptions` starts with an optional `method` | AN `src/client.ts:566, 928-931`; `src/core/api-promise.ts:21-28, 70`; `src/internal/request-options.ts` |

Stainlex's runtime re-implements rows 1 to 6 and 8 to 9 typed, with no `any` and no `@ts-ignore`, so its
`shim-types.ts` names the global `ReadableStream` only, and its `stream-utils.ts` holds the function that
`shims.ts` re-exports instead of a second copy. Resource files keep `encodeURIComponent` for path
parameters: switching them to `path` would change request bytes, so it is owned by F21 (phase 2), ruling
OM-12. Following row 7, the writer now always writes `resources/top-level.ts`, as an empty module
(`export {};`) when no client method has types of its own; that it always does so is UNCONFIRMED.

## Runtime internals the baselines' tests pin (2026-12-05, M7 task 636)

Read in the installed AN 0.85.0 `src/` and in hypeman-ts `22f83f9d` (`test/reference/.cache`), with no
network, while classifying parity rows H1 (hypeman) and A3 (anthropic). Both pins carry every row, so these
were a divergence of stainlex's runtime from its own cited edition, not a version difference. Paraphrased.

| Row | Observed behaviour | Location (AN 0.85.0; hypeman has the same) |
|---|---|---|
| AN-M7 1 | `toBase64` takes text, bytes, `null` or `undefined` (the last two give `''`); `fromBase64` decodes to bytes | `internal/utils/base64.ts:6`, `:24` |
| AN-M7 2 | `findDoubleNewlineIndex` gives the index after the first `\n\n`, `\r\r` or `\r\n\r\n`, else -1. The line decoder holds a line ended by `\r` until a later `\r` or `\n` arrives | `internal/decoders/line.ts:106`, `:20-75` |
| AN-M7 3 | `ReadableStreamFrom` streams an iterable or async iterable; the client sends an async iterable, or an iterator with its own `next`, through it, with no body headers | `internal/shims.ts:38`; `client.ts:1028-1034` |
| AN-M7 4 | `ResponseLike` is `{ url, blob() }`. `toFile` checks `File` first, reads a string as contents, and for anything else says `Unexpected data type: <type>; constructor: <name>; props: [...]` | `internal/to-file.ts:57`, `:83-160` (`:146`) |
| AN-M7 5 | `createForm(body, fetch)` and `multipartFormRequestOptions(opts, fetch)` take the client or a `fetch`; a missing `File` says `` `File` is not defined as a global, which is required for file uploads. `` | `internal/uploads.ts:83-126`, `:14-25` |
| AN-M7 6 | `stringifyQuery(query)` takes one argument | `internal/utils/query.ts:8` |
| AN-M7 7 | A bad log level warns `<source> was set to "<value>", expected one of [...]`; a parsed body logs the debug line `[<id>] response parsed` | `internal/utils/log.ts:36`; `internal/parse.ts:63-72` |
| AN-M7 8 | The SSE decoder dispatches an event that has data **or** a non-empty `event:` line, so `event: ping` with no data is dispatched with empty data | `core/streaming.ts:304` |

Stainlex follows each row in its own idiom (task 636). Where it keeps its own behaviour: the parsed-body
debug line prints neither the body nor the URL, a data-less event still reaches no `Stream` handler, and
the `File` message adds an upgrade hint only on Node.js older than 20. **Not followed:** hypeman also vendors
neoqs as `internal/qs` (`src/internal/qs/README.md`), which AN does not; M2-Q38 chose not to vendor it, and
what makes Stainless vendor it is UNCONFIRMED (hypeman has deepObject query parameters, AN and believe have
only primitive ones).

**Note, 2026-12-05 (M7 parity round 2).** qs is now followed for an SDK with a non-primitive query parameter, on
the trigger above (still UNCONFIRMED): hypeman-ts `22f83f9d` `src/internal/qs/` and `src/internal/utils/query.ts`
(`qs.stringify(query, { arrayFormat: 'comma' })`); believe-typescript `e335bef3` `src/internal/utils/query.ts` (a
primitive-only encoder, no qs). See [F19, 2026-12-05](../02-spec/f19-serialisation-and-presence.md).

## Related

- [TypeScript output observed](typescript-output-observed.md): AN-M2c rows 1 to 10 and every earlier row.
- [TypeScript target](targets/typescript.md): the target's keys and editions.
