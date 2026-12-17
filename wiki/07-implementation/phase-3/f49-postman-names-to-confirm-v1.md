---
title: F49 Postman collection names to confirm (v1)
version: 1
status: draft 2026-12-17, awaiting the maintainer
milestone: F49
---

# F49 Postman collection names to confirm (v1)

Every new public name the [F49 design](f49-postman-design-v1.md) proposes for **stainlex**, the open-source SDK
generator with the full functionality of Stainless and native `stainless.yml` migration, with alternatives and a
recommendation, for the maintainer to rule on before tasks 1404, 1408 and 1410 start. Naming is suggest-and-confirm:
nothing here is final. The rules are in [naming conventions](../conventions/naming-conventions-v1.md). Public names
break scripts, CI jobs and docs links once released, so all are listed; internal class and file names follow the
M16 ruling of 2026-12-14 and are listed only where a file name is a convention (§5). Postman's own names
(`X-API-Key`, `.postman_collection.json`, `Pull changes`) are not new and are not listed.

## 1. Commands and flags

| Name | Where | Alternatives | Recommendation |
|---|---|---|---|
| `stainlex postman` | the group | `stainlex collection`; `stainlex export postman` | Keep: names the tool the user has in mind; a later Insomnia or Bruno output would be its own group |
| `postman generate` | writes the files | `postman build`; `postman write` | Keep: `monitor generate` already writes files from the spec |
| `postman push` | updates the remote collection | `postman sync`; `postman publish`; `postman upload` | Keep: it sends local to remote and nothing comes back; `sync` suggests two ways, `publish` suggests a public listing |
| `--out <dir>` | `generate` | `--dir`; `--output` | Keep: `monitor import` uses `--out` |
| `--collection <uid>` | `push` | `--collection-uid`; `--uid` | Keep: shorter; the help says "UID" |
| `--api-key-env <NAME>` | `push` | `--token-env` (the Runscope import's); `--key-env` | Keep: Postman calls it an API key; the `-env` suffix matches `--token-env` |
| `--api-url <url>` | `push` | `--base-url`; `--region us\|eu` | Keep: the Runscope import's flag; `--region` hides the URL a proxy or a future host needs |
| `--prune` | `push` | `--remove-orphans`; `--delete-unknown` | Keep: short and familiar from git; the help names Postman's "Remove orphan requests" |
| `--dry-run` | `generate`, `push` | — | Keep: the repo's existing flag |

## 2. Environment variables

| Name | Read by | Alternatives | Recommendation |
|---|---|---|---|
| `POSTMAN_API_KEY` | `push` (default of `--api-key-env`) | `STAINLEX_POSTMAN_API_KEY` | Keep: Postman's own CLI reads it, so one secret serves both; the `RUNSCOPE_ACCESS_TOKEN` precedent |
| `POSTMAN_COLLECTION_UID` | `push` (when `--collection` is absent) | `STAINLEX_POSTMAN_COLLECTION`; flag only, no variable | Keep: it holds a Postman identifier and sits beside `POSTMAN_API_KEY` in the same CI job; `STAINLEX_POSTMAN_COLLECTION` fits the `STAINLEX_*` family of stainlex's own settings, if the maintainer prefers that rule |

## 3. Files and output fields

| Name | What | Alternatives | Recommendation |
|---|---|---|---|
| `postman/` | the default `--out` | `.postman/`; `collections/` | Keep: visible, committed beside the spec |
| `<slug>.postman_collection.json` | the collection | `collection.json` | Keep: Postman's own export naming, recognised on import |
| `<slug>.<environment>.postman_environment.json` | each environment | `<environment>.postman_environment.json` | Keep: two APIs in one repo do not collide |
| `<slug>` | from `info.name`, lower-case, non-alphanumerics to `-` | the config's `organization.name`; the client class name | Keep: the collection's own name, which the user sees in Postman |
| `added`, `changed`, `removed`, `kept`, `unchangedCount` | `push --format json` | `created`, `updated`, `deleted`, `orphans` | Keep: `kept` says what happened to the team's requests |
| `files`, `requestCount`, `folderCount`, `endpointsNotInSdk` | `generate --format json` | `written`; `skippedEndpoints` | Keep |

## 4. Exceptions and diagnostic codes

The family follows `Monitor/Runscope*` (`Postman/` plus a PascalCase state), not core's camelCase exception codes,
because these are a feature's codes in F4's catalogue.

| Code | Class | Exit | Alternatives | Recommendation |
|---|---|---|---|---|
| `Postman/ApiKeyMissing` | `PostmanApiKeyMissingException` | 2 | `Postman/TokenMissing` | Keep: Postman's term |
| `Postman/AccessDenied` | `PostmanAccessDeniedException` | 1 | `Postman/Unauthorized`; split into `Postman/KeyRejected` (401) and `Postman/NoEditAccess` (403) | Keep one code; the message names the status and the likely fix |
| `Postman/CollectionNotFound` | `PostmanCollectionNotFoundException` | 1 | `Postman/UnknownCollection` | Keep |
| `Postman/RateLimited` | `PostmanRateLimitedException` | 1 | `Postman/QuotaExhausted` for the monthly case | Keep one code; the message says which limit |
| `Postman/RequestFailed` | `PostmanRequestFailedException` | 1 | `Postman/ApiError` | Keep, matching `Monitor/RunscopeRequestFailed` |
| `Postman/ConversionFailed` | `PostmanConversionFailedException` | 1 | `Postman/ConverterRefused` | Keep |
| `stainlex.postmanCollection` | commander usage error, no UID | 2 | `stainlex.postmanUsage` | Keep, matching `stainlex.importInput` |
| `Postman/RequestUnmatched` | Warning | — | `Postman/UnmatchedRequest` | Keep: noun then state, as `Toolchain/NotFound` |
| `Postman/MethodNotConverted` | Warning (Note for a WebSocket method) | — | `Postman/MethodMissing` | Keep |
| `Postman/AuthVariableUnbound` | Note | — | `Postman/AuthWithoutOption` | Keep |
| `Postman/RequestKept` | Warning, push | — | `Postman/OrphanKept` | Keep: says the outcome |

None is a Stainless diagnostic; each is added to [F4](../../02-spec/f04-diagnostics.md) with "Specified on F49".

## 5. Packages, files and constants

| Name | What | Alternatives | Recommendation |
|---|---|---|---|
| `@stainlex/postman` (`packages/postman`) | the package | `@stainlex/collections`; `@stainlex/api-clients` | Keep |
| `*.collection-converter.ts` | the new adapter suffix | `*.postman-converter.ts` | Keep: the port's role noun, `ICollectionConverter` |
| `seeded.random.ts` (`SeededRandom`) | the fixed-seed `IRandom` | `fixed-seed.random.ts` | Keep |
| `postmanFakerSeed`, `postmanIdNamespace`, `postmanConverterOptions` | constants | `postmanSeed`, `postmanUuidNamespace` | Keep |
| `docs/cli/guides/postman.md` | the CI guide | `docs/cli/guides/github-actions-postman.md` | Keep: covers more than GitHub |
| `f49-postman-proof-v1.md` | task 1416's page | — | Keep, as `m15-monitor-proof-v1.md` |
