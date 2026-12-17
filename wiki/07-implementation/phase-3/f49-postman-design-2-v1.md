---
title: F49 Postman collection design, part 2 (v1) — auth, environments, push, the merge rule, CI, tests, risks
version: 1
status: draft 2026-12-17, awaiting the maintainer's decisions PC-1 to PC-17
milestone: F49
---

# F49 Postman collection design, part 2

Sections §4–§10 of the [F49 design](f49-postman-design-v1.md) for **stainlex**, the open-source SDK generator with the
full functionality of Stainless and native `stainless.yml` migration. The decisions PC-1 to PC-17 are in design §0;
this page is written as if each recommendation were taken. Feature: [F49](../../02-spec/f49-postman-collection.md).

---

## 4. Auth and environments

### 4.1 Variables (PC-8)

- Each client option that supplies a credential (`IClientOptionModel.securitySchemeName` set) gives one variable,
  named by the option's name camelCased (`api_key` → `apiKey`, `username` → `username`). Two options that camelCase
  alike keep the scheme's name as a suffix (`apiKeyAdmin`), in option order.
- The converter's placeholders (`{{apiKey}}`, `{{bearerToken}}`, `{{basicAuthUsername}}`, `{{basicAuthPassword}}`,
  observed §1.3) are rewritten to those names wherever the converter wrote them in a request's `auth`.
- A scheme no client option supplies keeps the converter's placeholder and raises one `Postman/AuthVariableUnbound`
  Note, so the user sees which variable has no SDK counterpart.

### 4.2 Where auth sits (PC-9)

| Case | Collection | Request |
|---|---|---|
| The client's first credential scheme (client option order; the root `security` when no option binds one) | `auth` of that scheme's kind: `bearer`, `basic`, `apikey` (key, `in`), `oauth2` (the `tokenUrl` and scopes, the token as a variable) | no `auth`, so it inherits |
| A method whose first security alternative is another scheme | — | that scheme's `auth` |
| A method whose security is an empty alternative (`security: []`) | — | `auth: { type: 'noauth' }` |
| `digest` | `auth: { type: 'digest' }` with the two variables | — |

The mapping reads `ISecuritySchemeModel.kind`, `apiKeyName`, `apiKeyLocation` and `authKeyword` (a custom
`Authorization` keyword becomes an `apikey` header auth whose value is `<keyword> {{var}}`, since Postman's `bearer`
writes only `Bearer`, UNCONFIRMED register R-6).

### 4.3 Environment files (PC-10)

- One file per `client.environments` entry, in model order, named by the environment's name; with none, one file
  named `default` from the spec's first server URL.
- Values: `baseUrl` (the environment's URL, which is configuration, not a secret), each server variable the converter
  made a collection variable, then each auth variable of §4.1 with `value: ""`, `type: "secret"`, `enabled: true`.
- Shape: `{ id, name, values: [{ key, value, type, enabled }], _postman_variable_scope: "environment" }` — the
  fields Postman's create endpoint documents, plus the scope marker of Postman's export format (UNCONFIRMED R-3:
  that import accepts a file without `_postman_exported_at`). `id` is a UUID v5 of the environment name.
- **No secret is written.** No service of the package reads the process environment; only push reads one variable,
  the API key, and never writes it. A spec example that holds a credential-shaped string is the spec's own published
  content and is copied as the converter writes it.

---

## 5. Push

### 5.1 Steps (PC-13)

1. Resolve the collection UID (`--collection`, else `POSTMAN_COLLECTION_UID`; neither is a usage error, exit 2) and
   the key (`--api-key-env`, default `POSTMAN_API_KEY`; unset or empty is `Postman/ApiKeyMissing`, exit 2). Both
   before any request.
2. Build the collection in memory, exactly as `generate` does.
3. `GET {apiUrl}/collections/{uid}`; narrow the body to the fields the merge reads (`IPostmanRemoteCollection`, an Ajv
   `JSONSchemaType`, extra fields kept as they are).
4. Merge (§6). Under `--dry-run`, print the change report and stop: one GET, no PUT.
5. `PUT {apiUrl}/collections/{uid}` with `{ collection }`; print the report.

`apiUrl` defaults to `https://api.postman.com`, the default server of the collection endpoints' pages; EU teams pass
`--api-url https://api.eu.postman.com` (names page §1). Older Postman guides use `https://api.getpostman.com`; whether it
still answers the same is UNCONFIRMED (R-1).

### 5.2 The client

- Headers: `x-api-key`, `accept: application/json`, `content-type: application/json`, a fixed `user-agent`
  (`stainlex-postman`, no version, no machine data).
- Every exchange goes through `IHttpRequester`, whose redirects stay on the request's own host, so the key never
  reaches another host; `allowedHosts` is empty.
- The key is never logged, written, put in a message or an exception, and never in `--format json`. A response body
  is never echoed; an error names the route, the status and Postman's error `name` when it has one.

### 5.3 Errors and exit codes

| Answer | Exception (code) | Exit |
|---|---|---|
| no key | `PostmanApiKeyMissingException` (`Postman/ApiKeyMissing`) | 2 |
| no UID | commander usage error (`stainlex.postmanCollection`) | 2 |
| 401, 403 | `PostmanAccessDeniedException` (`Postman/AccessDenied`): the key is wrong, revoked, or lacks Editor access to the collection | 1 |
| 404, or 400 whose error `name` or `title` says not found (PC-11) | `PostmanCollectionNotFoundException` (`Postman/CollectionNotFound`), with the fix | 1 |
| 429 after the retries, or `serviceLimitExhausted`, or `RateLimit-Remaining-Month: 0` | `PostmanRateLimitedException` (`Postman/RateLimited`), naming the wait or the monthly quota | 1 |
| any other status, a refused connection, a timeout, a body that is not the expected shape | `PostmanRequestFailedException` (`Postman/RequestFailed`) | 1 |
| converter `result: false` | `PostmanConversionFailedException` (`Postman/ConversionFailed`) | 1 |
| anything else | internal fault | 3 |

Each is a `DomainException` in `packages/postman/src/exceptions/`, one per file, following `Monitor/Runscope*`
(code conventions §4). The `Postman/*` codes join F4's catalogue (generated).

### 5.4 Rate limits and size (PC-14)

- A 429 is retried after `Retry-After` (else `X-RateLimit-RetryAfter`, else 60 s) when that wait is at most 60 s, at
  most twice per request, through `ITimer`; a longer wait, a third 429, `serviceLimitExhausted` or a monthly quota
  at 0 fails at once. A push makes two requests, far under 300 a minute.
- The PUT is synchronous with a 300 s timeout (`postmanApiTimeoutMs` for the GET: 30 s). A collection over Postman's
  100 MB is refused before sending, as `Postman/RequestFailed` with the size.

### 5.5 Forks

A client who forked the collection sees the change through Postman's **Pull changes**, or gets it automatically when
the fork was made with "Pull changes from the source collection automatically" and holds only HTTP requests (§1.4).
Keeping remote item IDs (§6) is what lets that diff show changed requests rather than every request deleted and
re-added. Whether a change made through the API reaches forks exactly as one made in the app is UNCONFIRMED (R-2):
task 1416 checks it on a real workspace, with a fork, before F49 is `built`.

---

## 6. The merge rule (PC-12)

Push reads the remote collection and builds the PUT body from both sides:

| Part | Owner | On push |
|---|---|---|
| `info.name`, `info.schema` | stainlex | generated values |
| `info.description` | team | remote value kept; the generated one only when the remote has none |
| `info._postman_id`, item and response `id`s | Postman | the remote ID of every matched element; a new element gets its generated ID (R-4) |
| collection `auth` | stainlex | generated (§4.2) |
| collection `event` (pre-request and test scripts) | team | remote kept |
| collection `variable` | shared | `baseUrl` and the server variables generated; every other remote variable kept |
| folders | stainlex | rebuilt from the SDK; a remote folder is matched by name path to reuse its ID |
| a request stainlex generates | stainlex, except below | URL, method, headers, body, `auth`, name, description generated |
| that request's `event` (its scripts) | team | remote kept |
| its saved responses | shared | generated responses replaced by name; a remote response with a name the converter did not write is kept |
| a remote request matching no generated one | team | kept, at its old place in the folder tree (a folder kept only for it), one `Postman/RequestKept` Warning; removed with `--prune` |

- **Matching** a remote request uses the key of design §3.4, built from the remote request's `method` and `url.path`,
  never its name, so a request renamed by hand still matches and gets its generated name back.
- **The change report** lists requests added, changed (any generated field differs), removed (`--prune` only), kept,
  and unchanged as a count; `--format json` prints them under those keys (names page §3).
- **No change** sends no PUT and exits 0 ("already up to date").

---

## 7. CI

`docs/cli/guides/postman.md` documents a job in the repository that releases the SDK (where the spec and
`stainless.yml` live), run when a release is published. Actions are pinned by commit SHA in the real page, as the repo's
own workflows are; `<sha>` and `<version>` stand for the values current when the guide is written:

```yaml
on:
  release:
    types: [published]
jobs:
  postman:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@<sha>
      - uses: actions/setup-node@<sha>
        with:
          node-version: 24
      - run: npx --yes @stainlex/cli@<version> postman push
        env:
          POSTMAN_API_KEY: ${{ secrets.POSTMAN_API_KEY }}
          POSTMAN_COLLECTION_UID: ${{ vars.POSTMAN_COLLECTION_UID }}
```

The guide also covers the first time (run `postman generate`, import the file in Postman, copy the collection's UID
into the variable), `--dry-run` on pull requests, `--prune`, EU teams (`--api-url https://api.eu.postman.com`), and
committing the generated files with `postman generate` so reviewers see the collection change beside the spec change.

---

## 8. Tests (P8: no network in a spec)

| What | How | Task |
|---|---|---|
| Goldens | `postman generate` on `test/fixtures/openapi/petstore-swagger2` (`openapi3.yaml`), `test/fixtures/monitor/cards`, `test/fixtures/acme/m1`, and the conformance fixtures `auth`, `auth-oauth` and `pagination`; files under `test/fixtures/postman/<fixture>/expected/` | 1409 |
| Determinism | each golden generated twice in two processes, byte-equal; the fixtures join `tools/compare-determinism.mjs` | 1409 |
| Import validity | every golden validated against the vendored Postman collection v2.1 schema (draft-04, Ajv with `ajv-draft-04`), Apache-2.0, kept at `packages/postman/schemas/postman-collection-v2.1.json` with its licence note | 1402, 1409 |
| Mapping edges | method index and match specs: no resource, same path different verbs, `{id}` against `:id`, `-` and `.` in names, an operation's own servers, aliases, `document: false`, a skip on every target and on one target, a WebSocket method | 1404, 1405 |
| Converter pin | `it('pins openapi-to-postmanv2 to exactly 6.4.6')` reads `package.json`; `it('seeds the faker it requires')` fails when the deep import moves | 1403 |
| No secret | `it('writes every auth variable empty and secret')`; a scan of every golden for the fixtures' test credentials | 1407 |
| Push | a fake Postman API (`fake-postman-api.spec-support.ts`): a loopback server through `LoopbackOnlyHttpRequester` that stores one collection, answers GET and PUT as §1.4 documents, and can answer 400 not found, 401, 403, 429 with `Retry-After`, `serviceLimitExhausted`, 500 and a slow PUT; `FakeTimer` for the waits | 1410, 1413 |
| The merge | unit specs on recorded remote collections: IDs kept, description and scripts kept, `--prune`, a renamed request matched | 1411 |
| CLI | `cli-program.postman.spec.ts`: flags, exit codes, `--dry-run`, JSON documents | 1408, 1412 |
| End to end | `test/e2e/f49-postman.e2e.spec.ts`: the built CLI generates petstore and pushes to the fake API twice; the second push sends no PUT | 1413 |

---

## 9. Risks

| Risk | Mitigation |
|---|---|
| A converter upgrade changes output or moves the faker | Exact pin; goldens; the deep-import spec. An upgrade is its own task that regenerates goldens and reviews the diff |
| The converter's dependencies carry a CVE (`lodash`, `@faker-js/faker` 5.5.3 is deprecated) | Bundled, so `pnpm audit` on the repo sees them; `overrides` as for `cross-spawn` if needed |
| Postman changes the API's error shapes | Errors are mapped by status first, the `name` only refines; R-1 to R-5 are checked in task 1416 |
| A large spec converts slowly | Measured in task 1400 on the largest fixture; the converter's `optimizeConversion` is a v1 option only |
| Hand edits lost on push | §6, its specs, and `--dry-run` documented for the first push |

---

## 10. UNCONFIRMED register

| # | Claim | Checked by |
|---|---|---|
| R-1 | The older host `api.getpostman.com` answers as `api.postman.com` does | 1416 |
| R-2 | An update made with `PUT` is offered to forks through **Pull changes** like an app edit | 1416 |
| R-3 | An environment file without `_postman_exported_at` and `_postman_exported_using` imports | 1416 |
| R-4 | `PUT` accepts a client-chosen UUID for a new item (the docs mark item `id` required and also say omitted IDs are recreated) | 1416; fallback: send a new item without `id` |
| R-5 | A missing collection answers 400 "Collection Not Found" (GET's page) or 404 (PUT's page) | 1416; both are mapped |
| R-6 | Postman's `bearer` auth cannot carry a custom keyword | 1416 |
| R-7 | The `collectionId` path parameter takes the UID form (`<owner>-<id>`) as well as the ID | 1416; the docs name it "collection's ID" |
