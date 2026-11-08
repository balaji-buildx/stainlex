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

## Related

- [TypeScript output observed](typescript-output-observed.md): AN-M2c rows 1 to 10 and every earlier row.
- [TypeScript target](targets/typescript.md): the target's keys and editions.
