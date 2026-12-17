---
id: F49
title: Postman collection generation and sync
status: specified
area: platform
phase: 3
depends_on: [F1, F4, F5, F6, F10, F11, F42]
stainless_keys: []
---

# F49 — Postman collection generation and sync

**Area: platform · Phase 3 (D155) · Stainless parity: none (Stainless had no Postman output; stainlex's own feature)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature writes a **Postman collection** of the API from the same spec and config that build the SDKs,
and can **push** it to an existing collection in the user's own Postman workspace. It is a command of its own,
`stainlex postman`; `build` is unchanged.

**The user problem.** API teams share a Postman collection with every new client. Each time the API changes, a
developer updates that collection by hand, along with every other place that lists the endpoints. They want one
spec change to flow everywhere: the SDKs, and the collection their clients import or fork.

**The pitch.** The collection your clients use, named the way your SDK is named, regenerated from the spec on every
release and pushed to Postman by your own CI with your own key.

The maintainer's rulings of 2026-12-17 are D155 to D158 in the
[decision log — phase 3, F49](../06-decisions/decision-log-phase-3-f49.md). The design is
[F49 design](../07-implementation/phase-3/f49-postman-design-v1.md) and
[part 2](../07-implementation/phase-3/f49-postman-design-2-v1.md); the tasks (1400–1417) are on the
[F49 plan](../07-implementation/phase-3/f49-postman-plan-v1.md). Every choice still open is listed in design §0
(PC-1 to PC-17), and every new public name on the
[names to confirm](../07-implementation/phase-3/f49-postman-names-to-confirm-v1.md). Names below are the
recommended ones and may change.

**Must do**

- **Postman's converter does the conversion (D156).** Postman's open-source
  [`openapi-to-postmanv2`](https://github.com/postmanlabs/openapi-to-postman) (Apache-2.0), pinned to one exact
  version (6.4.6 recommended, PC-17), turns the transformed spec ([F5](f05-openapi-transforms.md), the document
  `stainlex spec --transformed` prints) into a Postman collection v2.1. Postman maintains the conversion; stainlex
  never reimplements it.
- **A thin layer matches the collection to the SDK model** ([F6](f06-resources-and-methods.md)):
  - **one folder per resource**, nested for sub-resources, in the config's order;
  - **one request per SDK method**, named by its dotted path, such as `pets.retrieve` (the name a monitor `call`
    step uses, [F48](f48-stainlex-monitor.md)), found by HTTP method plus path. A method on the client itself (no
    resource) sits at the collection's root;
  - **hidden and skipped members are dropped:** a method or resource with `document: false`, or one the config
    skips for every enabled target (PC-3). Spec endpoints bound to no method are dropped too (PC-4);
  - **an environment file per SDK environment** holding `baseUrl` and the auth variables, with empty values
    (PC-10).
- **Auth** maps the client's security schemes ([F11](f11-authentication.md)) to collection-level auth plus
  environment variables (PC-8, PC-9). **No secret value is ever written:** not by `generate`, not by `push`.
  Every auth variable is written empty and typed `secret`.
- **Deterministic output** ([P3](../01-principles/principles.md)). The converter is not byte-stable on its own: it
  gives every item a random UUID and fakes values with an unseeded random source (design §1.3, observed
  2026-12-17). Stainlex seeds the faker with a fixed seed and replaces every ID with one derived from the item's
  SDK name, so two runs write the same bytes, LF only.
- **Commands** (D157). Each honours the global `--spec`, `--config`, `--format pretty|json` and `--debug`.

| Command | What it does |
|---|---|
| `stainlex postman generate [--out <dir>] [--dry-run]` | Writes the collection and its environment files under `--out` (default `postman/`). Offline. `--dry-run` lists the files and writes none |
| `stainlex postman push [--collection <uid>] [--api-key-env <NAME>] [--api-url <url>] [--prune] [--dry-run]` | Builds the same collection in memory and replaces the content of an **existing** collection in the user's workspace through the Postman API, keeping what the team edited by hand (PC-12). `--dry-run` reads the remote collection, prints what would change and sends nothing |

- **No `stainless.yml` key.** Stainlex reads `stainless.yml` unchanged and Stainless has no Postman key
  ([P1](../01-principles/principles.md)), so everything is a flag or an environment variable.
- **Push (D158).** Opt-in, run only when the user types `postman push`:
  - **Target.** The collection's UID from `--collection`, else the `POSTMAN_COLLECTION_UID` variable. Neither is
    a usage error (exit `2`).
  - **Credentials.** The user's own Postman API key, read from `POSTMAN_API_KEY` (or the variable
    `--api-key-env` names), sent only in Postman's `X-API-Key` header, never logged, written or put in a message.
    A missing key is `Postman/ApiKeyMissing` (exit `2`), raised before any request.
  - **Endpoints.** `GET /collections/{collectionId}` then `PUT /collections/{collectionId}`
    ([Postman API](https://learning.postman.com/api-docs/api-reference/collections/put-collection), retrieved
    2026-12-17). The PUT replaces the collection's content, and Postman recreates any item sent without its ID, so
    push keeps the remote ID of every request it matches.
  - **A missing collection** is `Postman/CollectionNotFound` (exit `1`), with the fix: import the generated file
    once in Postman and set its UID. Push never creates a collection (PC-11).
  - **Rate limits.** A `429` is waited out from `Retry-After`, at most twice, then `Postman/RateLimited` (exit
    `1`); a monthly quota (`serviceLimitExhausted`) is never retried
    ([rate limits](https://learning.postman.com/api-docs/api-reference), retrieved 2026-12-17).
  - **Errors** are typed `Postman/*` exceptions on the [F42](f42-stainlex-cli.md) exit codes: `1` for a refusal
    by Postman, `2` for invalid usage, `3` for a fault in stainlex.
- **Forks.** A client who forked the collection is told of the update and pulls it with Postman's **Pull changes**,
  manually or automatically (collections of HTTP requests only)
  ([forking](https://learning.postman.com/docs/collaborating-in-postman/using-version-control/forking-elements),
  retrieved 2026-12-17). Whether an update made through the API shows as pullable is UNCONFIRMED; task 1416 checks
  it on a real workspace.
- **CI.** A documented GitHub Actions job runs `stainlex postman push` after the SDK release, with
  `POSTMAN_API_KEY` from a repository secret ([design 2](../07-implementation/phase-3/f49-postman-design-2-v1.md)
  §7).
- **P8 compliance (D158).** `generate` is offline. `push` is the maintainer's ruling on P8: an opt-in call to a
  third-party API, made with the user's own credentials, is allowed, as the registry publishing of
  [F39](f39-publishing.md) and the Runscope bucket pull of F48 are. There is no account, no hosted service and no
  telemetry: no request goes anywhere but the Postman API base URL the user runs against.

**Hosted pieces and their stainlex replacements**

| What teams do today | stainlex |
|---|---|
| Edit the shared collection by hand after each API change | `postman generate` from the spec, on every release |
| Name requests after the spec's summaries | Requests named as the SDK names its methods |
| Postman's own spec-to-collection sync, started by hand in the Postman app ([generate collections](https://learning.postman.com/docs/design-apis/specifications/generate-collections), retrieved 2026-12-17) | `postman push` from the user's CI, from the spec in Git |

**Evidence:** design §1 (the converter, its options and the determinism probe) and design 2 §5 (the Postman API).

**Acceptance**
1. `postman generate` on each fixture in design 2 §8 writes a collection that validates against the Postman
   collection v2.1 JSON schema, and matches its golden byte for byte.
2. Two runs of `postman generate` on the same inputs write byte-identical files.
3. Every request is named by its SDK method's dotted path and sits in its resource's folder; a method with
   `document: false` or skipped for every target has no request.
4. No file `generate` writes holds a credential value, and `push` never prints the API key.
5. Against the fake Postman API, `push` keeps the remote IDs of matched requests, keeps the hand-edited
   collection description and scripts, and reports added, changed and removed requests; `--dry-run` sends no PUT.
6. A missing key exits `2`; a missing collection, a `401` and an exhausted rate limit each exit `1` with their
   `Postman/*` code.
7. The documented GitHub Actions job runs `push` after a release with the key from a secret.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F4](f04-diagnostics.md), [F5](f05-openapi-transforms.md),
[F6](f06-resources-and-methods.md), [F10](f10-client-and-environments.md), [F11](f11-authentication.md),
[F42](f42-stainlex-cli.md)
**Applies:** [P1, P3, P8](../01-principles/principles.md) · **Catalogue:** [all features](index.md)
