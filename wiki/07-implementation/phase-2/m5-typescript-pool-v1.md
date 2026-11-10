---
title: M5 TypeScript pool (v1) — the admitted briefs 507–509, from the task 490 evidence triage
version: 1
status: written 2026-11-10 by task 490; briefs 507–509 admitted, 510–516 lapse
milestone: M5
---

# M5 TypeScript pool

The reserved pool of the [M5 TypeScript plan](m5-typescript-plan-v1.md) (tasks 507–516), filled by task 490, the M5c
evidence triage. The global constraints and review focus on the
[M5 Python plan](m5-python-plan-v1.md#global-constraints-all-of-m5) apply to every brief here unchanged. **Numbers
510–516 lapse:** every other triage item is re-owned to "phase 3, re-check on new evidence" on its F-page and in
[pending work](../../05-roadmap/pending-work.md) (see "What was not admitted" below).

## The provenance read behind these briefs

Citations are `repo path:line@sha7` against the pinned fixtures below (`pnpm reference:fetch <fixture>`, written by task
490; nothing is fetched at build or test time). The admission rule is
[Appendix A](../phase-2-plan-v1.md) (banner on a release before any generator switch; a line inside a generated file
arrived in a `stainless-app[bot]` codegen commit, per `git log -S`; identical across independent SDKs).

| Fixture (`test/reference/`) | Repository at commit | Role |
|---|---|---|
| `openai-node-7.0.0` | `openai/openai-node@cf810ed5` (release 7.0.0, 2026-07-27, Stainless banner, before the Castiron switch of 2026-08-12) | the ON-5 read |
| `finch-api-node-12469f56` | `Finch-API/finch-api-node@12469f5` | two schemes on one header |
| `keycard-ts-85b7fd2e` | `keycardai/keycard-ts@85b7fd2` | two schemes on one header |
| `chunkify-typescript-79c40f39` | `chunkifydev/chunkify-typescript@79c40f3` | two schemes on one header |
| `grid-js-sdk-417cbde7` | `lightsparkdev/grid-js-sdk@417cbde` | two schemes on one header |
| `promptingcompany-sdk-typescript-37288de6` | `promptingcompany/sdk-typescript@37288de` | a cookie API key |
| `believe-typescript-253f2634`, `-e335bef3` | `cjavdev/believe-typescript` before and after its `enable tree shaking` commit | tree shaking, as a diff |

The `src/client.ts` of every fixture above carries the line `// File generated from our OpenAPI spec by Stainless. See
CONTRIBUTING.md for details.` on line 1 (checked 2026-11-10). The `.stats.yml` spec URLs of openai-node and
promptingcompany (`storage.googleapis.com/stainless-sdk-openapi-specs/...`) return 404; the others were not tried or name none, so no spec was paired with these outputs; the "What was not admitted" table says where that limits the triage.

---

## Task 507: `enable_treeshaking` (F21) (M)
*Depends on:* 490. Run after tasks 492 and 493, which also edit `resource-file.service.ts` and the resource index.

**Row and evidence.** F21 `targets.typescript.options.enable_treeshaking` (accepted today, no writer; D96). Provenance:
clause (a), plus banner and bot authorship. `src/tree-shakable.ts` is the same 102 lines in five independent SDKs once
the client name and package name are substituted (cloudflare-typescript `ce6485a4`, together-typescript `77acf0e5`,
beeper desktop-api-js `981b2579`, hubspot-sdk-typescript `4a7b39c0`, believe-typescript `e335bef3`, all read at their
default branch on 2026-11-10; the believe copy is pinned). The believe commit `e335bef3` (bot, 2026-03-20, "enable tree
shaking") is the only commit that turns the option on, so the before/after diff of the two pinned believe trees is the
whole behaviour, and it is the evidence for every line below:
- `src/client.ts:247,881@e335bef` the class `Believe` splits into `BaseBelieve` (the old body, doc "Base class for
  Believe API clients.") and `class Believe extends BaseBelieve` holding only the statics (`static Believe = this` and
  the rest of the static block that follows it).
- `src/core/resource.ts:6-13@e335bef` `APIResource` gains `static readonly _key: readonly string[] = []`, and its
  constructor takes `BaseBelieve`. `src/core/api-promise.ts`, `pagination.ts`, `internal/parse.ts`,
  `internal/uploads.ts` and `internal/utils/log.ts` change `Believe` to `BaseBelieve` in type positions only.
- `src/resources/characters.ts:13-15,121-124@e335bef` each resource class `Characters` splits into `BaseCharacters`
  (the methods; first member `static override readonly _key: readonly ['characters'] = Object.freeze(['characters'] as
  const);`) and `export class Characters extends BaseCharacters {}` carrying the resource's doc comment.
- `src/resources/teams/teams.ts:23-24,143-148,446@e335bef` a resource with sub-resources keeps the sub-resource
  properties on the non-base subclass (`export class Teams extends BaseTeams { logo = new LogoAPI.Logo(this._client) }`),
  so `BaseTeams` has none; each sub-resource has its own `Base` class (`BaseLogo`), attached as `Teams.BaseLogo`.
  `_key` is the full path (`['teams']`; a sub-resource's path is the parent's plus its own).
- `src/resources/index.ts@e335bef` and each directory `index.ts`: every `export { X } from './x'` gains
  `BaseX`, placed right after `X`; `src/index.ts@e335bef` exports `BaseBelieve` beside `Believe`.
- `src/tree-shakable.ts@e335bef` the 102-line `createClient` (copy its logic into a fresh runtime file per G20; it is
  generated, so it is evidence of the shape, not a file to paste). `tsc-multi.json@e335bef:6-13` both targets gain
  `"pureClassAssignment": true`. `README.md@e335bef:199-275` the "Tree shaking" section.
- `tests/api-resources/characters.test.ts@e335bef` each generated resource test runs twice: against the full client and
  against `createClient({ resources: [BaseCharacters] })`, titled `resource characters (tree shakable, base)`.
- `package.json` is unchanged by the commit (the `exports` map already allows `./*`; not re-checked per SDK).

**Files.** `packages/targets/typescript/src/services/client-class.service.ts`, `client-file.service.ts`,
`resource-file.service.ts`; the resource index writer; `runtime/src/core/resource.ts` and a new
`runtime/src/tree-shakable.ts` (private runtime, written fresh); the package-file writer for `tsc-multi.json`; the README
section writer (F34, TypeScript section); the generated-test writer (F35). Config: `targets-config.schema.ts` already
reads the flag; `key-ownership.constant.ts` moves the key from "accepted" to honoured.

**Behaviour.** With the flag `true`, write exactly the shapes above. With it absent or `false`, the output is
byte-identical to today (the default stays off; F21 says "off unless set"). The README section's example uses the
SDK's first top-level resource and its first sub-resource, rendered from the model, never typed in. Stays refused:
nothing new; a resource whose class name already starts with `Base` followed by another resource's name is refused as
`Name/Collision` (stainlex's own diagnostic; no source shows what Stainless does, UNCONFIRMED).

**Tests.** `typescript-tree-shaking.acceptance.spec.ts`: (1) the flag off writes the same files as without the option
(manifest equality); (2) the flag on writes `BaseCharacters`/`Characters extends BaseCharacters {}`, `_key` equal to
`['characters']`, and `BaseTeams`/`Teams`/`BaseLogo` with `Teams.BaseLogo = BaseLogo`; (3) the written
`src/tree-shakable.ts` compiles and a `createClient({ resources: [BaseCharacters] })` call type-checks and returns
`client.characters` (run through the TypeScript conformance driver). TS conformance e2e stays 120/120 and the
`hash-build-output` manifest of the TS e2e and fixture SDKs is unchanged (flag off there). Parity: the Cloudflare pin
`6dbe1fc4` contains `src/tree-shakable.ts`, so measure whether the surface-classification rows for `tree-shakable.ts` and
the `Base*` exports move from "phase 2" to matched, and record the delta in the task report.

**Commit.** `feat(typescript): tree-shakable clients behind enable_treeshaking (F21)`.

---

## Task 508: lift `duplicateAuthHeader` under per-endpoint security (F11, ON-5) (M)
*Depends on:* 490.

**Row and evidence.** F11 `duplicateAuthHeader` (re-owned from M4 by ON-5; OD-43). **The ON-5 read.** `src/client.ts` at
openai-node v7.0.0 (`cf810ed5`) has the Stainless banner (line 1) and predates the switch, so it counts. The two-scheme
mechanism lives in it: `validateHeaders` `:565-586`, `authHeaders` `:588-599`, the scheme helpers `bearerAuth` and
`adminAPIKeyAuth`, both writing `Authorization`, `:601-616`; `__security` is typed at
`src/internal/request-options.ts:80@cf810ed`. The mechanism arrived in bot commit `f711b1c0` (2026-04-28, "add support for
Admin API Keys per endpoint"; `git log -S"__security"`), every generated method passing `__security` (for example
`src/resources/batches.ts`, `__security: { bearerAuth: true }`). Provenance clause: banner plus bot authorship for the
mechanism. **One line of that file is not admitted:** `options.__security ?? { bearerAuth: true }` (`client.ts:696,793,1176`)
replaced the bot's original default `{ bearerAuth: true, adminAPIKeyAuth: true }` in commit `a2573817` (2026-04-30,
author Alex Chang, committer the bot, touching hand-kept `src/azure.ts` and `tests/lib/azure.test.ts`). That is a human
patch re-committed by the bot, so it fails the line rule. Stainlex follows the four independent SDKs below instead.
Clause (a), identical construct, banner, and the same all-schemes default in each:

| SDK | Two schemes on one header | `authHeaders` | Default without `__security` |
|---|---|---|---|
| Finch `client.ts@12469f5` | bearer `:337`, basic `:351`, both `Authorization` | `:325-330` | `:802` `{ bearerAuth: true, basicAuth: true }` |
| keycard `client.ts@85b7fd2` | bearer `:284`, OAuth2 `:325,352`, both `Authorization` | `:272-277` | `:765` `{ bearerAuth: true, oAuth2Auth: true }` |
| chunkify `client.ts@79c40f3` | project token `:314`, team token `:321`, both `Authorization` | `:302-307` | `:773` |
| grid `client.ts@417cbde` | basic `:491`, agent `:498`, both `Authorization` | `:471-477` | `:957` (three schemes) |

Per-endpoint form: a method whose effective security names a scheme passes `__security: { <scheme>: true }` (grid
`resources/beneficial-owners.ts:45@417cbde`, chunkify `resources/files.ts:19@79c40f3`); a method with `security: []`
passes `__security: {}` (Finch `resources/access-tokens.ts:35@12469f5`, keycard `resources/invitations.ts:27@85b7fd2`).
No pinned method passes two schemes together: UNCONFIRMED.

**Files.** `packages/targets/typescript/src/services/security-scheme-shape.service.ts` (the refusal at `:179`),
`client-auth-header.service.ts`, `client-class.service.ts`, `credential-reference.service.ts`, the method writer that
builds request options; `runtime/src/internal/request-options.ts` (the `__security` member, a new typed interface);
`runtime/src/client-base.ts` (`authHeaders`, `validateHeaders` take the scheme set); `unwritable-shape-owners.constant.ts`
(drop the owner line only if the kind has no remaining refusal).

**Behaviour.** Where per-endpoint security is on, schemes that write the same header are written; the refusal is lifted
for them. Write one `<schemeName>Auth(opts)` helper per scheme (returns `undefined` when its credential is unset);
`authHeaders(opts, schemes)` runs the helpers in scheme declaration order through `buildHeaders`, so the later scheme's
value replaces the earlier one on a shared header (`openai-node-7.0.0 src/internal/headers.ts:72-96`: a header name seen
in a later list entry deletes the earlier value). A request with no `__security` sends every scheme (the default row
above); a method passes `__security` as shown. `prepareOptions`-style per-scheme work (the openai `_callApiKey` guard at
`:696-699`) is not written: it belongs to `ApiKeySetter`, which is not admitted. **Stays refused:** an alternative that
requires two schemes on one shared header together (no source), still `duplicateAuthHeader`; per-endpoint security off
keeps today's refusal (every credential is sent on every request, contract 4, so the second would be lost silently).

**Tests.** Extend `authentication.acceptance.spec.ts` (`:462` holds the current refusal test): two bearer-style schemes on
`Authorization` with per-endpoint security on are accepted; a method naming only the second sends only that helper's
header (assert `Authorization: Bearer second`); a method with `security: []` passes `__security: {}`; a request through
`client.get` with both credentials set sends the later scheme's value; the same two schemes with per-endpoint security
off still raise `duplicateAuthHeader`; an alternative needing both schemes raises it. Conformance: add a scenario under
`packages/conformance/scenarios/client/` with exact header values from a stub server; TS conformance otherwise unchanged
(no config with two same-header schemes exists today).

**Commit.** `feat(typescript): write schemes that share a header under per-endpoint security (F11)`.

---

## Task 509: an API key in a cookie (F11) (S)
*Depends on:* 490; run after 508 (same client files).

**Row and evidence.** F11 "an API key in a cookie", today refused as `unsupportedSecurityScheme`
(`security-scheme-shape.service.ts:108-129`). One instance, banner, bot-authored: `promptingcompany/sdk-typescript`
`client.ts@37288de`, introduced by bot commit `67eb1ec` (2026-05-15, `git log -S"cookieAuth"`). Clause: banner plus bot
authorship; **single SDK, so the shape is read as exactly what that file shows and nothing more.** The file shows: the
credential is a client option named from the scheme (`sessionToken`, doc "First-party browser session cookie",
`:84-86`, environment variable `TPC_SESSION_TOKEN`, `:220`); `cookieAuth` `:375-380` returns
`buildHeaders([{ 'better-auth.session_token': this.sessionToken }])`, that is the **cookie's name as a request header**,
not a `Cookie` header; `validateHeaders` `:341-345` treats that header like any auth header; `authHeaders` `:353-359` lists it
in scheme order beside the other two helpers; the "Could not resolve authentication method" message names the header
(`:349`). Whether a `Cookie` header is also sent or the server needs it: UNCONFIRMED (no spec is pairable, see above).

**Files.** `security-scheme-shape.service.ts` (lines 108-129), `client-auth-header.service.ts`,
`client-class.service.ts`, `credential-reference.service.ts` (its comment at `:107` says cookie names are not listed),
`runtime/src/client-base.ts`; `unwritable-shape-owners.constant.ts` (the `unsupportedSecurityScheme` owner stays for the
other unsupported kinds).

**Behaviour.** A `type: apiKey, in: cookie` scheme becomes a client option and a helper that writes the header
named by the scheme's `name`, in scheme declaration order, with no `Authorization`-style prefix. Stays refused: any other
unsupported scheme kind; a cookie key whose `name` is not a valid HTTP header token (the runtime's `buildHeaders` throws
on one, `openai-node-7.0.0 src/internal/headers.ts:78-80`), raised at generate time as `unsupportedSecurityScheme`.

**Tests.** `authentication.acceptance.spec.ts`: a cookie scheme named `better-auth.session_token` produces option
`sessionToken` and a request carrying header `better-auth.session_token: tok` (exact value) when set, and none when unset;
the scheme list order is respected; a `name` of `bad name` is refused. TS conformance unchanged.

**Commit.** `feat(typescript): write an API key sent in a cookie (F11)`.

---

## What was not admitted

Each item below has a dated note on its F-page and a row in [pending work](../../05-roadmap/pending-work.md) with owner
"phase 3, re-check on new evidence". Reasons are on the F-pages; in one line each:

| Item | Reason |
|---|---|
| `ApiKeySetter` (F11) | The only bannered copies (openai-node `client.ts:250,265@cf810ed`, anthropic-sdk-typescript) arrived in human commits (openai-node `51c8c022`, PR #1587; anthropic `f09faaee`), so the line rule fails. Single-vendor, human-patched |
| `missingCredentialOption` (F11) | A refusal about stainlex config, not Stainless output: no source to settle |
| F10 option refusal kinds; F13 spec-schema overlay and T43-a; F19 path, header, cookie parameters and `+json`; F6 row 25; F7 `namingOverride`, `paramVariantTypeNameClash`; F21 refusal kinds; OD-71 gaps | Each needs an OpenAPI spec paired with its generated output. No spec was paired with a Stainless output (the live spec URLs read return 404; an archive.org route was not used), and no bannered SDK read shows the shape |
