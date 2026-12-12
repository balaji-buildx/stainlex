# Migrating from Stainless to stainlex

How a Stainless customer moves to stainlex with zero breaking changes for their users.

> **This file is generated. Do not edit it.**
> It is a concatenation of the canonical stainlex wiki pages, produced for sharing outside the
> wiki. Edit the source pages instead; this file is overwritten on every regeneration.
>
> Source pages listed under each heading. Generated from `stainlex/wiki/`.




---

# Migration

<!-- source: 04-migration/index.md -->

## Migration from Stainless

Stainlex is an open-source SDK generator with the full functionality of Stainless. Its headline feature is
easy migration: an unchanged `stainless.yml` is a valid stainlex config, and stainlex can adopt an existing
Stainless-generated SDK repository with its custom code intact. This folder describes how a Stainless
customer moves across **without a breaking change for their users**.

Three things migrate:

1. **The config**: `stainless.yml`.
2. **The spec extensions**: `x-stainless-*`.
3. **The repositories**: production SDK repos, including their branches, custom code and release state.

The feature that ties these together is [F46](../02-spec/f46-stainless-migration.md).

| Page | What it covers |
|---|---|
| [Overview](overview.md) | What migrates, in what order, what the customer must export from Stainless before access ends, and how success is proven. |
| [Key mapping](key-mapping.md) | **Every** documented `stainless.yml` key and every `x-stainless-*` extension, each classified as honoured, renamed or unsupported (with its diagnostic), plus its owning feature. |
| ↳ [Config top level and global sections](key-mapping-config.md) | `edition`, `organization`, `environments`, `client_settings`, `pagination`, `streaming`, `readme`, `settings`, `openapi`, `codeflow`, `diagnostics` and the other global keys. |
| ↳ [Resources, methods and models](key-mapping-resources.md) | Every key under `resources.*`: resources, `$client` and `$shared`, all four method types, and model objects. |
| ↳ [Targets](key-mapping-targets.md) | Every `targets.<lang>` key for all 13 targets, including publishing and options. |
| ↳ [OpenAPI extensions](key-mapping-extensions.md) | Every `x-stainless-*` extension. |
| [Compatibility mode](compatibility-mode.md) | How stainlex reads `stainless.yml` as-is: file discovery, schema URL, editions, unknown keys, and the migration report. |
| [Repo adoption](repo-adoption.md) | Taking over a production repo: detecting the Stainless layout, rebuilding the `generated` baseline so `generated..next` is exactly the custom code, and carrying release-please state across. |
| [Output parity](output-parity.md) | Proving the regenerated public surface matches the last Stainless build: the public-API compile test, surface diffing, and what counts as acceptable drift. |
| ↳ [Output parity, 2](output-parity-2.md) | Continuation of the page above: which fixtures meet its §8 acceptance criteria, as measured in M7. |
| [Publishing handover](publishing-handover.md) | Replacing every hosted Stainless piece: the GitHub App and bot, staging repos, OIDC trusted publishers, secrets, preview packages, docs hosting and MCP hosting. |
| [Runbook](runbook.md) | The step-by-step checklist for one customer, from export to first stainlex release. |
| [Runscope mapping](runscope-mapping.md) | Field-by-field map from a Runscope export to a stainlex monitor check, for `stainlex monitor import runscope`, with what is converted, changed or reported. |
| [Migrate from Runscope in 10 minutes](runscope-migration-guide.md) | The step-by-step guide: export a Runscope bucket, import it, read the report, set the environment variables, run, schedule it in CI, and get the first Slack message. |

<!-- source: 04-migration/compatibility-mode.md -->

## Compatibility mode — reading `stainless.yml` as-is

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. **Compatibility mode** is the name for that behaviour. Every
documented key is either honoured or explicitly diagnosed, and nothing is silently dropped
([P1](../01-principles/principles.md), decision D5 in the [decision log](../06-decisions/decision-log.md)).
This page covers how stainlex:

- finds the config;
- treats the schema comment;
- resolves editions;
- handles keys it does not know;
- handles the deprecated `targets.node`;
- reports what it found, through `stainlex migrate`.

It also says whether a customer should rename the file. Compatibility mode is not a switch: it is simply
how stainlex reads config. The owning features are [F2](../02-spec/f02-config-file.md) (config file and
schema), [F3](../02-spec/f03-editions.md) (editions) and [F46](../02-spec/f46-stainless-migration.md)
(the migration command).

---

### 1. File discovery

Stainless tooling found its config in two ways. With a workspace file, it walked up the directory tree to
`.stainless/workspace.json`, or to the legacy `stainless-workspace.json`. Without one, it looked in the
current directory for `openapi.yml`/`openapi.json` and a `*.stainless.yml` file. Source:
https://www.stainless.com/docs/reference/workspace/, retrieved 2026-10-28
([raw 08 §5](../99-method/raw/08-migration-research.md)).

Stainlex resolves the spec and config in this order. The first rule that matches wins.

| # | Rule | Notes |
|---|---|---|
| 1 | `--config` / `--spec` flags | Always win. |
| 2 | Stainlex workspace file, found by walking up | Same keys as the Stainless one. Its file name is owned by [F2](../02-spec/f02-config-file.md). |
| 3 | `.stainless/workspace.json`, found by walking up | Read unchanged: `openapi_spec`, `stainless_config` and `targets.<name>.output_path`, all relative to the file. `project` names the hosted Stainless project; stainlex records it in the migration report and ignores it otherwise. |
| 4 | Legacy `stainless-workspace.json`, found by walking up | Same as rule 3. |
| 5 | Current directory: `stainlex.yml`, then `stainless.yml`, then exactly one `*.stainless.yml` | For the spec: `openapi.yml`, then `openapi.json`. |

**Ambiguity is fatal, never guessed** ([P6](../01-principles/principles.md)). If `stainlex.yml` and
`stainless.yml` sit side by side, or if there is more than one `*.stainless.yml` and no workspace file,
stainlex raises `Migration/AmbiguousConfigFile` (Fatal). The message lists every candidate and suggests
`--config` or a workspace file.

The **transformed spec is never an input**. Stainlex always reads the original spec and applies
`openapi.transforms` itself ([F5](../02-spec/f05-openapi-transforms.md)). The transformed spec exported
from Stainless is used only as a check during migration ([overview](overview.md)).

**Note (2026-12-06, M7 task 646): the discovery steps as coded** (`WorkspaceDiscoveryService`, task 611). The config
file is found in five steps, each a `ConfigDiscoveryStep` (the workspace-file walk order is as coded in `workspaceFileNames`, not separately tested) reported as a `Config/DiscoveryStep` Note under `--verbose`:
1. `--config`.
2. The workspace file's `stainless_config`, resolved against the workspace file's directory. The workspace file is
   found by walking up, in the order `.stainlex/workspace.json`, `.stainless/workspace.json`, then the legacy
   `stainless-workspace.json`. Its `project` is recorded in the migration report.
3. `stainlex.yml` in the current directory.
4. `stainless.yml` in the current directory.
5. The one `*.stainless.yml` in the current directory.

Steps 3 to 5 are one rule (the table's rule 5). Any two candidates among `stainlex.yml`, `stainless.yml` and
`*.stainless.yml` raise `Migration/AmbiguousConfigFile` (Fatal) naming all of them, so rules 3 and 4 never both
match; there is no precedence of `stainlex.yml` over `stainless.yml` (ruling R18, 2026-11-12). With no candidate the run
stops with a config-file-not-found error. The spec falls back to `openapi.yml`, then `openapi.json`, in the current
directory, with no Note.

---

### 2. The `$schema` comment

The Stainless reference example begins with a YAML language-server comment pointing at
`https://app.stainless.com/config.schema.json`. An older config was seen pointing at
`app.stainlessapi.com/config-internal.schema.json` ([raw 01 §1](../99-method/raw/01-config-schema.md)).
The first URL returned HTTP 522 on every attempt on 2026-10-28.

- **The comment is left in place.** Stainlex never edits comments in a migrated config. The generator
  ignores comments entirely, so the comment has no effect on output.
- **The language server substitutes stainlex's schema.** When the stainlex language server
  ([F44](../02-spec/f44-language-server.md)) sees either Stainless schema URL, it serves stainlex's
  bundled schema instead. Completion and validation keep working offline, without the dead URL.
- **Rewriting the comment is opt-in.** `stainlex migrate --write` offers to point the comment at
  stainlex's schema. It never makes that change on its own.
  *Note, 2026-11-13 (M7 task 614):* this rewrite is deferred until stainlex's schema location is decided;
  `migrate --write` leaves the comment untouched and applies only the `targets.node` rename
  ([F46](../02-spec/f46-stainless-migration.md)).

Stainlex's schema is written from the documented keys and reconciled against the 2026-05-17 capture of
the Stainless machine schema, the newest available ([D16](../06-decisions/decision-log.md)).

---

### 3. Editions

Source: https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28
([raw 01 §3](../99-method/raw/01-config-schema.md)).

| Rule | Stainless behaviour | Stainlex behaviour |
|---|---|---|
| Top-level `edition` missing | The oldest edition, `2025-10-08`, applies | Same |
| Target `edition` missing | The oldest edition for that target applies | Same |
| Cascade | The top-level edition does not carry into targets | Same. There is no cascade. |
| Unknown value | Raises `Config/UnknownEdition` | Same code, raised as **Fatal**. Guessing an edition would change output. |
| Per-setting opt-outs | `settings.per_endpoint_security: false`, `settings.normalizer: v1`, `prefer_title_over_refnames: false` | Honoured. `prefer_title_over_refnames` is also honoured under `settings`, with `Migration/AmbiguousPlacement`. See the [config key map](key-mapping-config.md). |

Known top-level editions are `2025-10-08`, `2025-10-10`, `2026-01-30`, `2026-02-23` and `2026-05-06`.
Target editions seen in the sources include `typescript.2025-10-08`, `typescript.2025-10-10`,
`python.2025-11-20` and `go.2026-04-15` ([raw 02](../99-method/raw/02-sdk-runtime-and-targets.md)).
**UNCONFIRMED:** the full list of target editions. A target edition that stainlex does not know is
handled exactly like an unknown top-level edition.

**The trap this avoids.** New Stainless projects had `edition: 2025-10-10` written into their config,
while older projects often had no edition at all. A tool that silently applies the *newest* behaviour
to an edition-less config would, for example, switch on per-endpoint security or the V2 normalizer. Both
change the public surface. Stainlex applies the oldest behaviour, and the migration report prints the
**effective** edition of the config and of each target, so nothing about this is implicit
([P9](../01-principles/principles.md)).

---

### 4. Unknown and undocumented keys

Stainlex can only honour what is documented. The live Stainless machine schema is unreachable and the
only recovered copy is a capture dated 2026-05-17, so a real customer config may contain keys that neither
the documentation nor that capture mentions
([D16](../06-decisions/decision-log.md)).

| Situation | Diagnostic | Severity | What to do |
|---|---|---|---|
| A key that appears in no documented source | `Config/UndocumentedKey` | Warning | First, compare the stainlex output with the last Stainless build ([output parity](output-parity.md)). If the output matches, the key had no effect: suppress the diagnostic with a `reason`. If it differs, report the key so the right feature can take ownership of it. |
| An unknown `x-stainless-*` extension in the spec | `Config/UndocumentedKey` | Warning | Same. |
| A documented key whose owning feature has not shipped yet | `Config/NotYetHonoured` | Warning if it enables a target not yet shipped (target skipped, others build); Error if it changes a generated target's output; Note otherwise | Keep that target on its existing Stainless output until its phase ships. |
| A documented key with an ambiguous placement | `Migration/AmbiguousPlacement` | Note | Nothing. The note says which reading stainlex used. |

An undocumented key is a **Warning rather than an Error**. The documentation and the 2026-05-17 schema
capture are both incomplete, so a real customer file may hold a key that is valid but undocumented;
failing the build on it would block a migration for no proven reason. P1 is still met, because a Warning
is not silent: the report names every such key, and the parity comparison
([output parity](output-parity.md)) is what shows whether the key changed the public surface. Suppressing
the Warning in `diagnostics.ignored` requires a `reason`, which leaves a written record of the accepted
risk ([P6](../01-principles/principles.md)).

---

### 5. The deprecated `targets.node`

Stainless deprecated `targets.node` in favour of `targets.typescript`
([raw 01 §2](../99-method/raw/01-config-schema.md)). Stainlex handles it like this:

- **Read as `targets.typescript`.** It raises `Migration/DeprecatedTarget` (Warning). The output is
  identical to what the same keys produce under `typescript`.
- **Both present is rejected.** If `targets.node` and `targets.typescript` both appear, stainlex
  raises `Migration/DeprecatedTarget` at Fatal severity, because it cannot tell which one is meant.
- **`node` as a language name** in `skip`/`only` lists is read as `typescript`, without a diagnostic.
- **`stainlex migrate --write`** offers the rename. Skipping it is harmless.

**UNCONFIRMED:** whether Stainless's `node` target emitted anything different from `typescript` at the
same edition. Output parity against the last build settles this for each customer.

---

### 6. The migration report

`stainlex migrate` ([F46](../02-spec/f46-stainless-migration.md), CLI in
[F42](../02-spec/f42-stainlex-cli.md)) reads the config and the spec, applies the transforms, and writes a
report. By default it changes nothing. It exits non-zero if any Error or Fatal is present.

The report is Markdown for people, or JSON with `--format json` for CI. Its sections:

1. **Inputs**: the resolved file paths, how they were found (discovery rule number), the hosted
   `project` name the workspace file records (recorded, never used), how many `openapi.transforms` entries
   the config lists (a failing one is a finding), and the spec and config hashes. If the spec does not
   load, its hash is unknown and the rest is still reported.
2. **Editions**: the effective top-level edition and the effective edition of each target.
3. **Summary counts**: keys found, split into honoured, honoured (local), renamed, unsupported and
   undocumented; extensions found.
4. **Findings**: one row per diagnostic, with code, severity, location (file:line), key, owner and fix.
5. **Hosted services to replace**: derived from the config, and pointing to
   [publishing handover](publishing-handover.md).
6. **Next steps**: what to run next, normally `stainlex adopt` ([repo adoption](repo-adoption.md)).

#### Example (abridged, for an illustrative config)

```text
stainlex migrate — report
Inputs
  config   ./stainless.yml            (rule 3: .stainless/workspace.json)
  spec     ./openapi.yml              transforms: 4 applied, 0 failed
  stainless project "acme" (recorded; not used)
Editions
  top-level        2026-01-30         (explicit)
  typescript       typescript.2025-10-08  (missing → oldest)
  python           python.2025-11-20  (explicit)
Summary
  config keys      214   honoured 209 · honoured (local) 3 · renamed 1 · undocumented 1
  extensions       57    honoured 57  (x-stainless-naming ×31, x-stainless-model ×18, …)
Findings
  Warning  Migration/DeprecatedTarget   stainless.yml:9    targets.node → targets.typescript (F21)
  Note     Migration/HostedServiceKey   stainless.yml:4    organization.upload_spec: spec copied into repo for local mock server (F35)
  Note     Migration/HostedServiceKey   stainless.yml:212  codeflow.publish_packages: release workflow publishes on merge (F39)
  Warning  Config/UndocumentedKey       stainless.yml:57   client_settings.legacy_flag — compare output, then suppress with a reason
Hosted services to replace (see publishing handover)
  stainless-app[bot] · staging repos · npm OIDC publisher · PyPI OIDC publisher · *.stldocs.app
Next
  settle 1 undocumented key (parity check), then run: stainlex adopt --target typescript --repo acme/acme-node
Result: PASSED with warnings (0 errors, 2 warnings)
```

`client_settings.legacy_flag` is a made-up key, included only to show how an undocumented key is
reported. It is not a real Stainless key.

---

### 7. Should the file be renamed to `stainlex.yml`?

**Not during migration.** Stainlex reads `stainless.yml` permanently; the name is never deprecated.
Keeping the name until the first stainlex release has passed [output parity](output-parity.md) has three
advantages:

- the config's git history stays continuous;
- every diff during migration shows the code changing, never the config;
- a rollback to the exported Stainless state stays trivial.

**Afterwards it is optional.** The rename is a plain `git mv` with no content change, followed by
updating the workspace file if it names the config. Discovery rule 5 checks `stainlex.yml` first, so
both names never need to coexist. In fact they must not: two config files are Fatal (§1). A team might
rename for clarity once Stainless is gone. Leaving the name as it is costs nothing.

<!-- source: 04-migration/key-mapping-config.md -->

## Key mapping — config top level and global sections

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. This page maps every documented top-level `stainless.yml` key, and
every key under the global sections, to the stainlex feature that owns it. It does not cover `resources`
or `targets`, which have their own pages. The legend, status values and diagnostic codes are on the
[key mapping hub](key-mapping.md).

**Source for every row:** the Stainless config reference, https://www.stainless.com/docs/reference/config/,
retrieved 2026-10-28, as inventoried in [raw 01](../99-method/raw/01-config-schema.md). Rows that rely on
a different source say so in their notes. Archive copies are at
`https://web.archive.org/web/2026*/<url>`.

---

### Top-level keys

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `edition` | honoured | [F3](../02-spec/f03-editions.md) | 1 | Missing means the oldest edition (`2025-10-08`). Unknown values raise `Config/UnknownEdition`. Does not cascade to targets. |
| `organization` | honoured | [F2](../02-spec/f02-config-file.md) | 1 | Required. |
| `targets` | honoured | [F20](../02-spec/f20-target-contract.md) | 1 | Per-target rows are on [targets](key-mapping-targets.md). |
| `environments` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `resources` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Rows are on [resources](key-mapping-resources.md). |
| `readme` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `settings` | honoured | [F2](../02-spec/f02-config-file.md) | 1 | Container. Each setting has its own owner below. |
| `query_settings` | honoured | [F19](../02-spec/f19-serialisation-and-presence.md) | 1 | |
| `multipart_settings` | honoured | [F19](../02-spec/f19-serialisation-and-presence.md) | 1 | |
| `security` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | Overrides the spec's top-level `security`. |
| `security_schemes` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | Overrides `components.securitySchemes`. |
| `client_settings` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `pagination` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | A single scheme or an array. Both forms are accepted. |
| `unspecified_endpoints` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Listed endpoints raise `Endpoint/IsIgnored`. An endpoint listed here and in `resources` raises `Endpoint/BothSpecifiedAndUnspecified`. |
| `codeflow` | honoured | [F38](../02-spec/f38-versioning-and-release.md) | 2 | |
| `custom_casings` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `openapi` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | |
| `streaming` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `constants` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | TypeScript and Python only, per the reference. |
| `diagnostics` | honoured | [F4](../02-spec/f04-diagnostics.md) | 1 | |
| `prefer_title_over_refnames` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Opt-out for edition `2026-02-23`. Documented only on the editions page, which places it at the top level ([raw 07](../99-method/raw/07-reference-research.md) resolves the placement question left open in raw 01). |
| `settings.prefer_title_over_refnames` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Accepted second placement. Earlier Stainless pages never said which section held this key, so a customer may have put it under `settings`. It is read with the same meaning as the top-level key and reported with `Migration/AmbiguousPlacement` (Note); if both placements are present, the top-level value wins. Ignoring it would silently rename union variants for that customer's users ([P2](../01-principles/principles.md)). |

---

### `organization`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `organization.name` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | Lowercase. It is also the default client name, so it is part of the public surface. |
| `organization.docs` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | README links. |
| `organization.contact` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `organization.security_contact` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Defaults to `contact`. Written into `SECURITY.md`. |
| `organization.security_policy_url` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `organization.security_policy_terms` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `organization.github_org` | honoured | [F37](../02-spec/f37-custom-code-preservation.md) | 2 | Default owner for production repos. |
| `organization.upload_spec` | honoured (local) | [F35](../02-spec/f35-tests-and-mock-server.md) | 1 | In Stainless it published the spec to Stainless storage, so that CI mock tests could fetch it. In stainlex, the (transformed) spec is copied into the SDK repo for the local mock server whatever the value (TS-12, 2026-11-07); nothing is uploaded. Raises `Migration/HostedServiceKey`. |

---

### `environments`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `environments.*` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | Name to base URL. The first entry is the default, so order is significant and is preserved. |

---

### `client_settings`

Source: https://www.stainless.com/docs/sdks/configure/client/ (retrieved 2026-10-28), plus the config
reference.

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `client_settings.opts` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.type` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | boolean, number, string or integer. |
| `client_settings.opts.*.description` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.example` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.default` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.nullable` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.read_env` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | The environment-variable name is public surface. It is kept byte-for-byte. |
| `client_settings.opts.*.auth` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | |
| `client_settings.opts.*.auth.security_scheme` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | |
| `client_settings.opts.*.auth.role` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | value, username, password, client_id or client_secret. OAuth client credentials are free ([P10](../01-principles/principles.md)). |
| `client_settings.opts.*.server_variable` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | Fills a `{var}` in an environment URL. |
| `client_settings.opts.*.send_in_header` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.send_as_query_param` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.send_as_body_param` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.send_as_path_param` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.opts.*.required_in_tests` | honoured | [F35](../02-spec/f35-tests-and-mock-server.md) | 1 | |
| `client_settings.default_client_name` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | Public surface. |
| `client_settings.default_client_example_name` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Variable name used in examples. |
| `client_settings.default_env_prefix` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | Drives `<PREFIX>_BASE_URL` and `<PREFIX>_LOG`, both of which are public surface. |
| `client_settings.idempotency` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | |
| `client_settings.idempotency.header` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | The value format `stainless-retry-{uuid}` is kept, not renamed ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)). |
| `client_settings.omit_stainless_headers` | honoured | [F18](../02-spec/f18-escape-hatches.md) | 1 | The `X-Stainless-*` request headers are kept under that name by default, because servers may depend on them. |
| `client_settings.default_headers` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `client_settings.default_timeout` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | Milliseconds or ISO 8601. Default 60 s. |
| `client_settings.default_retries` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | |
| `client_settings.default_retries.max_retries` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | Default 2. |
| `client_settings.default_retries.initial_delay_seconds` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | Default 0.5. |
| `client_settings.default_retries.max_delay_seconds` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | Default 8. |
| `client_settings.response_headers` | honoured | [F18](../02-spec/f18-escape-hatches.md) | 1 | **UNCONFIRMED** purpose: the reference gives no description. Accepted; the owner must establish its effect from reference SDKs before phase 1 closes. |
| `client_settings.python.default_http_limits` | honoured | [F22](../02-spec/f22-python.md) | 2 | |
| `client_settings.python.default_http_limits.max_connections` | honoured | [F22](../02-spec/f22-python.md) | 2 | |
| `client_settings.python.default_http_limits.max_keepalive_connections` | honoured | [F22](../02-spec/f22-python.md) | 2 | |
| `client_settings.python.default_http_limits.keepalive_expiry` | honoured | [F22](../02-spec/f22-python.md) | 2 | |

---

### `security` and `security_schemes`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `security[]` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | Each entry is `{scheme: [scopes]}`. |
| `security_schemes.*` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | OpenAPI-shaped: http bearer, basic or digest; apiKey with `in` and `name`; oauth2 `flows`. |
| `security_schemes.*.type` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | http, apiKey or oauth2. |
| `security_schemes.*.description` | honoured | [F11](../02-spec/f11-authentication.md) | 1 |  |
| `security_schemes.*.scheme` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | bearer, basic or digest. Digest is skipped on targets that lack it, with Stainless's `Security/DigestAuthNotSupported`. |
| `security_schemes.*.bearerFormat` | honoured | [F11](../02-spec/f11-authentication.md) | 1 |  |
| `security_schemes.*.in` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | header or query, for apiKey. |
| `security_schemes.*.name` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | The header or query name, which is public surface on the wire. |
| `security_schemes.*.flows` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | oauth2 only. The client-credentials flow is run by the SDK; Stainless sold OAuth as paid, and it is free here ([P10](../01-principles/principles.md)). |
| `security_schemes.*.flows.*.authorizationUrl` | honoured | [F11](../02-spec/f11-authentication.md) | 1 |  |
| `security_schemes.*.flows.*.tokenUrl` | honoured | [F11](../02-spec/f11-authentication.md) | 1 |  |
| `security_schemes.*.flows.*.refreshUrl` | honoured | [F11](../02-spec/f11-authentication.md) | 1 |  |
| `security_schemes.*.flows.*.scopes` | honoured | [F11](../02-spec/f11-authentication.md) | 1 |  |
| `security_schemes.*.x-stainless-auth.scheme_keyword` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | The config placement of the extension; the spec placement is mapped on [extensions](key-mapping-extensions.md). |
| `security_schemes.*.x-stainless-auth.disable_base64` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | As above. Basic auth only. |

---

### `pagination`

Source: https://www.stainless.com/docs/sdks/configure/pagination/ (retrieved 2026-10-28). Field roles are
set by `x-stainless-pagination-property`, which is mapped on [extensions](key-mapping-extensions.md).

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `pagination[].name` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | The page class name is public surface. |
| `pagination[].type` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | offset, cursor, cursor_id, cursor_url, page_number or fake_page. **UNCONFIRMED:** what `fake_page` does. |
| `pagination[].request` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | Schema fragments. |
| `pagination[].response` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | Schema fragments. |
| `pagination[].param_location` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | query or body. |
| `pagination[].description` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | |
| `pagination[].continue_on_empty_items` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | |

---

### `streaming`

Source: https://www.stainless.com/docs/sdks/configure/streaming/ (retrieved 2026-10-28).

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `streaming.on_event` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | Handlers are evaluated in order, and the first match wins. |
| `streaming.on_event[].kind` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | event, data or fallthrough. |
| `streaming.on_event[].handle` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | yield, done, error, break or continue. |
| `streaming.on_event[].event_type` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `streaming.on_event[].data_starts_with` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `streaming.on_event[].error_property` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |

---

### `query_settings` and `multipart_settings`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `query_settings.nested_format` | honoured | [F19](../02-spec/f19-serialisation-and-presence.md) | 1 | brackets (the default) or dots. |
| `query_settings.array_format` | honoured | [F19](../02-spec/f19-serialisation-and-presence.md) | 1 | comma (the default), repeat, indices or brackets. |
| `multipart_settings.array_format` | honoured | [F19](../02-spec/f19-serialisation-and-presence.md) | 1 | comma, repeat, indices or brackets. |

---

### `settings`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `settings.license` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Apache-2.0, MIT, or a custom object. |
| `settings.license.name` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `settings.license.contents` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `settings.license.extension` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `settings.per_endpoint_security` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | On by default from edition `2026-01-30`. `false` opts out. |
| `settings.file_header` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `settings.mock_server` | honoured (local) | [F35](../02-spec/f35-tests-and-mock-server.md) | 1 | Stainless accepted only `steady`, the mock server it ran from `@stdy/cli`. Stainlex accepts `steady` and runs its own local mock server ([F35](../02-spec/f35-tests-and-mock-server.md)). **UNCONFIRMED:** whether `@stdy/cli` remains installable after the wind-down. Raises `Config/MockServerSubstituted` (Note), because stainlex runs upstream Prism behind `scripts/mock` ([D11](../06-decisions/decision-log.md)); it names a local mock command, not a hosted service, so it raises no `Migration/HostedServiceKey` (OD-52, 2026-11-07). |
| `settings.disable_mock_tests` | honoured | [F35](../02-spec/f35-tests-and-mock-server.md) | 1 | Mock tests are free in stainlex ([P10](../01-principles/principles.md)). |
| `settings.disable_tests` | renamed → `settings.disable_mock_tests` | [F35](../02-spec/f35-tests-and-mock-server.md) | 1 | Deprecated old name, found only in the 2026-05-17 schema capture. Raises `Config/Deprecated` (Note). |
| `settings.unwrap_response_fields` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | |
| `settings.unwrap_multiproperty_response_fields` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | |
| `settings.positional_params` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Only `false` is documented. |
| `settings.require_websocket_dependencies` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `settings.suggest_all_potential_models` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Widens `Model/Recommended` suggestions. |
| `settings.python.license_classifier` | honoured | [F22](../02-spec/f22-python.md) | 2 | |
| `settings.normalizer` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | `v1` opts out of the V2 normalizer from edition `2026-05-06`. Named on the editions page, not in the config reference. **UNCONFIRMED:** the exact form of the value. |

---

### `readme`

Source: https://www.stainless.com/docs/sdks/configure/readme/ (retrieved 2026-10-28).

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `readme.example_requests` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.default` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.headline` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.errors` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.errors.example_properties` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Response properties shown in the error example ([raw 06](../99-method/raw/06-spec-targets-workflow-research.md)). |
| `readme.example_requests.retries` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.nested_params` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.http_agent` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.raw_response` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.timeouts` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.default_headers` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.pagination` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.streaming` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.file_uploads` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.python.raw_streaming_response` | honoured | [F22](../02-spec/f22-python.md) | 2 | Python only. It sits in the Python per-language override, `readme.example_requests.python`, which takes the same slots as the base map plus this one. |
| `readme.example_requests.python.raw_streaming_response.type` | honoured | [F22](../02-spec/f22-python.md) | 2 | UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). |
| `readme.example_requests.python.raw_streaming_response.endpoint` | honoured | [F22](../02-spec/f22-python.md) | 2 | UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). |
| `readme.example_requests.python.raw_streaming_response.params` | honoured | [F22](../02-spec/f22-python.md) | 2 | UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). |
| `readme.example_requests.python.raw_streaming_response.assign_to` | honoured | [F22](../02-spec/f22-python.md) | 2 | UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). |
| `readme.example_requests.python.raw_streaming_response.response_property` | honoured | [F22](../02-spec/f22-python.md) | 2 | UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). |
| `readme.example_requests.*.type` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | `request`. |
| `readme.example_requests.*.endpoint` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.*.params` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.*.response_property` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.*.assign_to` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_requests.file_uploads.file_param` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Required in the file-upload example. |
| `readme.example_requests.file_uploads.file_path` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Defaults to `my/file.txt` in the schema capture. |
| `readme.example_types` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `readme.example_types.object` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 |  |
| `readme.example_types.nullable` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 |  |
| `readme.example_types.enum` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 |  |
| `readme.example_types.union` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 |  |
| `readme.example_types.intersection` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 |  |
| `readme.example_types.*.type` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | **UNCONFIRMED (shape-derived):** the reference shows the value form `{type: model, ...}` for each form (config reference lines 72-76) but has no row for this key. |
| `readme.example_types.*.model` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | A dotted model path, which must resolve to a declared model. |
| `readme.example_types.*.property` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Object, nullable, union and intersection forms. |
| `readme.example_types.*.option` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Enum form. |
| `readme.include_stainless_attribution` | honoured (local) | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | `false` omits the generator attribution line. That is free here, where Stainless charged for it ([P10](../01-principles/principles.md)). `true` (or absent) writes an attribution naming stainlex, because naming Stainless for code it did not generate would be false. The README changes, but no API changes. Raises `Migration/HostedServiceKey`. |

---

### `openapi`

Source for transforms: https://www.stainless.com/docs/openapi/transforms/reference/ (retrieved 2026-10-28).

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `openapi.transforms` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Applied in order. A failing transform raises `Transform/Failed`. |
| `openapi.transforms[].command` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | update, append, merge, remove, copy or move. The config reference shows entries without `command`, so stainlex accepts both forms. |
| `openapi.transforms[].reason` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | |
| `openapi.transforms[].args` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | |
| `openapi.transforms[].args.target` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | JSONPath-Plus. |
| `openapi.transforms[].args.target[].matches_schema` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | |
| `openapi.transforms[].args.target[].ignore` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | |
| `openapi.transforms[].args.value` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | |
| `openapi.transforms[].args.template` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | |
| `openapi.transforms[].args.keys` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | remove. |
| `openapi.transforms[].args.from` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | copy and move. |
| `openapi.transforms[].args.to` | honoured | [F5](../02-spec/f05-openapi-transforms.md) | 1 | copy and move. |
| `openapi.transformations` | renamed → `openapi.transforms` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | The old name. The reference treats the two as interchangeable; the schema capture marks this one deprecated. Raises `Config/Deprecated` (Note). |
| `openapi.transformations[].command` | renamed → `openapi.transforms[].command` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].reason` | renamed → `openapi.transforms[].reason` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args` | renamed → `openapi.transforms[].args` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.target` | renamed → `openapi.transforms[].args.target` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.target[].matches_schema` | renamed → `openapi.transforms[].args.target[].matches_schema` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.target[].ignore` | renamed → `openapi.transforms[].args.target[].ignore` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.value` | renamed → `openapi.transforms[].args.value` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.template` | renamed → `openapi.transforms[].args.template` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.keys` | renamed → `openapi.transforms[].args.keys` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.from` | renamed → `openapi.transforms[].args.from` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.transformations[].args.to` | renamed → `openapi.transforms[].args.to` | [F5](../02-spec/f05-openapi-transforms.md) | 1 | Read as its `transforms` twin when `transforms` is unset. |
| `openapi.code_samples` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | Either a provider-name string or an object of booleans. |
| `openapi.code_samples.readme` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | Writes `x-readme.samples-languages` (ReadMe.com, not the SDK README). |
| `openapi.code_samples.x-codeSamples` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | |
| `openapi.code_samples.redocly` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | |
| `openapi.code_samples.mintlify` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | |
| `openapi.code_samples.bump.sh` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | |
| `openapi.code_samples.gitbook` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | |
| `openapi.code_samples.stainless` | honoured (local) | [F36](../02-spec/f36-code-samples.md) | 4 | Writes `x-stainless-snippets` under the same name, consumed by the self-hosted docs site ([F45](../02-spec/f45-docs-site.md)) instead of Stainless Docs. Raises `Migration/HostedServiceKey`. |
| `openapi.code_sample_languages` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | |

---

### `custom_casings`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `custom_casings.*` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | One term. Casing is public surface. |
| `custom_casings.*.initialism` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `custom_casings.*.snake` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `custom_casings.*.pascal` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `custom_casings.*.capital` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `custom_casings.*.camel` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `custom_casings.*.singular` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `custom_casings.*.plural` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |

---

### `codeflow`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `codeflow.release_environment` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | GitHub environment name used by the publish workflows. It must match the npm and PyPI trusted-publisher entries ([publishing handover](publishing-handover.md)). |
| `codeflow.publish_packages` | honoured (local) | [F39](../02-spec/f39-publishing.md) | 2 | In Stainless the hosted app acted on it. In stainlex it controls whether the generated release workflow publishes when a release PR merges. Raises `Migration/HostedServiceKey`. |
| `codeflow.reviewers` | honoured (local) | [F38](../02-spec/f38-versioning-and-release.md) | 2 | Reviewers requested on the release PR, by the user's own CI identity rather than `stainless-app[bot]` ([config reference](../03-stainless-reference/config-reference.md): "default reviewers assigned to the release PR"). No source names conflict PRs, so stainlex requests none there. Raises `Migration/HostedServiceKey`. |
| `codeflow.code_owners` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | **UNCONFIRMED:** exact output. Stainlex writes it to a `CODEOWNERS` file. |
| `codeflow.detect_breaking_changes` | honoured | [F41](../02-spec/f41-breaking-change-detection.md) | 2 | Free here, where Stainless reserved it for Enterprise. |

---

### `constants`, `unspecified_endpoints`, `diagnostics`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `constants.package` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | A map of constants exported from the root package. |
| `unspecified_endpoints[]` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | For example `post /internal`. |
| `diagnostics.ignored` | honoured | [F4](../02-spec/f04-diagnostics.md) | 1 | Also suppresses stainlex's own migration codes. |
| `diagnostics.ignored.*` | honoured | [F4](../02-spec/f04-diagnostics.md) | 1 | Either `true` or a list of entries. Stainless codes are kept verbatim. |
| `diagnostics.ignored.*[].reason` | honoured | [F4](../02-spec/f04-diagnostics.md) | 1 | |
| `diagnostics.ignored.*[].location` | honoured | [F4](../02-spec/f04-diagnostics.md) | 1 | |
| `diagnostics.ignored.*[].target` | honoured | [F4](../02-spec/f04-diagnostics.md) | 1 | |

<!-- source: 04-migration/key-mapping-extensions.md -->

## Key mapping — `x-stainless-*` OpenAPI extensions

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. It also reads the `x-stainless-*` vendor extensions that Stainless
customers placed inside their OpenAPI spec. This page maps every documented extension, and its documented
sub-keys, to the stainlex feature that owns it. The legend, status values and diagnostic codes are on the
[key mapping hub](key-mapping.md). The full catalogue describing what each extension does is
[OpenAPI extensions](../03-stainless-reference/openapi-extensions.md).

**Sources:**

- The extensions reference, https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28,
  inventoried in [raw 08 §2](../99-method/raw/08-migration-research.md). It documents **26 distinct
  names in 27 placements**; `x-stainless-deprecation-message` appears for both operations and schemas.
- `x-stainless-auth` comes from the config reference's `security_schemes` section
  ([raw 01 §2](../99-method/raw/01-config-schema.md)).
- `x-stainless-go-rename-response-model` comes from the diagnostics reference,
  https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28
  ([raw 07](../99-method/raw/07-reference-research.md)); the extensions page does not list it.

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

**How stainlex reads them.** Extensions are parsed by [F8](../02-spec/f08-openapi-extensions.md) after
transforms ([F5](../02-spec/f05-openapi-transforms.md)) have run. That means an extension added by a
transform behaves exactly like one written in the spec. Each extension's behaviour belongs to the feature
in the Owner column.

An extension stainlex does not recognise is handled the same way as an unknown config key:

- **An unknown `x-stainless-*` name** raises `Config/UndocumentedKey` (Warning).
- **Any other `x-*` key** is ignored, as the OpenAPI specification requires for unknown vendor extensions.

---

### Operation extensions

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `x-stainless-method` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | On an operation. A string `resource.method`, or an object. A `$client` prefix places the method on the client. |
| `x-stainless-method.path` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Object form. The page says the object takes the same options as a config method; only `path` and `deprecated` are shown. |
| `x-stainless-method.deprecated` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | |
| `x-stainless-snippets` | honoured | [F36](../02-spec/f36-code-samples.md) | 4 | Hand-written per-language snippets that replace generated examples. Language keys seen: python and node; the prose also lists typescript, go, java and kotlin. It is also an **output**: `openapi.code_samples: stainless` writes it. |
| `x-stainless-deprecation-message` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | On an operation or a schema marked `deprecated: true`. The message appears in language deprecation annotations, so it is visible to users. Schema placement is applied by [F7](../02-spec/f07-models-and-naming.md). |
| `x-stainless-examples` | honoured | [F45](../02-spec/f45-docs-site.md) | 5 | Custom docs examples. An object or an array. |
| `x-stainless-examples.title` | honoured | [F45](../02-spec/f45-docs-site.md) | 5 | |
| `x-stainless-examples.request` | honoured | [F45](../02-spec/f45-docs-site.md) | 5 | Per-language code. |
| `x-stainless-examples.response` | honoured | [F45](../02-spec/f45-docs-site.md) | 5 | |

---

### Schema extensions

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `x-stainless-model` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | A string `resource.model`, or an object. Prevents inlining. A `$shared` prefix marks a cross-resource model. |
| `x-stainless-model.path` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `x-stainless-skip` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | `true`, or a list of languages. |
| `x-stainless-model-skip` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Keeps the schema inline rather than naming it. |
| `x-stainless-model-only` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | The named model exists only for the listed languages. |
| `x-stainless-override-schema` | honoured | [F8](../02-spec/f08-openapi-extensions.md) | 1 | Replaces the schema for SDK generation only. The mock server and docs see the original. |
| `x-stainless-param` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | On a top-level request body schema: `false` means no named params type, and a string gives its name. |
| `x-stainless-empty-object` | honoured | [F19](../02-spec/f19-serialisation-and-presence.md) | 1 | On a schema or a parameter. |
| `x-stainless-any` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Accepts any JSON value and silences the related warning. |

---

### Naming and enums

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `x-stainless-naming` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Per-language name overrides; languages seen are go and python. Names are public surface. |
| `x-stainless-naming.*.type_name` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | The only inner key shown on the page. Other inner keys are accepted if they match config naming fields, otherwise they raise `Config/UndocumentedKey`. |
| `x-stainless-variantName` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | On a `oneOf` or `anyOf` member. Interacts with edition `2026-02-23`, where variants prefer the schema `title`. |
| `x-stainless-renameMap` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | On an enum. Maps the new name to the original value. |
| `x-stainless-const` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | On a single-value enum. |
| `x-stainless-nominal` | honoured | [F23](../02-spec/f23-go.md) | 2 | Go only. Makes the enum a distinct type. |
| `x-stainless-enum-deprecations` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | A list parallel to `enum`. |
| `x-enum-descriptions` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Not an `x-stainless-*` name: a common vendor extension that Stainless read for enum member descriptions, per its spec-requirements page, https://www.stainless.com/docs/openapi/requirements/, retrieved 2026-10-28 ([raw 05](../99-method/raw/05-spec-runtime-research.md), S11). |

---

### Pagination

The purposes listed on the extensions page are: items, next_cursor_field, next_cursor_param,
next_cursor_id_param, previous_cursor_id_param, cursor_item_id, cursor_url_field, offset_count_param,
offset_total_count_field, offset_count_start_field, page_number_param, current_page_number_field and
total_page_count_field. The pagination guide adds has_next_page, max_per_page and previous_cursor_param
([raw 01 §2](../99-method/raw/01-config-schema.md)). Stainlex accepts the union of the two lists.

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `x-stainless-pagination-property` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | On properties inside a `pagination` scheme's `request` or `response`. |
| `x-stainless-pagination-property.purpose` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | |
| `x-stainless-pagination-property.from_header` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | From the pagination guide (raw 01). |
| `x-stainless-pagination-property.is_top_level_array` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | From the pagination guide (raw 01). |
| `x-stainless-pagination-property.required` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | From the pagination guide (raw 01). |

---

### Request behaviour, media types and auth

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `x-stainless-useDefault` | honoured | [F19](../02-spec/f19-serialisation-and-presence.md) | 1 | On a parameter or a top-level schema. Sends the schema `default` when the caller omits the value. This is the documented exception to "the SDK never sends defaults". |
| `x-stainless-soft-required` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | On a parameter only. Required in the signature, so it is public surface. |
| `x-stainless-only` | honoured | [F8](../02-spec/f08-openapi-extensions.md) | 1 | On a media type object. That media type is used only for the listed languages. |
| `x-stainless-auth` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | Inside `security_schemes` (config or spec). |
| `x-stainless-auth.scheme_keyword` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | A custom prefix, such as `Token`. |
| `x-stainless-auth.disable_base64` | honoured | [F11](../02-spec/f11-authentication.md) | 1 | |

---

### Language-specific and Terraform

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `x-stainless-go-rename-response-model` | honoured | [F23](../02-spec/f23-go.md) | 2 | Advised by Stainless's `Go/AddedParamsSuffix` diagnostic: keeps a model's earlier Go name once it starts appearing in responses, so the Go type name stays stable. **UNCONFIRMED:** exact semantics. |
| `x-stainless-typescript-use-array-suffix` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | A legacy, backwards-compatibility name (an `Item` suffix in arrays). Must be honoured exactly, because SDKs that used it already export those names. |
| `x-stainless-terraform-configurability` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | required, computed, optional or computed_optional. |
| `x-stainless-collection-type` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | list (the default) or set. |
| `x-stainless-terraform-always-send` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |

---

### Extensions stainlex writes rather than reads

The OpenAPI target and code-sample export ([F32](../02-spec/f32-openapi-target.md),
[F36](../02-spec/f36-code-samples.md)) write some vendor extensions into the decorated spec instead of
reading them. The names stay exactly as Stainless wrote them, so third-party docs tools keep working:

- `x-codeSamples`, written by every provider except ReadMe and Stainless;
- `x-readme.samples-languages`, written by the ReadMe provider;
- `x-stainless-snippets`, written by the Stainless provider.

These are outputs, so they have no rows above, except `x-stainless-snippets`, which is also an input
([raw 03 §6](../99-method/raw/03-platform-and-workflow.md)).

<!-- source: 04-migration/key-mapping-resources.md -->

## Key mapping — resources, methods and models

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. This page maps every documented key under `resources` to the stainlex
feature that owns it. That covers resources, sub-resources, the four method variants and models. The
legend, status values and diagnostic codes are on the [key mapping hub](key-mapping.md).

**Source for every row:** the Stainless config reference, https://www.stainless.com/docs/reference/config/,
retrieved 2026-10-28, as inventoried in [raw 01 §2](../99-method/raw/01-config-schema.md). Archive copies
are at `https://web.archive.org/web/2026*/<url>`.

**Why this section matters most for parity.** Every key here either names something users call or shapes
its parameters. Each is therefore part of the [public surface](../00-orientation/glossary.md). A
resource-level key that stainlex mishandles is a breaking change, never a cosmetic difference
([output parity](output-parity.md)).

`resources.*` also matches `resources.*.subresources.*` to any depth, because sub-resources share the
resource shape.

---

### Resources

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `resources.$client` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Methods placed directly on the client. |
| `resources.$shared` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Models only. A method here raises an error, as it did in Stainless. |
| `resources.*` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Resource name, which is public surface. |
| `resources.*.methods` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | |
| `resources.*.models` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.subresources` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Recursive. |
| `resources.*.description` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | |
| `resources.*.custom` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | `true` means the resource is hand-written rather than generated ([config reference](../03-stainless-reference/config-reference-resources.md)). F6 skips generating it; the hand-written code itself is preserved by [F37](../02-spec/f37-custom-code-preservation.md). |
| `resources.*.standalone_api` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | `true` drops this resource's and its parents' names from generated type names, so type names are public surface ([config reference](../03-stainless-reference/config-reference-resources.md)). |
| `resources.*.use_namespace_in_type_names` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.deprecated` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | A string, or a per-language map. |
| `resources.*.document` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Inclusion in `api.md` and the docs. **UNCONFIRMED:** whether it affects anything other than docs. |
| `resources.*.mcp` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | A boolean or an object. |
| `resources.*.mcp.tags` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `resources.*.default_request_options.headers` | honoured | [F10](../02-spec/f10-client-and-environments.md) | 1 | |
| `resources.*.skip` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | A boolean or a list of languages. `node` in the list is read as `typescript`. |
| `resources.*.only` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | A list of languages. |
| `resources.*.terraform` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | A boolean or an object. |
| `resources.*.terraform.name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.terraform.timeouts` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.terraform.timeouts.name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name; the schema capture defaults it to `timeouts`. It is public surface in Terraform configs. |
| `resources.*.terraform.timeouts.default` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Covers the whole Terraform operation, not each request. |
| `resources.*.terraform.resource` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.terraform.data_source` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.terraform.data_source.filtering.find_one_by_property_name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name, so public surface. |
| `resources.*.terraform.data_source.response_items.collection_property_name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name, so public surface. |
| `resources.*.terraform.data_source.response_items.default_max_rows` | honoured | [F29](../02-spec/f29-terraform.md) | 5 |  |
| `resources.*.terraform.data_source.response_items.max_rows_property_name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name, so public surface. |
| `resources.*.terraform.unsupported_delete_behavior` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.terraform.skip_tests_reason` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.terraform.version` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |

---

### Methods: shared and `http` (the default `type`)

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `resources.*.methods.*` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Either the string shorthand `"get /path"` or an object. The method name is public surface. |
| `resources.*.methods.*.type` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | http (the default), websocket, webhook_unwrap or alias. |
| `resources.*.methods.*.endpoint` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Required for `http`. |
| `resources.*.methods.*.paginated` | honoured | [F13](../02-spec/f13-pagination.md) | 1 | A boolean or a scheme name. `list_*` methods are matched automatically. |
| `resources.*.methods.*.unwrap_response` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | A string, or `false`. |
| `resources.*.methods.*.positional_params` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | Order is public surface. |
| `resources.*.methods.*.body_param_name` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | |
| `resources.*.methods.*.skip_test_reason` | honoured | [F35](../02-spec/f35-tests-and-mock-server.md) | 1 | A string or a per-language map. |
| `resources.*.methods.*.default_request_options` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | |
| `resources.*.methods.*.default_request_options.timeout` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | Milliseconds or ISO 8601. |
| `resources.*.methods.*.default_request_options.max_retries` | honoured | [F12](../02-spec/f12-retries-timeouts-idempotency.md) | 1 | |
| `resources.*.methods.*.docs.response_property` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |
| `resources.*.methods.*.streaming` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.streaming.type` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | sse or jsonl. |
| `resources.*.methods.*.streaming.param_discriminator` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | A string, or `null` when the endpoint always streams. |
| `resources.*.methods.*.streaming.params_type_name` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.streaming.stream_event_model` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.streaming.method_name` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | The name of the separate streaming method in Python and Go, so public surface. |
| `resources.*.methods.*.streaming.synthesize_event_and_data_properties` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.streaming.skip` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.terraform` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.methods.*.terraform.method` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | create, read, list, upsert, update, delete or skip. |
| `resources.*.methods.*.terraform.id_path_param` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.methods.*.terraform.id_property` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.methods.*.terraform.update_behavior` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | put or json_merge_patch. |
| `resources.*.methods.*.terraform.default_timeout` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | |
| `resources.*.methods.*.mcp` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | A boolean or an object. |
| `resources.*.methods.*.mcp.tags` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `resources.*.methods.*.mcp.tool_name` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `resources.*.methods.*.mcp.description` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `resources.*.methods.*.cli` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | |
| `resources.*.methods.*.cli.enabled` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | |
| `resources.*.methods.*.cli.filter` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | A GJSON expression. |
| `resources.*.methods.*.cli.format` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | |
| `resources.*.methods.*.skip` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | A boolean or a list of languages. |
| `resources.*.methods.*.only` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | |
| `resources.*.methods.*.deprecated` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | A string or a per-language map. |
| `resources.*.methods.*.document` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | |

---

### Methods: `type: webhook_unwrap`

Source: https://www.stainless.com/docs/sdks/configure/webhooks/ (retrieved 2026-10-28).

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `resources.*.methods.*.event_types` | honoured | [F17](../02-spec/f17-webhooks.md) | 1 | |
| `resources.*.methods.*.webhook_key_opt` | honoured | [F17](../02-spec/f17-webhooks.md) | 1 | A string, an object, or `null`. Leaving it out produces the unverified variant. Verification is free ([P10](../01-principles/principles.md)). |
| `resources.*.methods.*.webhook_key_opt.name` | honoured | [F17](../02-spec/f17-webhooks.md) | 1 | |
| `resources.*.methods.*.webhook_key_opt.encoding` | honoured | [F17](../02-spec/f17-webhooks.md) | 1 | base64 or utf-8. |
| `resources.*.methods.*.discriminator` | honoured | [F17](../02-spec/f17-webhooks.md) | 1 | |
| `resources.*.methods.*.description` | honoured | [F17](../02-spec/f17-webhooks.md) | 1 | |
| `resources.*.methods.*.summary` | honoured | [F17](../02-spec/f17-webhooks.md) | 1 | |

---

### Methods: `type: websocket`

Experimental in Stainless, for TypeScript and Python only. Source:
https://www.stainless.com/docs/sdks/configure/websockets/ (retrieved 2026-10-28).

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `resources.*.methods.*.path` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.client_event_schema_uri` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.server_event_schema_uri` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.query_params_schema_uri` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |
| `resources.*.methods.*.event_name_separator` | honoured | [F14](../02-spec/f14-streaming-and-websockets.md) | 1 | |

---

### Methods: `type: alias`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `resources.*.methods.*.to` | honoured | [F6](../02-spec/f06-resources-and-methods.md) | 1 | The name of another method in the same resource. Aliases are often kept for backwards compatibility, so dropping one is a breaking change. |

---

### Models

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `resources.*.models.*` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | Either a schema string (`#/components/schemas/X` or `X`) or an object. The model name is public surface. |
| `resources.*.models.*.type` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | model or alias. |
| `resources.*.models.*.openapi_uri` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | A ref, a bare name, or a JSONPath or JMESPath query. |
| `resources.*.models.*.deduplicate` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.models.*.force_generation` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.models.*.force_params_generation` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.models.*.param_model` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | `$resource.$model`. |
| `resources.*.models.*.skip` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.models.*.only` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.models.*.deprecated` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | |
| `resources.*.models.*.to` | honoured | [F7](../02-spec/f07-models-and-naming.md) | 1 | For `type: alias`, in the form `resource.model`. |

<!-- source: 04-migration/key-mapping-targets.md -->

## Key mapping — targets

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. This page maps every documented key under `targets` to the stainlex
feature that owns it, and to the phase in which that feature ships. The legend, status values and
diagnostic codes are on the [key mapping hub](key-mapping.md).

**Sources:**

- Rows without a note come from the config reference, https://www.stainless.com/docs/reference/config/,
  retrieved 2026-10-28 ([raw 01 §2](../99-method/raw/01-config-schema.md)).
- Rows marked "raw 02" come from the per-target docs inventoried in
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md).
- Rows marked "raw 08" come from the target docs fetched for migration
  ([raw 08 §4](../99-method/raw/08-migration-research.md)).

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

**Phase and the v1 targets.** TypeScript, Python and Go are the v1 SDK targets
([D3](../06-decisions/decision-log.md)). Every other target's keys are accepted from day one. If one of
those targets is enabled before its writer ships, the build raises `Config/NotYetHonoured` as a
**Warning** that names the owning feature and phase, skips that target, and still builds every other
target. It never silently produces no output.

---

### Keys shared by every target

`targets.*` stands for any target name.

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.*.edition` | honoured | [F3](../02-spec/f03-editions.md) | 1 | For example `typescript.2025-10-10`. A missing value means the oldest target edition, with no cascade from the top level. |
| `targets.*.production_repo` | honoured | [F37](../02-spec/f37-custom-code-preservation.md) | 2 | `org/repo`, `org/repo#branch`, or `null`. The `#branch` suffix sets the release branch. |
| `targets.*.readme_title` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | The TypeScript README heading is `<Title> API Library`; a title already ending in `API Library` is kept as written (**UNCONFIRMED**: whether the config holds the name or the whole heading; M2c task 132). |
| `targets.*.screencast` | honoured | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) | 1 | Rendered as a `<video>` element under the TypeScript README's title (**UNCONFIRMED** against how Stainless embeds it; M2c task 132). |
| `targets.*.skip` | honoured | [F20](../02-spec/f20-target-contract.md) | 1 | |
| `targets.*.keep_files` | honoured | [F37](../02-spec/f37-custom-code-preservation.md) | 2 | Paths that regeneration never deletes or overwrites. |
| `targets.*.publish.github.release_assets` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | |
| `targets.*.publish.github.release_assets[].name` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | Object form only. |
| `targets.*.publish.github.release_assets[].path` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | Relative to the repo root. |
| `targets.*.publish.release.branch` | honoured | [F38](../02-spec/f38-versioning-and-release.md) | 2 | Else `production_repo`'s `#branch`, else `main` (F38's order, UNCONFIRMED against Stainless). One resolver serves `build --integrate`, the `diff --sdk-repo` baseline and the release mode; `preview` reads the key alone (M6-H). |
| `targets.*.publish.release.prerelease` | honoured | [F38](../02-spec/f38-versioning-and-release.md) | 2 | |

---

### TypeScript and the MCP server

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.typescript` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | |
| `targets.typescript.package_name` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | The npm name, which is public surface. |
| `targets.typescript.publish.npm` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | A boolean or an object. |
| `targets.typescript.publish.npm.auth_method` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | access-token or oidc. Under oidc, the trusted publisher must name the customer's `publish-npm.yml` (raw 08). |
| `targets.typescript.publish.npm.release_environment` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | |
| `targets.typescript.publish.jsr` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | |
| `targets.typescript.publish.jsr.package_name` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | `@scope/name` (raw 08). |
| `targets.typescript.publish.jsr.use_access_token` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | Uses `JSR_TOKEN` instead of OIDC (raw 08). |
| `targets.typescript.publish.jsr.release_environment` | honoured | [F39](../02-spec/f39-publishing.md) | 2 |  |
| `targets.typescript.options.browser` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | Container for the browser-support keys. |
| `targets.typescript.options.browser.state` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | allow, disallow or dangerous_allow. |
| `targets.typescript.options.browser.message` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | The error text users see, so public surface. |
| `targets.typescript.options.browser.headers` | honoured | [F21](../02-spec/f21-typescript.md) | 1 |  |
| `targets.typescript.options.node_migration` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | **UNCONFIRMED** effect. Presumed to cover the migration from the deprecated `node` target. |
| `targets.typescript.options.node_migration.previous_version` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | Used in the generated migration guide. |
| `targets.typescript.options.node_migration.migrated_version` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | As above. |
| `targets.typescript.options.enable_treeshaking` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | |
| `targets.typescript.options.package_manager` | honoured | [F21](../02-spec/f21-typescript.md) | 1 | pnpm or yarn; raw 02 also lists npm. **UNCONFIRMED** placement: raw 02 places it directly under `targets.typescript`, so it is accepted at both locations with `Migration/AmbiguousPlacement`. |
| `targets.typescript.options.mcp_server` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | A boolean or an object. Output goes to `packages/mcp-server`, published as `<pkg>-mcp` at the SDK's version. |
| `targets.typescript.options.mcp_server.package_name` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `targets.typescript.options.mcp_server.enable_code_tool` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `targets.typescript.options.mcp_server.enable_docs_tool` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | Disabling both tools raises `MCP/NoToolsEnabled`. |
| `targets.typescript.options.mcp_server.enable_get_agentic_help_tool` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | Deprecated in the schema capture: the tool was removed. Accepted; no such tool is generated. |
| `targets.typescript.options.mcp_server.generate_cloudflare_worker` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | The self-hosted replacement for `*.stlmcp.com` ([publishing handover](publishing-handover.md)). |
| `targets.typescript.options.mcp_server.instructions` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `targets.typescript.options.mcp_server.oauth_resource_metadata` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.authorization_servers` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 |  |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.scopes_supported` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 |  |
| `targets.typescript.options.mcp_server.code_exec_permissions` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | raw 02. **UNCONFIRMED** shape. |
| `targets.typescript.options.mcp_server.code_exec_permissions.allow_http_gets` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | From the MCP docs pages ([raw 06](../99-method/raw/06-spec-targets-workflow-research.md), [raw 07](../99-method/raw/07-reference-research.md)); absent from the config reference and the schema capture. **UNCONFIRMED** shape. |
| `targets.typescript.options.mcp_server.code_exec_permissions.allowed_methods` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | As above. |
| `targets.typescript.options.mcp_server.code_exec_permissions.blocked_methods` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | As above. |
| `targets.typescript.options.mcp_server.oauth_authorization_flow` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | From the MCP docs pages ([raw 06](../99-method/raw/06-spec-targets-workflow-research.md), [raw 07](../99-method/raw/07-reference-research.md)); absent from the config reference and the schema capture. **UNCONFIRMED** shape. |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.token_url` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | As above. |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.authorization_url` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | As above. |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.scopes` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | As above. |
| `targets.typescript.options.mcp_server.publish.docker` | honoured | [F39](../02-spec/f39-publishing.md) | 5 | Uses `DOCKERHUB_TOKEN` and the `DOCKERHUB_USERNAME` variable. |
| `targets.typescript.options.mcp_server.publish.docker.image_name` | honoured | [F39](../02-spec/f39-publishing.md) | 5 |  |
| `targets.typescript.options.mcp_server.publish.docker.registry` | honoured | [F39](../02-spec/f39-publishing.md) | 5 | Defaults to `docker.io` in the schema capture. |
| `targets.typescript.options.mcp_server.publish.docker.release_environment` | honoured | [F39](../02-spec/f39-publishing.md) | 5 |  |
| `targets.typescript.options.mcp_server.publish.github.release_assets` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 | Release assets for the MCP package; same shape as the shared key. |
| `targets.typescript.options.mcp_server.publish.release.branch` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 |  |
| `targets.typescript.options.mcp_server.publish.release.prerelease` | honoured | [F31](../02-spec/f31-mcp-server.md) | 5 |  |
| `targets.typescript.options.mcp_server.host.stainless` | honoured (local) | [F31](../02-spec/f31-mcp-server.md) | 5 | Deprecated in the schema capture. In Stainless it published the server to Stainless hosting at `*.stlmcp.com`. Stainlex hosts nothing: the self-hosted Docker image or Cloudflare Worker replaces it ([publishing handover](publishing-handover.md)). Raises `Migration/HostedServiceKey`. |

---

### Deprecated `node`

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.node` | renamed → `targets.typescript` | [F21](../02-spec/f21-typescript.md) | 1 | Deprecated by Stainless in favour of `typescript`. Its sub-keys are read as `targets.typescript.*`. If both are present, the config is rejected, because stainlex cannot know which one is authoritative. Raises `Migration/DeprecatedTarget`. See [compatibility mode](compatibility-mode.md). |
| `targets.node.package_name` | renamed → `targets.typescript.package_name` | [F21](../02-spec/f21-typescript.md) | 1 | Read as the `targets.typescript` key of the same path, under the `targets.node` row above. |
| `targets.node.publish.npm` | renamed → `targets.typescript.publish.npm` | [F39](../02-spec/f39-publishing.md) | 2 | Read as the `targets.typescript` key of the same path, under the `targets.node` row above. Boolean only under `node`. |
| `targets.node.options.browser.state` | renamed → `targets.typescript.options.browser.state` | [F21](../02-spec/f21-typescript.md) | 1 | Read as the `targets.typescript` key of the same path, under the `targets.node` row above. |
| `targets.node.options.mcp_server` | renamed → `targets.typescript.options.mcp_server` | [F31](../02-spec/f31-mcp-server.md) | 5 | Read as the `targets.typescript` key of the same path, under the `targets.node` row above. |

---

### Python

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.python` | honoured | [F22](../02-spec/f22-python.md) | 2 | |
| `targets.python.package_name` | honoured | [F22](../02-spec/f22-python.md) | 2 | The import name, which is public surface. |
| `targets.python.project_name` | honoured | [F22](../02-spec/f22-python.md) | 2 | The PyPI distribution name. |
| `targets.python.publish.pypi` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | |
| `targets.python.publish.pypi.auth_method` | honoured | [F39](../02-spec/f39-publishing.md) | 2 | api-token or oidc. OIDC needs uv and edition `python.2025-11-20` or later; the trusted publisher names `publish-pypi.yml` (raw 08). |
| `targets.python.publish.pypi.release_environment` | honoured | [F39](../02-spec/f39-publishing.md) | 2 |  |
| `targets.python.publish.pypi.package_name` | renamed → `targets.python.project_name` | [F39](../02-spec/f39-publishing.md) | 2 | Deprecated by Stainless in favour of `project_name`; raises Stainless's `Python/PyPiPackageNameDeprecated` (Warning). |
| `targets.python.options.use_uv` | honoured | [F22](../02-spec/f22-python.md) | 2 | The default flips to uv at edition `python.2025-11-20`. |
| `targets.python.options.use_eager_iterables` | honoured | [F22](../02-spec/f22-python.md) | 2 | Found only in the schema capture. |
| `targets.python.options.python_version_range` | honoured | [F22](../02-spec/f22-python.md) | 2 | |
| `targets.python.options.websockets_extra_name` | honoured | [F22](../02-spec/f22-python.md) | 2 | The extra's name is public surface (`pip install pkg[name]`). |
| `targets.python.options.standardwebhooks_extra_name` | honoured | [F22](../02-spec/f22-python.md) | 2 | As above. |

---

### Go

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.go` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.package_name` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.module_path` | honoured | [F23](../02-spec/f23-go.md) | 2 | raw 02 writes "`module_path`/`package_name`". **UNCONFIRMED** whether this is a separate key; it is accepted and must agree with `go_module_path_override` if both are set. |
| `targets.go.options.go_module_path_override` | honoured | [F23](../02-spec/f23-go.md) | 2 | The module path is public surface. |
| `targets.go.options.option_package_name` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.client_name` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.go_language_version` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.code_style` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.enable_v2` | honoured | [F23](../02-spec/f23-go.md) | 2 | Selects the v2 generator's surface (`param.Opt[T]` and related types). |
| `targets.go.options.union_property_getters` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.subtle_union_naming` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.remove_params_suffix` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.path_param_encoding` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.escape_html_in_json` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.nullable_map_items` | honoured | [F23](../02-spec/f23-go.md) | 2 | |
| `targets.go.options.back_compat_options_field_name` | honoured | [F23](../02-spec/f23-go.md) | 2 | |

---

### Java and Kotlin

Kotlin takes the same keys as Java (raw 02).

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.java` | honoured | [F24](../02-spec/f24-java.md) | 4 | |
| `targets.java.reverse_domain` | honoured | [F24](../02-spec/f24-java.md) | 4 | The package root, which is public surface. |
| `targets.java.publish.maven` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | |
| `targets.java.publish.maven.group_id` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | Maven coordinates are public surface. |
| `targets.java.publish.maven.artifact_id` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | |
| `targets.java.publish.maven.sonatype_platform` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | portal or ossrh. |
| `targets.java.publish.maven.sonatype_host` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | |
| `targets.java.publish.docs` | honoured | [F24](../02-spec/f24-java.md) | 4 | raw 02 places it under `publish`. raw 01 lists it alongside `maven` without a path, so the placement is **UNCONFIRMED**. |
| `targets.java.publish.proguard` | honoured | [F24](../02-spec/f24-java.md) | 4 | Placement as above. |
| `targets.java.publish.graalvm_metadata` | honoured | [F24](../02-spec/f24-java.md) | 4 | Placement as above. |
| `targets.java.publish.spring_boot_starter` | honoured | [F24](../02-spec/f24-java.md) | 4 | Placement as above. |
| `targets.java.options.gradle_properties` | honoured | [F24](../02-spec/f24-java.md) | 4 | |
| `targets.java.options.gradle_properties.jvm_min_memory` | honoured | [F24](../02-spec/f24-java.md) | 4 | Default `2g`. |
| `targets.java.options.gradle_properties.jvm_max_memory` | honoured | [F24](../02-spec/f24-java.md) | 4 | Default `8g`. |
| `targets.kotlin` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | |
| `targets.kotlin.reverse_domain` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | |
| `targets.kotlin.publish.maven` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | Same sub-keys as Java. |
| `targets.kotlin.publish.maven.group_id` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | |
| `targets.kotlin.publish.maven.artifact_id` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | |
| `targets.kotlin.publish.maven.sonatype_platform` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | |
| `targets.kotlin.publish.maven.sonatype_host` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | |
| `targets.kotlin.publish.docs` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | Placement **UNCONFIRMED**, as for Java. |
| `targets.kotlin.publish.proguard` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | |
| `targets.kotlin.publish.graalvm_metadata` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | |
| `targets.kotlin.publish.spring_boot_starter` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | |
| `targets.kotlin.options.gradle_properties` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | |
| `targets.kotlin.options.gradle_properties.jvm_min_memory` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | Default `2g`. |
| `targets.kotlin.options.gradle_properties.jvm_max_memory` | honoured | [F25](../02-spec/f25-kotlin.md) | 4 | Default `8g`. |

---

### Ruby, PHP and C#

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.ruby` | honoured | [F26](../02-spec/f26-ruby.md) | 4 | |
| `targets.ruby.gem_name` | honoured | [F26](../02-spec/f26-ruby.md) | 4 | |
| `targets.ruby.package_name` | honoured | [F26](../02-spec/f26-ruby.md) | 4 | |
| `targets.ruby.publish.rubygems` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | Uses `GEM_HOST_API_KEY`. |
| `targets.ruby.options.client_name` | honoured | [F26](../02-spec/f26-ruby.md) | 4 | |
| `targets.php` | honoured | [F27](../02-spec/f27-php.md) | 4 | |
| `targets.php.package_name` | honoured | [F27](../02-spec/f27-php.md) | 4 | |
| `targets.php.composer_package_name` | honoured | [F27](../02-spec/f27-php.md) | 4 | |
| `targets.php.composer_repository_url` | honoured | [F27](../02-spec/f27-php.md) | 4 | Found only in the schema capture. |
| `targets.php.options` | honoured | [F27](../02-spec/f27-php.md) | 4 | No options are defined; an empty object is accepted. |
| `targets.php.publish.packagist` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | Uses `PACKAGIST_USERNAME` and `PACKAGIST_SAFE_KEY`. |
| `targets.csharp` | honoured | [F28](../02-spec/f28-csharp.md) | 4 | |
| `targets.csharp.package_name` | honoured | [F28](../02-spec/f28-csharp.md) | 4 | |
| `targets.csharp.publish.nuget` | honoured | [F39](../02-spec/f39-publishing.md) | 4 | Uses `NUGET_API_KEY`. |
| `targets.csharp.strong_name` | honoured | [F28](../02-spec/f28-csharp.md) | 4 | |
| `targets.csharp.strong_name.originator_key` | honoured | [F28](../02-spec/f28-csharp.md) | 4 | raw 02. |
| `targets.csharp.strong_name.public_key` | honoured | [F28](../02-spec/f28-csharp.md) | 4 | raw 02. |
| `targets.csharp.options.language_version` | honoured | [F28](../02-spec/f28-csharp.md) | 4 | |
| `targets.csharp.options.dotnetStandardTests` | honoured | [F28](../02-spec/f28-csharp.md) | 4 | raw 02. **UNCONFIRMED** effect. |

---

### Terraform, CLI, OpenAPI and SQL

| Key | Status | Owner | Phase | Notes |
|---|---|---|---|---|
| `targets.terraform` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Requires the `go` target. The repository must be named `terraform-provider-<name>`. |
| `targets.terraform.provider_name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Provider and resource names are public surface. |
| `targets.terraform.publish.hashicorp_registry` | honoured | [F39](../02-spec/f39-publishing.md) | 5 | GPG key, RSA or DSA. |
| `targets.terraform.options.infer_all_services` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | raw 02. |
| `targets.terraform.options.go_sdk_package` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | raw 02. |
| `targets.terraform.options.go_sdk_version` | honoured | [F29](../02-spec/f29-terraform.md) | 5 |  |
| `targets.terraform.options.go_module_path_override` | honoured | [F29](../02-spec/f29-terraform.md) | 5 |  |
| `targets.terraform.options.go_language_version` | honoured | [F29](../02-spec/f29-terraform.md) | 5 |  |
| `targets.terraform.options.generate_docs` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | raw 02. |
| `targets.terraform.options.timeouts` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | raw 02. |
| `targets.terraform.options.timeouts.name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name, so public surface. |
| `targets.terraform.options.timeouts.default` | honoured | [F29](../02-spec/f29-terraform.md) | 5 |  |
| `targets.terraform.options.data_source` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | raw 02. |
| `targets.terraform.options.data_source.filtering.find_one_by_property_name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name, so public surface. |
| `targets.terraform.options.data_source.response_items.collection_property_name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name, so public surface. |
| `targets.terraform.options.data_source.response_items.default_max_rows` | honoured | [F29](../02-spec/f29-terraform.md) | 5 |  |
| `targets.terraform.options.data_source.response_items.max_rows_property_name` | honoured | [F29](../02-spec/f29-terraform.md) | 5 | Attribute name, so public surface. |
| `targets.cli` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | |
| `targets.cli.binary_name` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | The binary name is public surface. |
| `targets.cli.default_format` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | raw 02. |
| `targets.cli.default_json_get_format` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | raw 02. |
| `targets.cli.default_error_format` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | raw 02. |
| `targets.cli.options.go_module_path_override` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 |  |
| `targets.cli.options.go_sdk_package` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 | The Go SDK the CLI wraps. |
| `targets.cli.options.go_sdk_version` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 |  |
| `targets.cli.options.go_language_version` | honoured | [F30](../02-spec/f30-cli-target.md) | 5 |  |
| `targets.cli.publish.homebrew` | honoured | [F39](../02-spec/f39-publishing.md) | 5 | Uses `HOMEBREW_TAP_GITHUB_TOKEN`. |
| `targets.cli.publish.homebrew.tap_repo` | honoured | [F39](../02-spec/f39-publishing.md) | 5 |  |
| `targets.cli.publish.homebrew.homepage` | honoured | [F39](../02-spec/f39-publishing.md) | 5 |  |
| `targets.cli.publish.homebrew.description` | honoured | [F39](../02-spec/f39-publishing.md) | 5 |  |
| `targets.cli.publish.macos` | honoured | [F39](../02-spec/f39-publishing.md) | 5 | raw 02. Notarization uses the `MACOS_*` secrets. |
| `targets.cli.publish.release_environment` | honoured | [F39](../02-spec/f39-publishing.md) | 5 | raw 02. |
| `targets.openapi` | honoured | [F32](../02-spec/f32-openapi-target.md) | 4 | |
| `targets.openapi.options.files.*` | honoured | [F32](../02-spec/f32-openapi-target.md) | 4 | For example `openapi.with-code-samples.yml`. |
| `targets.openapi.options.files.*.with` | honoured | [F32](../02-spec/f32-openapi-target.md) | 4 | code-samples and/or transforms. |
| `targets.sql` | honoured | [F33](../02-spec/f33-sql-target.md) | 5 | Experimental in Stainless. |
| `targets.sql.extension_name` | honoured | [F33](../02-spec/f33-sql-target.md) | 5 | |
| `targets.sql.options` | honoured | [F33](../02-spec/f33-sql-target.md) | 5 | No options are defined; an empty object is accepted. |
| `targets.sql.publish.pgxn` | honoured | [F39](../02-spec/f39-publishing.md) | 5 | |

---

### Language names used by `skip` and `only`

Several keys elsewhere in the config accept a list of language names: `resources.*.skip`,
`resources.*.only`, the method and model equivalents, and `x-stainless-skip`. Stainless documented these
values ([raw 01 §2](../99-method/raw/01-config-schema.md)):

node, typescript, python, go, java, kotlin, ruby, terraform, cli, php, csharp, sql, http, openapi

Stainlex accepts all of them. `node` is treated as `typescript`. `http` is accepted and applied to the
code samples and docs that show raw HTTP calls ([F36](../02-spec/f36-code-samples.md)); **UNCONFIRMED:**
anything else it affected in Stainless.

<!-- source: 04-migration/key-mapping.md -->

## Key mapping — every Stainless key and extension

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. This page is the hub of the migration key map. It explains how keys
are classified and which diagnostics stainlex raises, and it links to four sub-pages that between them
list **every documented `stainless.yml` key at every nesting level and every `x-stainless-*` OpenAPI
extension**, each with its owning stainlex feature and build phase.

The rule behind the whole map is decision D5 ([decision log](../06-decisions/decision-log.md)):
`stainlex.yml` is a superset of the *documented* `stainless.yml` keys. "Documented" is the bar because the
live machine schema at `app.stainless.com/config.schema.json` returned HTTP 522 on every attempt on
2026-10-28 ([raw 01 addendum](../99-method/raw/01-config-schema.md)). A Wayback capture of it dated
2026-05-17 was recovered, and keys found only there are mapped too, marked as such. Whether that capture
is the final schema is [D16](../06-decisions/decision-log.md). Principle [P1](../01-principles/principles.md)
applies: no key is ever silently dropped.

---

### The sub-pages

| Page | Covers | Rows |
|---|---|---|
| [Config keys: top level and global sections](key-mapping-config.md) | `edition`, `organization`, `environments`, `client_settings`, `security`, `security_schemes`, `pagination`, `streaming`, `query_settings`, `multipart_settings`, `settings`, `readme`, `openapi`, `custom_casings`, `codeflow`, `constants`, `unspecified_endpoints`, `diagnostics`, `prefer_title_over_refnames` | 184 |
| [Config keys: resources, methods and models](key-mapping-resources.md) | `resources` and everything under it, including the `http`, `webhook_unwrap`, `websocket` and `alias` method variants | 93 |
| [Config keys: targets](key-mapping-targets.md) | `targets` and every per-target key, including the deprecated `targets.node` | 174 |
| [OpenAPI extensions](key-mapping-extensions.md) | All 26 `x-stainless-*` extensions on the extensions page, plus `x-stainless-auth` (config reference) and `x-stainless-go-rename-response-model` (diagnostics reference), the non-prefixed `x-enum-descriptions`, and their documented sub-keys | 42 |

The full behavioural description of each Stainless key is in the reference pages
([config reference](../03-stainless-reference/config-reference.md),
[OpenAPI extensions](../03-stainless-reference/openapi-extensions.md)). The map records only what
stainlex does with each key.

---

### How to read a row

Every row's first column holds exactly one key path in backticks, in this notation:

| Notation | Meaning | Example |
|---|---|---|
| dot | nested object keys | `client_settings.idempotency.header` |
| star | any name in a user-defined map | `resources.*.methods.*.paginated` |
| empty brackets | each entry of an array | `pagination[].type` |
| dot, unescaped | a key whose own name contains a dot, written as in the [config reference](../03-stainless-reference/config-reference.md) | `openapi.code_samples.bump.sh` (the key is `bump.sh`) |

`resources.*` also matches nested sub-resources (`resources.*.subresources.*`), which share the resource
shape. The other columns are **Status**, **Owner** (the stainlex feature responsible, linked into
`../02-spec/`), **Phase** and **Notes**. Phase is the later of the owner's phase, per the
[specification index](../02-spec/index.md), and the phase of the target the key belongs to: a Maven
publishing key is owned by F39 (phase 2) but ships with the Java target in phase 4.

---

### Status values

| Status | Meaning |
|---|---|
| **honoured** | Accepted unchanged, with the same meaning as in Stainless. Implemented by the owning feature in the stated phase. Before that phase ships, the key is still accepted and parsed, but it raises `Config/NotYetHonoured` (below): a Warning if it enables a target not yet shipped (that target is skipped, the others build), an Error if it would change a generated target's output, a Note otherwise. |
| **honoured (local)** | The key was tied to a hosted Stainless service. Stainlex accepts it unchanged and gives it a documented local meaning ([D7](../06-decisions/decision-log.md): self-hosted, no telemetry). It raises the hosted-service note once so the customer knows what changed. |
| **renamed** | Accepted, but read as a different key, which `stainlex migrate` offers to rewrite. It raises a diagnostic: Stainless's own code where one exists (`Config/Deprecated`, Note, or `Python/PyPiPackageNameDeprecated`, Warning), otherwise `Migration/DeprecatedTarget` for `targets.node`. Output is identical either way. |
| **unsupported** | Accepted and parsed, but stainlex cannot honour it. It always raises an Error naming the key. **No documented key is in this state at present.** The status exists so that a future finding can be recorded honestly. |

Where Stainless documentation is unclear about a key's placement or meaning, the row says
**UNCONFIRMED**. Stainlex then accepts the key at every documented placement and records the ambiguity.

---

### Diagnostics raised for configuration

These diagnostic codes are introduced by stainlex (two of them, `Config/NotYetHonoured` and
`Config/UndocumentedKey`, apply to every config, not only migrated ones). The full list of stainlex-only
codes is in [F4](../02-spec/f04-diagnostics.md). They follow the Stainless `Category/Name` shape and the four severities defined in [F4](../02-spec/f04-diagnostics.md). Where
Stainless already had a code for the situation, stainlex reuses it unchanged; for example,
`Config/UnknownEdition` comes from the Stainless editions page
([raw 03 §8](../99-method/raw/03-platform-and-workflow.md)).

| Code | Severity | Raised when |
|---|---|---|
| Config/NotYetHonoured | Warning if it enables a target not yet shipped (target skipped); Error if it changes a generated target's output; Note otherwise | A documented key is present, but the feature that owns it has not shipped in this stainlex version. The message names the key, the owner (for example F29) and its phase. A build that would otherwise silently diverge from Stainless output therefore fails instead. |
| Migration/HostedServiceKey | Note | A key tied to a hosted Stainless service is present. The message states the local meaning stainlex applies (for example, `organization.upload_spec` drives local mock-server tests rather than an upload). |
| Migration/DeprecatedTarget | Warning; Fatal if `targets.typescript` is also present | `targets.node` is present. Stainlex reads it as `targets.typescript`. |
| Migration/AmbiguousConfigFile | Fatal | More than one candidate config file was found, for example `stainless.yml` beside `stainlex.yml` ([compatibility mode §1](compatibility-mode.md)). |
| Config/UndocumentedKey | Warning (Error for an unknown target name, [D18](../06-decisions/decision-log.md)) | A key that appears in no documented Stainless source is present. Stainlex cannot know what it did, so it names the key, suggests the nearest documented key, and leaves the [parity check](output-parity.md) to show whether it mattered ([P1](../01-principles/principles.md)). It is a Warning, not an Error, because the documentation and the 2026-05-17 schema capture are incomplete and a real customer file may hold valid keys missing from both. It can be suppressed only through `diagnostics.ignored` with a `reason`, which records the accepted risk ([P6](../01-principles/principles.md)). |
| Migration/AmbiguousPlacement | Note | A key whose documented placement is ambiguous (for example `targets.typescript.options.package_manager`, which one source places directly under `targets.typescript`) is found at one of its candidate locations. Stainlex honours it there and says which reading it used. |

Diagnostics raised during repo adoption and the parity check are listed on
[repo adoption](repo-adoption.md) and [output parity](output-parity.md). How these codes appear in the
`stainlex migrate` report is shown on [compatibility mode](compatibility-mode.md).

---

### Counts

| | Rows | honoured | honoured (local) | renamed | unsupported |
|---|---|---|---|---|---|
| Config: top level and global | 184 | 176 | 6 | 2 | 0 |
| Config: resources | 93 | 93 | 0 | 0 | 0 |
| Config: targets | 174 | 167 | 1 | 6 | 0 |
| **Config total** | **451** | **436** | **7** | **8** | **0** |
| Extensions (29 names + 13 documented sub-keys) | 42 | 42 | 0 | 0 | 0 |

Counts are by row, and each row is one key path. A row marked **UNCONFIRMED** is still counted as
honoured, because stainlex accepts the key wherever it is documented to appear.

---

### Hosted Stainless pieces that are *not* config keys

Several hosted features were switched on in the Stainless dashboard or Studio, not in `stainless.yml`.
They therefore have no row in the map, but each still needs a replacement. These are covered on
[publishing handover](publishing-handover.md):

| Hosted piece | Where it was switched on | Stainlex replacement |
|---|---|---|
| Hosted MCP at `*.stlmcp.com` | Studio MCP pane toggle ([raw 08 §6](../99-method/raw/08-migration-research.md)) | Self-hosted Docker image or Cloudflare Worker ([F31](../02-spec/f31-mcp-server.md)) |
| Spec URL polling (hourly) | Dashboard, under Release and OpenAPI spec sync ([raw 08 §4](../99-method/raw/08-migration-research.md)) | CI action on spec changes, or a scheduled CI job ([F40](../02-spec/f40-preview-builds-and-ci.md)) |
| Preview packages on `pkg.stainless.com` | Automatic on branch builds ([raw 08 §3](../99-method/raw/08-migration-research.md)) | Preview artefacts from the user's CI ([F40](../02-spec/f40-preview-builds-and-ci.md)) |
| Docs at `*.stldocs.app` | Docs Platform project in `stainless-sdks` | Forked Astro project, self-hosted ([F45](../02-spec/f45-docs-site.md)) |
| Generator version pinning | Studio settings tab (Enterprise) | The `generator_version` pin in the workspace file, a stainlex addition, with the build refusing any other version ([F3](../02-spec/f03-editions.md)) |
| AI commit messages | Organisation setting | Out of scope: commit messages come from the user's own spec PR ([F40](../02-spec/f40-preview-builds-and-ci.md)) |

---

### Keeping this map correct

- **A new key needs a source.** A key is added only with a cited Stainless source; keys are never
  inferred.
- **Rows track the spec.** When a feature page's `stainless_keys` front-matter changes, the matching rows
  here change too. Each key has exactly one owner: the one recorded here, which the reference pages'
  Owner cells and exactly one feature page's `stainless_keys` repeat.
- **Run the checker.** `python tools/verify-wiki.py` checks that every key and extension listed on the
  [config reference](../03-stainless-reference/config-reference.md) and
  [OpenAPI extensions](../03-stainless-reference/openapi-extensions.md) pages appears on these pages.

<!-- source: 04-migration/output-parity-2.md -->

## Output parity, 2 — acceptance as measured in M7

This is the continuation of [output parity](output-parity.md), whose page budget is full. It holds the dated appends
to that page's §8 (Acceptance). The criteria are unchanged. Differences are written `[check 1, check 2, check 3]`,
a count of failures per check. Everything here is as of e05a2e37 (2026-12-06), from
`test/parity/*-parity-expectations.ts`.

---

### Note (2026-12-06, M7 task 646): the criteria against the fixtures

**Criterion 1, v1 reference SDKs (metric M4): not met, and not claimed.** No v1 language has three fixtures at
checks 1 to 3 with zero failures. What is closed, and what is not:

| Language | Fixture (tier) | Verdict at e05a2e37 | Status |
|---|---|---|---|
| TypeScript | hypeman-ts (A) | `[0, 80, 1]`. Check 1 passes. Check 3's one difference is the baseline's tests sending no request (H6) | Wire part owned by phase 3 ([D108](../06-decisions/decision-log-phase-2.md)); check 2's 80 rows in-progress, task 639 (M7 parity fix rounds) |
| TypeScript | anthropic-ts (B) | `[41, 1963, 0]`, a round in flight | in-progress, task 639 (M7 parity fix rounds) |
| TypeScript | isaacus-ts, grid | build refused by keys a later phase owns | Phase 3 ([D107](../06-decisions/decision-log-phase-2.md)); refusals kept (P1) |
| Python | lumaai-python (A) | `[0, 10, 0]`. Checks 1 and 3 pass; check 2's 10 rows are a measured runtime-version difference | **Closed for F22 acceptance 3** ([D109](../06-decisions/decision-log-phase-2.md)); phase 3 re-check |
| Python | anthropic-py (B), onebusaway-python (C) | `[48, 1102, 0]` and `[4, 36, 0]` | Differences remain; not closed |
| Python | isaacus-py, honcho | build refused by later-phase keys | Phase 3 (D107) |
| Go | hypeman-go (A) | `[0, 11, 1]` (`go-parity-expectations.ts`). Check 1 passes. Check 3's one row is the empty baseline recording | Check 3 phase 3 (D108); the 11 check 2 rows in-progress, Go round 4d (task 639, M7 parity fix rounds) |
| Go | anthropic-go (B) | build refuses, 91 `Unsupported/NotYetWritten` | Not closed |
| Go | onebusaway-go (C) | `[0, 7, 0]`, check 3 not run (tier C). The 7 rows are the v1 runtime's `interface{}` against `any` | Measured version difference; phase 3 re-check |

**Note (2026-12-06, follow-up 481-T, Python).** onebusaway-python moves from `[4, 36, 0]` to `[0, 0, 0]`: checks 1 and 2
pass, and check 3 is not run (tier C). Every one of its 40 rows was the plural `IDs` of `route_ids_for_agency` and
`stop_ids_for_agency`, which Python now writes as O does ([F22 surface notes](../02-spec/f22-python-surface-2.md)).
anthropic-py and lumaai-python do not move.

So F22 acceptance 3 closes on lumaai-python under D109. F23 acceptance 3 is not closed: hypeman-go's 11 check 2 rows are
in-progress (Go round 4d, task 639) and its wire equality is re-owned to phase 3 under D108. F21 acceptance 4's wire part is re-owned the
same way. The tier A rule's one exception, D109, is recorded in the section 7 note on the main page.

**Criterion 2, a deliberate rename is caught: evidenced for a model and for a method, with one wording gap.**
`f41-acceptance-1` (`test/e2e/m6-f41-breaking.e2e.spec.ts:160`) shows a renamed *model* caught by the surface diff and
by the baseline compile check. `output-parity-criterion-2` in the same file renames a *method* through
`x-stainless-method`: the acme fixture's `accounts.retrieve` is unbound from the config and `getAccount` is bound to
`accounts.fetch` by the extension. `stainlex diff --breaking` fails, reports the two `renamed` / `breaking` changes
(`Acme.Accounts#retrieve` to `#fetch`, `Acme.accounts.retrieve` to `.fetch`) and `modelDiff` lists the added
`accounts.fetch` and removed `accounts.retrieve`. The gap: that is F41's `Breaking/SurfaceChanged`
([F41](../02-spec/f41-breaking-change-detection.md)), two diagnostics, neither naming `x-stainless-method`; the section's
literal "exactly one `Parity/PublicSurfaceChanged`, naming the extension" is not what the diff prints, and no
spec asserts it. Only the wording gap stays open for the M7 close.

**Criterion 3, a header change is caught: measured.** Check 3 is the wire recording ([§5](output-parity.md)), and
`WireComparisonService` compares the baseline's and the new SDK's requests header by header; `X-Stainless-Lang` is
not among §5's normalisations. `test/e2e/m7-wire-header.e2e.spec.ts` shows that removing `X-Stainless-Lang` from the new
SDK is exactly one wire difference, for TypeScript (the token `js`, read from the shipped runtime's
`getPlatformHeaders`), Python (`python`) and Go (`go`), and that an added header and a changed value are one
difference each. The recordings are scripted, so the test shows the comparison catches it; it does not rebuild a
writer without the header. Python's and Go's tokens come from the cited baselines (see the spec's header comment).

**Note (2026-12-06, H5): the 1021 config-input rows.** The pass condition is met on the rules a real config can
trigger. By user decision of 2026-12-06 (closing triage B-9a), the seven Anthropic-only rules are re-owned to phase 3,
because only Anthropic's private config can trigger them. The last fix row, hypeman-ts's `InstanceLogsResponse`
(`api-md-name-without-component`), is cleared because TypeScript now streams a `text/event-stream` response with no
`streaming` block, as hypeman-ts does (H-M7 5 and 18 in
[TypeScript output observed 2](../03-stainless-reference/typescript-output-observed-2.md)). hypeman-ts moves from
`[0, 79, 1]` to `[0, 73, 1]`; its check 2 remains open, so criterion 1 is still not met.

**Where each count came from.** `m7-parity.spec.ts` runs the fixture matrix, and the three
`*-parity-expectations.ts` files pin each verdict, so a count that moves fails the spec until the file is updated.

<!-- source: 04-migration/output-parity.md -->

## Output parity — proving the public surface did not change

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

### 1. What counts as the public surface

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

### 2. The baselines

| Baseline | What it is | Used for |
|---|---|---|
| **R0**: the last released version | The package users actually have installed, from its release tag | The final gate: the first stainlex release must not break R0 |
| **G0**: the last Stainless `generated` commit | Pure generator output for the pinned spec and config ([repo adoption §3](repo-adoption.md)) | Generator parity: G0 against G1, with no custom code involved |
| **N0**: the integrated tip before adoption | Generated code plus custom code | Whole-SDK parity: N0 against N1 |

**Comparisons run at the frozen spec.** Comparing G0 with G1 at the same spec and config isolates the
generator. Comparing R0 with the first stainlex release candidate also includes any API change made
since R0; those changes must be judged on their own merits, exactly as Stainless would have judged them.

---

### 3. Check 1: compile the previous SDK's public-API tests

This is how Stainless defined "breaking". Its breaking-change detection compiled the previous SDK's
public-API tests against the new SDK, and reported each failure as a possible breaking change. Source:
https://www.stainless.com/docs/enterprise/breaking-change-detection/, retrieved 2026-10-28
([raw 03 §5](../99-method/raw/03-platform-and-workflow.md)). It was Enterprise-only; in stainlex it is free
([P10](../01-principles/principles.md)).

**A real example.** openai-python's `scripts/detect-breaking-changes` works like this (openai-python is now generated by Castiron, not Stainless; recon R1 §0)
([raw 08 §8](../99-method/raw/08-migration-research.md)):

- It checks out the previous commit's `tests/api_resources`, `tests/test_client.py` and related test
  files on top of the current SDK.
- It then runs the type checker (pyright, with a dedicated config) **instead of executing the tests**.

That is a customer repo; whether Stainless generated the script is **UNCONFIRMED**. Stainlex uses the same
shape for every language:

| Language | Old tests taken from the baseline | Compile step | Notes |
|---|---|---|---|
| TypeScript | `tests/` | `tsc --noEmit` over the old tests against the new `src/` | Type-only. No network. |
| Python | `tests/api_resources`, `tests/test_client.py` and the other client tests | pyright (or mypy) over the old tests | Mirrors openai-python's script (an SDK now generated by Castiron). |
| Go | `*_test.go` | `go vet ./...` plus `go test -run '^$' ./...`, which compiles the tests without running any | Go's compiler is the type check. |

Then **run** the old tests against the stainlex mock server ([F35](../02-spec/f35-tests-and-mock-server.md)).
Compiling proves the shapes still fit. Running them proves the requests and the response parsing still
behave the same.

**Pass condition: zero compile failures and zero test failures.** Any old test that the customer
deleted on purpose before migration is listed in the report, never skipped silently.

---

### 4. Check 2: surface diffing

Tests only cover what they exercise, so stainlex also extracts and diffs the whole surface.

| Language | Extraction | Diff tool |
|---|---|---|
| TypeScript | Emitted `.d.ts` files, condensed into an API report with the TypeScript compiler API (D86) | A text diff of the two reports |
| Python | The public module tree from source, extracted with griffe | `griffe check` (breaking-change mode) between the two trees |
| Go | Exported identifiers and signatures | `apidiff` from `golang.org/x/exp`, which classifies each change as compatible or incompatible |
| All | `api.md`, which lists every resource's types and methods ([F34](../02-spec/f34-readme-and-repo-scaffolding.md)) | A text diff. The Scalar wind-down page also recommends this check (competitor-authored source; retrieved 2026-10-28). |

The tool choices are the starting point for [F41](../02-spec/f41-breaking-change-detection.md), which may
replace them with an SDK-model-level surface diff. Each surface diff is classified as additive, neutral or
breaking, and is reported against the key or extension that produced the item. That way a failure points
straight at its cause.

**Note, 2026-11-12 (M6a close, task 548).** Stainlex took the replacement this section allowed. The surface diff is
[F41](../02-spec/f41-breaking-change-detection.md)'s, on the surface read from emitted code, so the Python row's
extraction is the stdlib `ast` module (a script on the pinned CPython 3.13.5), not griffe, and the diff is stainlex's own
classifier, not `griffe check`. Go is read with `go/ast`, not `apidiff`, and TypeScript through the compiler API on the
emitted declarations. The griffe divergence is recorded in F41.

---

### 5. Check 3: wire recording

Old tests cannot catch a change in a header value or in serialisation. Stainlex therefore runs the
baseline SDK's tests against the mock server **twice**, once with the baseline SDK and once with the
stainlex SDK, and records every request: method, path, query, headers and body.

**The recordings must be equal**, after normalising only:

- the `X-Stainless-Package-Version` value and the runtime-version headers;
- generated idempotency UUIDs, which are compared by format, not by value.

This check covers the wire-behaviour row in §1, including the retry schedule, which the mock server
exercises with `429` and `5xx` responses.

**Note, 2026-11-28 (M7, task 630).** Check 3 now lives in `@stainlex/migrate`.
`WireRecordingService` runs a Python or Go baseline's suite through the recording proxy against the
mock. It runs once per SDK tree, sending `TEST_API_BASE_URL` to the proxy. `WireComparisonService`
compares the recordings.

**Two further normalisations (coordinator ruling).** Without them, the check reports differences
that are not real:

- **The multipart boundary token**, in the `content-type` header and in a body recorded as text. A
  parsed multipart body is compared by its parts. Each SDK picks a random boundary, so without this
  even a baseline compared with itself differs.
- **The package version at the end of a Python or Go `user-agent`**, compared by presence only, as
  TS ruling N4 ([phase 1, M2](../06-decisions/decision-log-phase-1-m2.md)) did for `/JS `. The
  baselines send `{ClientClass}/Python {version}` (anthropic-sdk-python 0.90.0,
  `src/anthropic/_base_client.py:714@40155da`) and `Anthropic/Go {version}` (anthropic-sdk-go
  1.31.0, `internal/requestconfig/requestconfig.go:29@80df704`).

**A stainlex rule, not a Stainless one.** An empty baseline recording counts as one difference,
because comparing two empty recordings proves nothing. This generalises the TS parity run's
`expectRealRequests`.

**Two accepted deviations from the M7 close plan:**

- `test/parity/wire-runner.ts` stays in `test/parity`, because it calls the real
  `@anthropic-ai/sdk` and vitest, which product code cannot import.
- `test/parity` re-imports the moved recording proxy and its types, not the two services. The TS
  parity cases keep their own aspect comparison, so their results do not move.

---

### 6. Acceptable and unacceptable drift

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

### 7. When parity fails

Parity failures raise `Parity/PublicSurfaceChanged` (Error) for each item, giving the baseline symbol,
the new symbol, and the key or extension responsible. If a baseline cannot be built at all (the old tests
or the release tag are missing), stainlex raises `Parity/BaselineMissing` (Error).

**Note, 2026-11-28 (M7, task 631).** `ParityRunnerService` in `@stainlex/migrate` runs checks 1–3 for a
fixture against a full baseline ref (R0's tag, or G0's branch). It raises `Parity/PublicSurfaceChanged`
once per difference, from any check, and writes `parity-result.json`. It also implements `adopt`'s
`IParityCheck`, which raises nothing itself. Four stainlex rules, none of them Stainless's:

- **A failed compile stops checks 1 and 3.** When a baseline test no longer compiles, its run on the
  mock and check 3 are recorded as not run. Otherwise they would only repeat the compile failure.
- **One suite run serves both checks.** The run on the mock in check 1 is also the new SDK's
  recording for check 3.
- **A broken baseline suite stops the run.** It is never compared as an empty recording. That covers
  pytest exit codes 2–5, and a Go package reported `[build failed]` or `[setup failed]`.
- **A check that did not run proves nothing.** For `adopt`, each one becomes a difference. Today
  that means every check 1 and 3 for TypeScript, which has no product suite.

**Fix round 1 (controller rulings, same date).** Three more stainlex rules:

- **Each Python tree runs its own SDK.** Its suite gets `PYTHONPATH` with the tree's import root
  first. That root is `src` for a src layout, as in every pinned baseline, or else the tree itself.
  An import guard then refuses any package that resolves outside the tree, as a start-up failure.
- **A test that fails on both SDKs is no regression.** It is listed in `parity-result.json` as
  `failingOnBaseline`, never as a difference.
- **No fixed ports.** The mock and the proxy each take a free ephemeral port, so two runs never
  collide. The tests learn the proxy's real origin from `TEST_API_BASE_URL`.

**Fix round 2 (review, same date).**

- **An import guard failure on the new SDK's tree is check 1's finding.** It is not raised. A
  baseline guard failure still stops the run, and its message names the baseline tree.
- **A run that fails naming no test is summarised, never quoted.** The summary gives the exit code
  with pytest's meaning, or Go's `[build failed]` or `[setup failed]` marker. Output carries timings
  and scratch paths, so the same run always writes the same `parity-result.json`.
- **Deferred: naming the responsible key or extension in each diagnostic.** This section asks for
  it, but the runner has no SDK model, so it cannot trace a symbol back to the key or extension that
  produced it. Each `Parity/PublicSurfaceChanged` therefore names the check, the subject and the
  difference only. The attribution is owned by the M7 fix rounds, tasks 636–639, which resolve each
  failing row against its config.

**Note, 2026-11-28 (M7, task 633).** TypeScript now has check 1's compile step. Its rules are
stainlex's, not Stainless's. *The second and third bullets are superseded by the note of
2026-12-05 below: TypeScript now has a suite, and its baselines' test toolchains are pinned and
seeded offline (D106). The first bullet stands.*

- **The compile step uses the writer's type-check.** The caller passes the new SDK's TypeScript
  writer check, `writerCheck`: the lint step `tsc --noEmit -p tsconfig.json`, plus the check-only
  configs built from the SDK model the SDK was written from. M6's `diff` gives its baseline check
  the same pair. With no writer check, checks 1 and 3 still do not run. Today `adopt` passes none,
  because it carries no SDK model.
- **A passing compile step is not a passing check 1.** Stainlex has no suite that runs a
  TypeScript baseline's own tests on the mock. When the compile step passes, checks 1 and 3 are both
  recorded as not run, with that reason. A compile failure is check 1's finding, as it is for
  Python and Go.
- **The baseline's test runner is not installed.** Running a TypeScript baseline's tests needs
  that baseline's jest config and devDependencies at its lockfile versions. For the pinned TS
  fixtures, none of these is pinned or available offline.

**Note, 2026-12-04 (M7, task 635, controller ruling).** One more stainlex rule:

- **A baseline suite that skipped every test leaves check 3 not run.** This needs positive
  evidence (fix round 1). The baseline's suite exits `0`, sends no request, and its runner reports
  every collected test skipped:
  - **Go:** `go test -v` prints a `--- SKIP:` line for every leaf test. A parent whose subtests
    all skip prints `--- PASS`, so only leaves count.
  - **pytest:** the summary line counts skipped tests and no passed, failed, error, xfailed or
    xpassed tests.

  Check 3 is then recorded as not run, "the baseline suite skipped every test". It is never a
  pass. A silent suite whose tests ran keeps §5's empty-recording difference. So does one whose
  output was cut, or one that exited non-zero. For `adopt` the not-run check is a difference, as
  any other is.
  - **hypeman-go 0.21.0** does not meet this. Its mock tests skip (`build_test.go:19@8dd4897`),
    but `client_test.go` and its `internal/` tests run and pass without the mock.

**Note, 2026-12-05 (M7, the TypeScript suite route).** TypeScript now has a suite: jest, as a
Stainless-generated TypeScript SDK's `scripts/test` runs it. These rules are stainlex's, not
Stainless's:

- **The baseline's own test toolchain and jest config run both trees.** The question is whether the
  baseline's tests pass against the new code, so the new SDK never runs on its own suite
  configuration (controller ruling, fix round 1). Its scratch tree gets the baseline's tests, the
  baseline's `jest.config.*` and every other file under the baseline's `tests/` (fixtures, `.txt`,
  `.json`), each in place of the new SDK's own. The caller passes `testToolchain`, which installs the
  baseline's jest toolchain into a scratch copy of each tree, then lays the tree in. The parity
  harness installs offline from the store `pnpm seed:baseline-tests` seeded, at the baseline's
  pinned lockfile versions (D106). With no toolchain, check 1 stops after its compile step and
  checks 1 and 3 are not run, as before; `adopt` passes none.
- **Running fewer tests is a difference, even on exit `0`.** For each baseline test file, jest's
  report on the new SDK must collect as many tests and skip no more than on the baseline (fix round
  1); otherwise check 1 names the file and both counts.
- **Check 1 is the compile step, then the run on the mock.** The compile step is still the writer's
  type-check, and a failed compile still stops checks 1 and 3. Otherwise jest runs one file at a time
  (`--runInBand`), its JSON report written to a file in the tree, through the recording proxy
  (`TEST_API_BASE_URL`, read by every pinned TypeScript baseline's tests). A failing test is named
  `<file> › <describe titles> › <title>`; a test file that fails to run is named by its file.
- **A broken baseline jest run stops the run.** That covers no report (jest could not start, or its
  config did not load), a test file that failed to run (a missing module), and no test found.
- **Skip evidence is jest's own counts.** The baseline exited `0`, sent no request, and its report
  counts tests, every one skipped or todo. hypeman-ts `22f83f9d` does not meet this: its mock tests
  skip, but its client and runtime tests run and pass without the mock.
- **The user agent's `/JS ` version is compared by presence**, as TS ruling N4 did in the M3
  parity check.
- **Two of 633's carried rulings shape the TypeScript proof's inputs, not the runner.** The
  baseline's own test toolchain resolves first in check 1's compile step, so a devDependency only the
  baseline's tests import is environment, not a generator difference. The baseline's `src/lib`,
  `src/helpers` and `src/_vendor` are laid over the new SDK as custom code (P5), never over a file the
  new SDK has.

**Note, 2026-12-05 (M7, task 637, controller ruling).** One more stainlex rule:

- **Python's compile step judges only the baseline's tests.** pyright is given the baseline test
  files that were laid over the new SDK as file arguments. It still reads the SDK those tests
  import, but it reports errors only in the files it is given. An error in any other file is not a
  check 1 failure. That covers the new SDK's own `noxfile.py` (it imports `nox`, which is not
  seeded), its runtime modules and a test only the new SDK has. An error in a baseline test still
  fails check 1, as before. Nothing is filtered out of pyright's report afterwards.
  - **Evidence for pyright's behaviour.** On the seeded pyright 1.1.399, file arguments replace
    the config's `include`, and the project's `[tool.pyright]` settings, `strict` among them, still
    apply. No generated `pyproject.toml` sets `ignore`, so no baseline-test error can be hidden.
  - **TypeScript and Go do not scope this way.** The TypeScript compile step runs the SDK's own
    `tsconfig.json`, whose `include` covers `src` as well as `tests`, and `go vet ./...` checks the
    whole module. Their compile steps keep the earlier rule: a non-zero exit with no failing
    baseline test is one difference. With pyright scoped, Python meets that rule only on a crash or
    a config error.
  - **lumaai-python 6360134a:** check 1 passes and its suite runs; check 3 passes with no difference.

**Note, 2026-12-05 (M7, task 638, parity round 3).** A baseline with no test file stops Python's compile
step with `wireRecordingUnavailable`. pyright given no file would check the whole project, which the
rule above forbids. The round's Python rulings (nested class names, `request_id`,
`RequestOptions.security`, 481-T) are in the [F22 surface notes](../02-spec/f22-python-surface-2.md).

**Note, 2026-12-05 (M7, parity round 3, task 638, controller ruling).** One more stainless rule, for
Go and Python:

- **A baseline test that fails its own compile step is no regression.** When check 1's compile step
  finds an error in a baseline test file, it repeats the same step with the baseline SDK as the SDK
  under test. An error of the same file, symbol and message that the baseline has too is not a
  difference; the file is listed in `parity-result.json` as `failingOnBaseline`, as a test failing
  on both SDKs is. An error with no file (a crash, a config error) is never excused, and the repeat runs
  only when the new SDK's step found an error. OneBusAway's `internal/apijson/json_test.go` fails
  `go vet` ("struct field JSON repeats json tag") against its own baseline, and is the case.
  - **TypeScript is not repeated.** Its check-only configs are built from the new SDK's model, which
    a baseline tree has none of, so its compile step has no baseline form.

**Note, 2026-12-05 (M7 task 636, parity round 1, TypeScript).** The rows 633 filed as "runtime vintage"
(hypeman H1, anthropic A3) were a stainlex bug by step 1 below: AN 0.85.0, the runtime's own cited
edition, has every member the tests use, and hypeman-ts `22f83f9d` is a day younger, so no version
difference explains them ([observed, AN-M7 rows](../03-stainless-reference/typescript-output-observed-2.md)).
The runtime now follows them. The only TypeScript runtime row left is hypeman's `tests/qs/*` (9 compile
differences): the vendored neoqs that M2-Q38 chose not to write. Reversing that decision, or keeping it and
recording the files as a measured departure, is a ruling, not a fix round's choice.

**Note, 2026-12-05 (M7 parity round 2, TypeScript).** The ruling vendors qs for an SDK with a non-primitive query
parameter ([F19, 2026-12-05](../02-spec/f19-serialisation-and-presence.md); trigger UNCONFIRMED). The verdicts it
gives are in `test/parity/typescript-parity-expectations.ts`. With qs present, hypeman's compile step reached a
stainlex runtime bug every SDK carried: `internal/detect-platform.ts` and `internal/ws/browser-socket.ts` read the
browser globals through `typeof globalThis`, which fails under Node 20's `@types/node` (no global `navigator` or
`WebSocket`), the declared Node floor (D96). Both now declare those globals at module level, as AN 0.85.0 declares
`navigator` (`src/internal/detect-platform.ts:123`), and `test/parity/runtime-type-floor.spec.ts` type-checks the
runtime against the pinned `@types/node` 20. AN's own `isRunningInBrowser` uses `@ts-ignore` instead, which the
runtime's lint forbids (`ban-ts-comment`). Hypeman's check 1 now passes, and check 3 runs: its one difference (the
baseline's tests send no request, H6) is owned by phase 3 ([D108](../06-decisions/decision-log-phase-2.md)). *2026-12-06, the tier A rule's one exception:* checks 1 to 3 at 0 failures, or a fix row, except that user decision [D109](../06-decisions/decision-log-phase-2.md) accepts lumaai-python's 10 check 2 rows for F22 acceptance 3 as a measured runtime-version difference (additive optional keyword arguments dated after the pin); §7 gains no rung, and no other row may use D109.

**Note, 2026-12-05 (M7 task 639, parity round 4, TypeScript).** Hypeman's check 2 falls from 140 to 124 and
anthropic's from 1897 to 1889, by step 1 (stainlex bugs): the client hooks' parameter names and a camelCase path
parameter's initialisms ([observed, H-M7 1 and 2](../03-stainless-reference/typescript-output-observed-2.md)). The
other 124 are not fixed this round, and each is listed there with its evidence:
- **A reader artifact, kept:** the `toFile` static (H-M7 3) is the same type either way; dropping stainlex's
  annotation clears the row here but adds one to the M2 check, which reads the published declarations.
- **Pinned, but the fix moves shared SDK model output** (so Python and Go output with it, which this round may not
  change): a model named like a resource class keeps its name (H-M7 7, against F7's task-494 rename, 25 rows);
  an inline object in a map's values is named (H-M7 6, 11 rows); a `text/event-stream` response with no
  `streaming` block streams (H-M7 5, against MB-2, 6 rows).
- **Pinned and TypeScript-only, not reached this round:** one environment writes no `environment` option
  (H-M7 10), one security scheme has no helper (H-M7 9), no pagination writes no `getAPIList`/`requestAPIList`
  (H-M7 11). The raw binary body type (H-M7 4) also needs a ruling: the pin's own example passes a value its type
  refuses, and F15 types the body `Uploadable`.
- **A conflict between pins, so a ruling, not a fix:** the `Base<Client>` split (H-M7 13), `requestID` and
  `WithRequestID` (H-M7 14), the `…Param` pairs of TS-2 (H-M7 8, CF against every other pin) and `private
  _options` (H-M7 12). Following hypeman on any of them adds rows to anthropic (tier B) or breaks the CF pin; the
  trigger that separates the pins is UNCONFIRMED.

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

### 8. Acceptance

- **v1 reference SDKs.** For each v1 language ([D3](../06-decisions/decision-log.md)), and at least three
  open-source Stainless SDKs with a public spec, checks 1–3 at the frozen spec report zero failures
  (metric M4 in the [success metric](../00-orientation/success-metric.md)).
- **A deliberate rename is caught.** Renaming a single method through `x-stainless-method` in a test
  fixture produces exactly one `Parity/PublicSurfaceChanged`, naming the extension.
- **A header change is caught.** Removing `X-Stainless-Lang` from the TypeScript target writer fails check 3.
- **Note (2026-12-06, M7 task 646).** Which fixtures meet these criteria is in [output parity, 2](output-parity-2.md).

<!-- source: 04-migration/overview.md -->

## Migration overview

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. Easy migration from Stainless is its headline feature. This page
covers four things:

- what migrates;
- the order it migrates in;
- what a customer must export from Stainless **before access ends**;
- how success is proven.

The step-by-step checklist is the [runbook](runbook.md). The feature behind it all is
[F46](../02-spec/f46-stainless-migration.md).

**The bar:** a migrated customer regenerates, and their users see **zero breaking changes**
([success metric](../00-orientation/success-metric.md)).

---

### Why there is a deadline at all

On 2026-05-18 Stainless announced it was joining Anthropic and winding down its hosted products, the SDK
generator included. Customers keep the SDKs already generated, but regeneration goes away. No shutdown
date for existing projects has been published. Transition help was promised at `app.stainless.com/transition`,
but that page returned HTTP 522 on 2026-10-28, so its contents are **UNCONFIRMED**. Sources:
https://www.stainless.com/blog/stainless-is-joining-anthropic, retrieved 2026-10-28
([raw 04](../99-method/raw/04-wind-down-and-prior-art.md), [raw 08 §1](../99-method/raw/08-migration-research.md)).

The competitor-authored Scalar page makes a practical point: the real deadline is the customer's next
API change, because that is the first moment an SDK needs regenerating
([raw 08 §7](../99-method/raw/08-migration-research.md)). Export does not have to wait for that, and it
should not. The export list below only works **while Stainless access lasts**.

---

### What migrates

| What | Where it lived | How it migrates | Page |
|---|---|---|---|
| **Config**: `stainless.yml` | Stainless config repo and Studio | Used unchanged. `stainlex migrate` reports every key as honoured, honoured (local), renamed or unsupported | [compatibility mode](compatibility-mode.md), [key mapping](key-mapping.md) |
| **Spec extensions**: `x-stainless-*` | Customer's OpenAPI spec | Used unchanged | [key mapping: extensions](key-mapping-extensions.md) |
| **Repositories**: production SDK repos | Customer's GitHub org | Adopted in place. `generated` is rebuilt from stainlex output so that `generated..next` stays exactly the custom code | [repo adoption](repo-adoption.md) |
| **Release state** | release-please files and tags in each repo | Carried across unchanged | [repo adoption §5](repo-adoption.md) |
| **Publishing** | Stainless GitHub App, registry trust, hosted previews, docs and MCP | Each hosted piece is replaced by something in the customer's own CI or hosting | [publishing handover](publishing-handover.md) |

**What does not migrate:** Stainless-hosted state with no local counterpart. That means staging repos,
`pkg.stainless.com` preview URLs, `*.stldocs.app` and `*.stlmcp.com` hostnames, Studio build logs, and
AI commit-message settings. Each is either exported for reference or replaced
([publishing handover](publishing-handover.md)).

---

### The order

The order is fixed, because each step needs the one before it:

1. **Export everything** from Stainless (the next section). This can be done today, and it must be done
   before access ends.
2. **Migrate the config.** Run `stainlex migrate` and get to zero Errors in the report
   ([compatibility mode](compatibility-mode.md)). No repo is touched.
3. **Dry-run parity.** Run `stainlex build` at the **frozen** spec and config of the last Stainless build,
   in a scratch checkout. Then run the parity checks against that build
   ([output parity](output-parity.md)). Fix anything that fails *before* touching the real repos.
4. **Freeze Stainless.** Switch off spec sync and the Action, and remove the Stainless App's write access
   ([publishing handover §2](publishing-handover.md)).
5. **Adopt each production repo** with `stainlex adopt`: rebuild `generated`, integrate the generator
   drift once, and verify the custom-code invariant ([repo adoption](repo-adoption.md)).
6. **Hand over publishing.** Install the customer's bot, check trusted publishers and secrets, and move
   docs and MCP hosting ([publishing handover](publishing-handover.md)).
7. **Release** the first version produced by stainlex, as a patch or minor. Only then point stainlex at
   new spec changes.
8. **Retire Stainless** by archiving its branches and removing its secrets.

**Which phase each step needs.** Migration of TypeScript, Python and Go SDKs is available once phase 2
ships, because [F46](../02-spec/f46-stainless-migration.md), [F37](../02-spec/f37-custom-code-preservation.md)
and [F41](../02-spec/f41-breaking-change-detection.md) are phase 2 features. Other targets follow their
target writers in phases 4 and 5 ([specification index](../02-spec/index.md)). Until a target's writer ships,
its repo stays frozen on its last Stainless output, which keeps working.

---

### Export checklist: before Stainless access ends

**Export every item while access lasts.** Once the service stops, none of these can be recovered from
the customer's own repos alone. Secret *values* are never exported into files; only their names are
inventoried.

| # | Export | Why it is needed | How (UNCONFIRMED where noted) |
|---|---|---|---|
| X1 | **`stainless.yml`**, current `main`, with full history | It is the input for everything else | Clone the Stainless config repo, or copy the file from Studio. **UNCONFIRMED:** whether customers can clone the config repo directly |
| X2 | **The OpenAPI spec of each target's last build** | It pins the inputs for adoption ([repo adoption §3](repo-adoption.md)) | From the customer's own repo at the commit that was built. If Stainless polled a URL, download the copy Stainless stored (`.stats.yml` `openapi_spec_url`, where present) |
| X3 | **The transformed spec**, after `openapi.transforms` | Proves stainlex applies the transforms identically, before any code is compared. Scalar gives the same advice | The OpenAPI target's `openapi.with-transforms.yml`, the documented spec output, or the language server's live transformed spec |
| X4 | **Branch list**: Studio config branches, plus `preview/*` | Unmerged work would otherwise be lost | The Studio branch menu, or `stl` branch commands. Export each branch's config and spec |
| X5 | **Build history**: the last successful build per target, giving build id, config commit, spec, the `generated` commit SHA, and its diagnostics | It links G0 to its exact inputs | Studio build panel, or `stl builds` commands. **UNCONFIRMED:** what the Builds API exposes for export |
| X6 | **Staging repo mirrors**: every repo for the project in `stainless-sdks`, cloned with `git clone --mirror` | Custom code can live there, and open conflict PRs live there ([raw 08 §3](../99-method/raw/08-migration-research.md)) | git, with the access Stainless granted |
| X7 | **Open merge-conflict PRs**: resolve them in Stainless if possible, otherwise export both branches | Adoption refuses while a generated commit is not integrated | Merge them in Stainless, or keep the mirrored `generated--merge-conflict` and `integrated--merge-conflict` branches |
| X8 | **The custom-code patches** gist from the project overview | A second record of custom code, for cross-checking `generated..next` | Dashboard |
| X9 | **Secrets inventory**: *names* only, for each production repo and the API repo; trusted-publisher entries on npm and PyPI; release environment; Docker Hub and Homebrew settings | It drives the publishing handover | The GitHub repo settings and the registry settings pages |
| X10 | **Docs project fork**: the Astro repo from `stainless-sdks` | `*.stldocs.app` goes away | Fork it into the customer's org |
| X11 | **Hosted settings**: spec-sync URL, hosted MCP URL, pinned generator version, organisation settings | Each needs a replacement, and users of the MCP URL need a notice | Dashboard and Studio settings |
| X12 | **Public-surface snapshot**: the last released package artefacts, `api.md`, and the test directories at the release tag | The baseline for output parity. Scalar gives the same advice | Registry downloads and the git tag |

---

### How success is proven

Migration is complete for a customer when all of the following hold for every adopted repo:

1. **Config.** `stainlex migrate` reports zero Errors and zero Fatals. Any suppressed diagnostic carries
   a `reason` ([compatibility mode](compatibility-mode.md)).
2. **Custom code.** After adoption, `diff(generated, next)` equals the pre-migration custom code outside
   release-managed paths. This is checked mechanically ([repo adoption §4](repo-adoption.md)).
3. **Public surface.** The last release's public-API tests compile and pass against the stainlex output.
   The surface diff shows no breaking item, and the wire recordings match ([output parity](output-parity.md)).
4. **Release.** The first stainlex release is a patch or minor and is published through the customer's
   own pipeline ([publishing handover](publishing-handover.md)).
5. **Independence.** No workflow, script or secret refers to a Stainless host or identity. A build with
   networking to Stainless hosts blocked succeeds ([P8](../01-principles/principles.md)).

These are the per-customer form of metrics M1, M2, M4 and M5 in the
[success metric](../00-orientation/success-metric.md).

<!-- source: 04-migration/publishing-handover.md -->

## Publishing handover — replacing every hosted Stainless piece

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. Stainless was a hosted service, so much of the publishing machinery
around a customer's SDKs ran on Stainless infrastructure or under Stainless identities. This page lists
every one of those pieces and the local replacement that stainlex uses for each. Every replacement runs
on the customer's machine or in the customer's own CI, with no hosted stainlex service and no telemetry
(decision D7 in the [decision log](../06-decisions/decision-log.md); [P8](../01-principles/principles.md)).
The owning features are [F39](../02-spec/f39-publishing.md) (publishing),
[F40](../02-spec/f40-preview-builds-and-ci.md) (previews and CI),
[F31](../02-spec/f31-mcp-server.md) (MCP) and [F45](../02-spec/f45-docs-site.md) (docs).

Archive copies of every source: `https://web.archive.org/web/2026*/<url>`.

---

### 1. The inventory

| # | Hosted piece | What it did | Replacement | Owner |
|---|---|---|---|---|
| H1 | **Stainless GitHub App** and `stainless-app[bot]` | Pushed generated commits, cherry-picked onto `next`, opened release and conflict PRs, and authenticated the Stainless Action through OIDC | A GitHub App the customer owns (the codegen bot), used by the stainlex CI workflows | [F40](../02-spec/f40-preview-builds-and-ci.md) |
| H2 | **Staging repos** in the `stainless-sdks` org | A copy of each SDK. Stainless built there first, and custom code could live there. Conflict PRs opened there | None. Stainlex writes straight to the production repo's `generated` branch. Mirror the staging repos before access ends ([overview](overview.md)) | [F37](../02-spec/f37-custom-code-preservation.md) |
| H3 | **Stainless config repo** and Studio branches | Held `stainless.yml` and the config branches (`preview/<ref>`) | Commit the config beside the spec in the customer's API repo. Config branches become ordinary git branches | [F40](../02-spec/f40-preview-builds-and-ci.md) |
| H4 | **Spec sync**: hourly URL polling, or the `upload-openapi-spec-action` | Triggered codegen when the spec changed | The stainlex CI action on spec pushes and PRs, or a scheduled workflow that polls the URL | [F40](../02-spec/f40-preview-builds-and-ci.md) |
| H5 | **Registry trust**: npm and PyPI trusted publishers, plus token secrets | Allowed the production repo's publish workflows to publish | Kept. Re-checked against the workflows stainlex generates (§3) | [F39](../02-spec/f39-publishing.md) |
| H6 | **Preview packages** on `pkg.stainless.com` | Installable tarballs from branch and preview builds | Packed artefacts attached to the CI run, or prerelease publishes under a preview tag, both from the customer's CI | [F40](../02-spec/f40-preview-builds-and-ci.md) |
| H7 | **Hosted spec for mock tests**: `openapi_spec_url` on Stainless storage, enabled by `organization.upload_spec` | `scripts/mock` downloaded the spec from there | The spec is committed into the SDK repo, and `scripts/mock` reads the local file | [F35](../02-spec/f35-tests-and-mock-server.md) |
| H8 | **Docs site** at `*.stldocs.app` | Built from an Astro project in `stainless-sdks`, deployed on Cloudflare | Fork the Astro project, regenerate SDKJSON with stainlex, and host it on any static host | [F45](../02-spec/f45-docs-site.md) |
| H9 | **Hosted MCP** at `*.stlmcp.com` | A paid, already-deprecated remote MCP server | The self-hosted Docker image or the generated Cloudflare Worker | [F31](../02-spec/f31-mcp-server.md) |
| H10 | **Studio**, build history and diagnostics UI | Editing, builds, diagnostics and the build log | The self-hosted Studio, or the CLI's `stainlex preview` | [F43](../02-spec/f43-studio.md) |
| H11 | **Stainless API key and OIDC** in the API repo | Authenticated `stl` and the Action | Delete them. Stainlex needs no credentials of its own | [F42](../02-spec/f42-stainlex-cli.md) |
| H12 | **Breaking-change detection** (Enterprise) | Compiled the previous SDK's tests in CI | `detect-breaking-changes` in the customer's CI ([output parity](output-parity.md)) | [F41](../02-spec/f41-breaking-change-detection.md) |

---

### 2. H1: replacing the GitHub App and the bot

The Stainless App was installed from the dashboard (Release → Production repos) with access to selected
repos. Source: https://www.stainless.com/docs/sdks/publish/, retrieved 2026-10-28.

**The replacement is a GitHub App the customer creates and owns**, with contents and pull-request write
access to the SDK repos. Its private key is stored as a CI secret, and stainlex workflows mint a
short-lived token from it.

**Why an App rather than the default token.** lithic-node has already done this. Its
`release-please.yml` mints a token from a customer-owned App, with an in-file comment explaining that
releases made with the workflow's default token would not trigger the publish workflows
([raw 08 §8](../99-method/raw/08-migration-research.md)). The same constraint applies to stainlex's
codegen and release workflows.

**Order matters:**

1. **Freeze Stainless.** Switch off spec sync and the Action (H4), then remove the Stainless App's
   access to the repo. Stainless was still committing in September 2026, so skipping this risks a
   Stainless commit and a stainlex commit landing on `generated` at the same time
   ([repo adoption §2](repo-adoption.md)).
2. **Install the customer App,** then run `stainlex adopt`.
3. **Clean up.** Remove the Stainless App from branch-protection and ruleset bypass lists. Archive its
   working branches ([repo adoption §6](repo-adoption.md)).

**Verify:**

- the org's installed apps no longer list Stainless;
- `git log generated` shows no `stainless-app[bot]` commit after the freeze timestamp;
- a test push from the customer App to a scratch branch succeeds.

---

### 3. H5: registries, trusted publishers and secrets

**The rule that makes this easy.** A trusted publisher names an owner, a repo, a **workflow file name**
and, optionally, an **environment**. Stainlex keeps the file names that Stainless generated
(`publish-npm.yml`, `publish-pypi.yml` and so on), and the repo does not move. So existing trusted
publishers **stay valid without any change**. The only thing to re-check is that the environment
matches `codeflow.release_environment`.

**npm.** The npm trusted publisher (GitHub Actions) names the repo owner, the repo, the workflow
`publish-npm.yml`, and optionally an environment that must match `codeflow.release_environment`. The
config is `publish.npm.auth_method: oidc`. The package must already exist on npm. The token alternative
is an `NPM_TOKEN` secret. Granular tokens expire after 90 days. Source:
https://www.stainless.com/docs/sdks/typescript/, retrieved 2026-10-28.

**PyPI.** The PyPI trusted publisher names the owner, the repo, the workflow `publish-pypi.yml`, and an
optional environment matching `codeflow.release_environment`. OIDC needs uv and edition
`python.2025-11-20` or later; the token alternative is `PYPI_TOKEN`. Source:
https://www.stainless.com/docs/sdks/python/, retrieved 2026-10-28.

**The other registries.** These use secrets only, and they carry across unchanged because the secrets
live in the production repo, not at Stainless ([raw 03 §4](../99-method/raw/03-platform-and-workflow.md)):

| Registry | Secrets and variables | Workflow |
|---|---|---|
| JSR | OIDC repo link, or `JSR_TOKEN` | publish workflow |
| Maven Central | `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD` | publish workflow |
| Go | none; tags only | none |
| RubyGems | `GEM_HOST_API_KEY` | publish workflow |
| NuGet | `NUGET_API_KEY` | publish workflow |
| Packagist | `PACKAGIST_USERNAME`, `PACKAGIST_SAFE_KEY` | publish workflow |
| Terraform Registry | `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD`, plus the HashiCorp registry app | GoReleaser |
| Homebrew (CLI) | `HOMEBREW_TAP_GITHUB_TOKEN`, plus the optional `MACOS_*` notarization secrets | GoReleaser |
| Docker Hub (MCP) | `DOCKERHUB_TOKEN` secret and `DOCKERHUB_USERNAME` variable | publish workflow |

**UNCONFIRMED:** the exact publish-workflow file name for every registry other than npm and PyPI.
`stainlex adopt` reads the names from the repo rather than assuming them, and keeps them.

**Release doctor.** `release-doctor.yml` and `bin/check-release-environment` stay. They check that the
secrets are present before a release PR can merge.

**Verify:**

- `bin/check-release-environment` passes on a release PR;
- the first stainlex release publishes through OIDC with no stored token, or through the existing token
  secret;
- the registry shows the new version with provenance pointing at the customer's repo.

---

### 4. H2, H3, H4: staging repos, config repo and spec sync

- **Staging repos (H2).** Mirror-clone each one before access ends. They can hold custom code and the
  only copy of an open conflict PR ([raw 08 §3](../99-method/raw/08-migration-research.md)). After
  adoption they have no role; stainlex never uses a staging repo ([P8](../01-principles/principles.md)).
  **UNCONFIRMED:** whether `stainless-sdks` repos stay readable after the service stops.
- **Config repo (H3).** Export `stainless.yml` and its history, then commit it beside the spec in the
  API repo. Open Studio branches become git branches of that repo, each built by preview builds.
- **Spec sync (H4).** The hourly URL poll (dashboard Release → OpenAPI spec sync) and the push Action
  (`stainless-api/upload-openapi-spec-action/build@v1` in `stainless-push.yml`, authenticated by the
  App's OIDC or `STAINLESS_API_KEY`) are both removed. Source:
  https://www.stainless.com/docs/sdks/publish/automate-builds/, retrieved 2026-10-28. In their place:
  - **Spec in the customer's repo:** the stainlex CI action builds on every spec PR (preview) and on
    merge (integrate).
  - **Spec only at a URL:** a scheduled workflow fetches it, compares its hash with the last build's,
    and runs `stainlex build` when it changes.

**Verify:** a no-op spec PR produces a preview comment with an SDK diff and installable artefacts; a
merged spec change lands a commit on `generated` and a cherry-pick on `next`.

---

### 5. H6, H7: preview packages and the mock-server spec

**H6.** Stainless branch builds uploaded a tarball to Stainless storage, with an install command on a
`pkg.stainless.com` URL ([raw 08 §3](../99-method/raw/08-migration-research.md)). Those URLs stop
working. Anyone who pinned one, typically an early-access user, must be told to move to a released
version. Stainlex previews are built by the customer's CI ([F40](../02-spec/f40-preview-builds-and-ci.md))
in one of two forms:

- a packed artefact attached to the run, installable from its download URL;
- a prerelease publish under a non-default tag, which needs no new infrastructure because the registry
  credentials are already present.

**H7.** In `.stats.yml`, `openapi_spec_url` points at `storage.googleapis.com/stainless-sdk-openapi-specs/…`.
The generated `scripts/mock` reads a spec URL from the environment or from a local file
([raw 02 §3](../99-method/raw/02-sdk-runtime-and-targets.md)). Stainlex commits the spec into the repo and
regenerates `scripts/mock` to read it. This change is part of the scaffolding drift reviewed once during
[repo adoption](repo-adoption.md). `organization.upload_spec` keeps its meaning as "mock tests need the
spec", applied locally.

**Verify:** `./scripts/mock` and `./scripts/test` pass with networking to Stainless hosts blocked.

---

### 6. H8: the docs site

The Stainless Docs Platform is an Astro site built on the `@stainless-api/docs` package. Its source
repository lives in `stainless-sdks`, and it deploys to `*.stldocs.app`
([raw 03 §6](../99-method/raw/03-platform-and-workflow.md)). The Scalar page (competitor-authored) gives
the same instruction Stainless gave: fork the Astro project and take over its repo, CI, deployment and
domain ([raw 08 §7](../99-method/raw/08-migration-research.md)).

1. **Fork the docs repo into the customer's org** before access ends.
2. **Regenerate SDKJSON with stainlex** ([F45](../02-spec/f45-docs-site.md)) so the API reference tracks
   the new builds.
3. **Deploy to any static host** and move the custom domain. A bare `*.stldocs.app` subdomain cannot be
   kept, so add redirects from the old links wherever the domain allows.
4. **Check the dependency.** **UNCONFIRMED:** whether `@stainless-api/docs` stays published and
   maintained. If it does not, stainlex's docs site replaces it in phase 5.

**Verify:** the forked site builds in the customer's CI, and the API reference lists every method that
`api.md` lists.

---

### 7. H9: hosted MCP

Stainless-hosted MCP servers at `<project>.stlmcp.com` were a paid feature, are marked deprecated, and
were switched on by a Studio toggle rather than by config. Source:
https://www.stainless.com/docs/mcp/remote/, retrieved 2026-10-28. There are two self-hosted
replacements, both already generated from the config:

- **The Docker image,** run with `--transport=http` and a port. It is the only remote option that
  supports the code-execution tool.
- **The Cloudflare Worker,** from `generate_cloudflare_worker`, written to
  `packages/mcp-server/cloudflare-worker`. It acts as its own OAuth server, and
  `oauth_resource_metadata` points MCP clients at the authorization server.

**The URL is user-facing.** Every MCP client configured with a `*.stlmcp.com` URL has to be updated, so
announce the new endpoint.

**Verify:** an MCP client lists the tools from the self-hosted endpoint and completes one authenticated
call.

---

### 8. What stays exactly as it is

- **Published packages and their versions,** along with every user who depends on them.
- **Release history:** tags, GitHub Releases, `CHANGELOG.md`, and the release-please manifest and config
  ([repo adoption §5](repo-adoption.md)).
- **Registry secrets** stored in the production repo, and **trusted publishers**, provided the workflow
  file names and the environment are unchanged.
- **Customer-authored workflows,** which are custom code. lithic-node's `stlc-*` sync workflows are an
  example.

<!-- source: 04-migration/repo-adoption.md -->

## Repo adoption — taking over a Stainless-generated production repo

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. **Repo adoption** is how stainlex takes over an SDK repository that
Stainless has been writing to. It rebuilds the repository's `generated` baseline from stainlex output, so
that afterwards `git diff generated..next` still equals exactly the customer's custom code, and the
release history carries on. The command is `stainlex adopt`
([F42](../02-spec/f42-stainlex-cli.md)). The behaviour belongs to
[F46](../02-spec/f46-stainless-migration.md), which builds on the repo model in
[F37](../02-spec/f37-custom-code-preservation.md) and the release model in
[F38](../02-spec/f38-versioning-and-release.md). The invariant comes from
[P5](../01-principles/principles.md).

---

### 1. What a Stainless repo looks like

Stainless kept two kinds of branch in a production repo. `generated` held pure generator output. The
integrated branch (`next` once a production repo was linked, `main` before that) held generated code plus
custom code. Each new generated commit was **cherry-picked** onto the integrated branch. If that
conflicted, Stainless tried an AST merge, and if that failed it opened a merge-conflict PR
**in the staging repo**. Source: https://www.stainless.com/docs/sdks/configure/custom-code/, retrieved
2026-10-28 ([raw 08 §3](../99-method/raw/08-migration-research.md)).

**This has a consequence for adoption.** `generated` is not an ancestor of `next`. The two branches are
separate histories linked only by cherry-picks. "Custom code" is therefore a **tree diff between two
tips**, not a commit range.

#### Detection signals

`stainlex adopt` inspects the repo and reports each of these signals:

| Signal | Typical evidence | Required? |
|---|---|---|
| Generated branch (`generated`) | Commits authored by `stainless-app[bot]` | yes |
| Integrated branch | `next` (production linked) or `main` | yes |
| Stats file (`.stats.yml`) | `configured_endpoints`; sometimes also `openapi_spec_url`, `openapi_spec_hash`, `config_hash` | yes (the endpoint count at least) |
| release-please files | `release-please-config.json` with header "Automated Release PR" and title pattern `release: ${version}`; `.release-please-manifest.json` | no |
| Release PR branch | `release-please--branches--main--…` | no |
| Stainless working branches | `codegen/*`, `integrated/*`, `generated--merge-conflict`, `integrated--merge-conflict` | no |
| Scripts | `scripts/{bootstrap,format,lint,mock,test}` | no |
| Workflows | `ci.yml`, `publish-<registry>.yml`, `release-doctor.yml` (runs `bin/check-release-environment`), sometimes `detect-breaking-changes.yml` | no |

#### Real repos vary, and adoption must handle each variant

What the public repos showed on 2026-10-28 ([raw 08 §8](../99-method/raw/08-migration-research.md)):

| Variant | Example | What adoption does |
|---|---|---|
| **Plain Stainless.** `.stats.yml` holds only `configured_endpoints`. | lithic-python, lithic-go, anthropic-sdk-typescript | The normal path. The spec and config must be pinned from the export (§3), because the repo has no hashes. |
| **Hashes present.** `.stats.yml` also has `openapi_spec_url`, `openapi_spec_hash` and `config_hash`. | stainless-api-cli | The hashes are checked against the exported spec and config. `openapi_spec_url` points at Stainless storage, so the spec is taken from the export instead. |
| **Partly migrated already.** Release automation runs as a customer-owned bot, and customer-written sync workflows exist. Generated commits still come from `stainless-app[bot]`. | lithic-node: open release PR #729 from `lithic-sdk-release[bot]`, and `stlc-*` workflows | Adopted normally. Customer workflows are custom code and are preserved. The customer's bot becomes the stainlex codegen bot. |
| **Moved to another generator.** There is no `.stats.yml` and a different generator's markers are present. | openai-python: `.castiron.stats.yml`, `castiron/*` and `codegen/castiron/*` branches | Refused with `Adoption/ForeignGenerator` (Fatal). The `generated` tip no longer comes from the exported `stainless.yml`, so no baseline can be rebuilt from it. |
| **Never linked to production.** The integrated branch is `main`, and the code lives only in a staging repo. | n/a | Adopt a mirror of the staging repo (exported before access ends), with `main` as the integrated branch. |

Two further details from the same inspection:

- **The release-branch name differs from earlier notes.** lithic-node's release branch is named
  `release-please--branches--main--components--lithic`. That is not the pattern recorded in
  [raw 03](../99-method/raw/03-platform-and-workflow.md). Detection matches the `release-please--branches--`
  prefix only.
- **Stainless was still committing in September 2026.** lithic-node shows `stainless-app[bot]` commits
  on `generated` as late as 2026-09-18. Adoption must therefore **freeze Stainless before it starts** (§2).

---

### 2. Preconditions (each is checked; failures stop adoption)

1. **Stainless is frozen.** Spec sync and the Stainless GitHub Action are switched off, and the Stainless
   GitHub App has lost write access to the repo
   ([publishing handover](publishing-handover.md)). If `generated` gains a commit after the freeze,
   adoption stops with `Adoption/StainlessBotActive` (Error).
2. **Every generated commit is integrated.**
   - **The check:** `git cherry <integrated> generated` must list no commit marked `+`. A `+` commit has
     not yet reached the integrated branch, which is what a pending merge-conflict PR or a paused
     pipeline looks like.
   - **On failure:** `Adoption/GeneratedNotIntegrated` (Fatal).
   - **The fix:** resolve the conflict PR in Stainless while access lasts. Otherwise, merge the exported
     `integrated--merge-conflict` resolution by hand before adopting.
3. **The inputs are pinned.** Adoption needs the exact spec and config that produced the `generated` tip
   (§3). If it cannot establish them, it raises `Adoption/InputsUnpinned` (Error).
4. **The working tree is clean,** and the integrated branch has not been force-pushed relative to the
   exported mirror.

---

### 3. Pinning the inputs of the last Stainless build

Call the last Stainless commit on `generated` **G0**, and the integrated tip **N0**. G0 was produced from
one spec **S** and one config **C**. Stainlex must regenerate from exactly S and C, or the comparison in
§4 mixes generator change with API change.

S and C are established in this order of preference:

1. **The exported build record.** The Stainless build that produced G0 names its config commit, and its
   spec is in the export ([overview](overview.md)). **UNCONFIRMED:** what build metadata Stainless lets
   a customer export.
2. **`.stats.yml` hashes, where present.** `openapi_spec_hash` and `config_hash` are 32 hex characters,
   which is consistent with MD5. **UNCONFIRMED:** exactly which bytes were hashed (raw or normalised; the
   input or the transformed spec). Stainlex tries the candidates and reports which one matched. A match
   is strong evidence. A non-match raises `Adoption/InputHashMismatch` (Error) and does not disprove the
   inputs on its own.
3. **The endpoint count, always available.** `configured_endpoints` must equal the number of endpoints
   stainlex configures for (S, C). A mismatch raises `Adoption/InputHashMismatch`. A match is weak
   evidence.
4. **The exported transformed spec.** After applying `openapi.transforms` to S, stainlex's result must be
   semantically equal to the transformed spec exported from Stainless. This catches transform
   differences before any code is compared ([F5](../02-spec/f05-openapi-transforms.md)).

If only check 3 passes, the customer must confirm the inputs explicitly with a `reason` that suppresses
`Adoption/InputsUnpinned` ([P6](../01-principles/principles.md)).

---

### 4. Rebuilding the `generated` baseline

#### The invariant

> After adoption, `diff(generated, next)` equals `diff(G0, N0)` outside release-managed paths, with
> nothing lost and nothing added. The only exception is hunks that a human resolved in an adoption
> conflict PR.

**Release-managed paths** change through releases, not through custom code. Stainless's custom-code
page says release edits to `CHANGELOG.md` show up in `generated..next` but are not custom code. The
Stainless `generated` branch also carried `chore(internal): version bump` commits. The release-managed
set is:

- `CHANGELOG.md`;
- `.release-please-manifest.json`;
- every file listed in `release-please-config.json` `extra-files` (for example `src/version.ts`,
  `README.md`, `uv.lock`);
- the version field of the package manifest.

Stainlex writes the version taken from `.release-please-manifest.json` into these files on `generated`,
so they do not differ from `next`. It never rewrites `CHANGELOG.md` after adoption.

#### The algorithm

```
 generated:  … ── G0 ──────────── G1            G1 = stainlex(S, C), same tree layout, version from manifest
                    \  drift D = diff(G0, G1)   committed ALONE, as one commit, before any new spec
 next:       … ── N0 ──────────── N1            N1 = N0 + D, via the F37 merge chain
```

1. **Record the before state.** Save `C0 = diff(G0, N0)` with release-managed paths excluded.
2. **Regenerate.** Run `stainlex build` at the pinned S and C and a pinned stainlex version. The result
   is tree **T1**.
3. **Classify the drift `D = diff(G0, T1)`.** This is **generator drift**, the difference between
   Stainless's last output and stainlex's first output for identical inputs. Every changed hunk falls
   into one of four classes:

   | Class | Examples | Gate |
   |---|---|---|
   | Cosmetic | Formatting, comments, import order | Accepted |
   | Internal | Private helpers, file layout under internal directories | Accepted, provided parity passes |
   | Scaffolding | `scripts/mock` no longer reading a Stainless-hosted spec URL; workflow changes ([publishing handover](publishing-handover.md)) | Accepted, and listed for review |
   | **Public surface** | Any change visible to SDK users ([output parity](output-parity.md)) | **Blocks adoption** (`Adoption/PublicSurfaceDrift`, Error). Fix the stainlex bug or the config, or add a compatibility shim. It is never accepted as drift. |

4. **Commit G1 onto `generated` as a child of G0.**
   - **The commit:** one commit, tree T1, authored by the customer's codegen bot.
   - **The message:** a Conventional Commit type that does not bump the version, such as
     `chore(internal): adopt stainlex generator`. The body records the stainlex version and the drift
     summary.
   - **Keep G0's history.** Adoption never creates an orphan branch, and never rewrites `generated`.
5. **Integrate D onto `next`** through the normal F37 chain: cherry-pick, then AST merge, then a conflict
   PR. D only touches generator-owned text, so it applies cleanly wherever the customer did not edit
   that text. Where the customer did, the conflict is surfaced **once**, in a single adoption conflict
   PR, and reviewed by a human. The result is **N1**. Nothing is force-pushed.
6. **Verify the invariant two ways.** Both must hold. A failure raises `Adoption/CustomCodeChanged`
   (Fatal), and adoption is rolled back by resetting the two adoption commits locally before anything
   is pushed.
   - **The integrated branch moved by exactly the drift.** `diff(N0, N1)` equals `D`, apart from hunks
     resolved in the adoption conflict PR.
   - **Custom code is unchanged.** `C1 = diff(G1, N1)` with release-managed paths excluded equals `C0`
     as a patch, compared after normalising hunk line offsets (an interdiff of the two patches is
     empty).
7. **Only now pull the new spec.** The next build generates G2 from the customer's current spec. Its
   diff `G1..G2` contains only API change, because both sides are stainlex output.

#### Why drift must be isolated this way

The goal is that drift is reviewed exactly once, and never attributed to custom code or to an API
change. Each alternative fails that test:

| Alternative | Why it is rejected |
|---|---|
| Create a fresh orphan `generated` from T1 | `generated..next` would then contain the drift, and the drift would be mistaken for custom code forever after. Cherry-pick history is lost. |
| Rebase `next` onto the new `generated` | Rewrites the integrated branch, which Stainless and stainlex both forbid. Release tags would lose their ancestry. |
| Combine the drift with the first new spec | The drift would show up in the changelog as API change, and a public-surface drift would hide inside a real API change. |
| Skip regeneration and trust the old G0 | The next stainlex build would put the drift into its first API commit, which is the same mis-attribution. |

After step 7, every later regeneration diffs stainlex output against stainlex output, so drift never
reappears. Byte parity with Stainless is not required; public-surface parity is
([D15](../06-decisions/decision-log.md)).

---

### 5. Carrying release state across

Stainlex's release automation ([F38](../02-spec/f38-versioning-and-release.md)) uses the repo's existing
release-please files as its state. It neither resets them nor regenerates them.

- **Version.** The current version comes from `.release-please-manifest.json`, for example lithic-node's
  `0.148.0` or openai-python's `3.40.0`. The next version is computed from that version and the
  Conventional Commits since the last release tag. The adoption commit is `chore`, so on its own it does
  not bump the version.
- **Config.** `release-please-config.json` is preserved verbatim and honoured. On lithic-node and
  openai-python that config sets:
  - tag shape: `include-v-in-tag`, `include-component-in-tag: false`;
  - pre-1.0 bump rules: `bump-minor-pre-major`, `bump-patch-for-minor-pre-major`;
  - prerelease versioning, where configured;
  - PR presentation: the header and the `release: ${version}` title pattern;
  - changelog sections, with test and ci hidden;
  - `extra-files`.

  Any field stainlex does not implement raises an Error rather than being ignored.
- **Tags and releases.** Existing tags and GitHub Releases are left untouched. The first stainlex
  release's tag continues the same sequence.

*Note (2026-12-04, M7 task 628, fix round 1).* The sentence "The adoption commit is `chore`, so on its own it does not bump the version" does not hold for the observed configs. Their `changelog-sections` list `chore` (Chores) without `hidden` (release workflow observed §2, `an-py release-please-config.json:14-61@40155da`, "identical in all eight"). In release-please, a release exists when the changelog would not be empty (`strategies/base.ts:331@ea20bc26`), and any non-feature, non-breaking type bumps patch (`versioning-strategies/default.ts:70-105@ea20bc26`, [F38 note](../02-spec/f38-versioning-and-release.md)). Reading "would not be empty" as "a commit of a visible type is present" is stainlex's inference and is UNCONFIRMED, because the preset that renders the changelog is not pinned. So with such a config, stainlex's planner plans the adoption commit alone as a patch release (`1.4.0` → `1.4.1`), listed under Chores. `adopt`'s acceptance spec asserts this, beside the `fix` case. The version files are still untouched by adoption itself. Only the next release PR includes the commit. The text above is kept.

#### Open PRs at adoption time

| PR state | Action |
|---|---|
| **Open release PR with unreleased changes** (`release: X.Y.Z`) | Preferred: merge and publish it through the existing pipeline **before** freezing Stainless, so adoption starts from a released state. Otherwise close it; stainlex's release automation reopens an equivalent PR from `next` with the same commits and version. |
| **Release PR open for more than 60 days** | Stainless paused codegen in this state (evidence: a bot note on a Gitpod SDK release PR, [raw 03 §3](../99-method/raw/03-platform-and-workflow.md)). Stainlex does not pause on age. It raises `Adoption/StaleReleasePr` (Warning), because commits may have piled up unreleased. |
| **Open merge-conflict PR** (staging repo, branches `generated--merge-conflict` / `integrated--merge-conflict`) | Must be resolved before adoption (§2, precondition 2). If access to Stainless has already ended, resolve it from the exported mirror of the staging repo. |
| **Release PR from a customer-owned bot** (the lithic-node pattern) | Kept. That bot becomes the stainlex release identity. |

---

### 6. Retiring `stainless-app[bot]`

This happens after adoption is verified. Freezing the bot (§2, precondition 1) happens earlier.

1. **Remove the app's access.** Uninstall the Stainless GitHub App, or remove the repo from its access
   list, and remove it from branch-protection and ruleset bypass lists.
2. **Archive and delete Stainless's working branches.** Tag `codegen/*`, `integrated/*` and the
   merge-conflict branches under `archive/stainless/…`, then delete the branches.
3. **Remove Stainless secrets.** Delete `STAINLESS_API_KEY`, and any Stainless OIDC trust, from the API
   repo, along with the `upload-openapi-spec-action` workflows such as `stainless-push.yml`. Replace
   them with the stainlex CI action ([F40](../02-spec/f40-preview-builds-and-ci.md)).
4. **Re-point publishing.** Point the publish workflows and trusted publishers at the customer's own
   release identity ([publishing handover](publishing-handover.md)).
5. **Keep the history.** Leave `stainless-app[bot]` commits in history; they are never rewritten.

---

### 7. Diagnostics raised by adoption

| Code | Severity | Raised when |
|---|---|---|
| Adoption/NotStainlessLayout | Fatal | No `generated` branch, or no integrated branch. |
| Adoption/ForeignGenerator | Fatal | Another generator's markers are present (for example `.castiron.stats.yml`). |
| Adoption/StainlessBotActive | Error | `generated` moved after the freeze, or the Stainless App still has write access. |
| Adoption/GeneratedNotIntegrated | Fatal | `git cherry` shows generated commits that have not reached the integrated branch. |
| Adoption/InputsUnpinned | Error | The spec and config for G0 cannot be established. |
| Adoption/InputHashMismatch | Error | A `.stats.yml` hash or the endpoint count disagrees with the pinned inputs. |
| Adoption/PublicSurfaceDrift | Error | Generator drift touches the public surface. |
| Adoption/CustomCodeChanged | Fatal | The custom-code invariant (§4, step 6) does not hold. |
| Adoption/StaleReleasePr | Warning | The open release PR is more than 60 days old. |

---

### 8. Acceptance

- **Lithic baseline.** Adopting a mirror of `lithic-com/lithic-node` at its last Stainless `generated`
  commit, with that commit's spec and config, yields:
  - a drift classified with no public-surface hunks;
  - an empty interdiff between `C0` and `C1`;
  - its customer workflows (`stlc-*`, `release-please.yml`) unchanged on `next`.
- **Note (2026-11-10, M7 task 601; appendix §E).** The "Lithic baseline" criterion is re-owned: the Lithic spec is unrecoverable
  (0 of 12 sampled spec URLs on Wayback) and no config is public, so the M7 tier A pair (hypeman-go and isaacus-python)
  carries it. The text above is unchanged.
- **Foreign generator refused.** Adopting `openai/openai-python` stops with `Adoption/ForeignGenerator`.
- **Next release is not a major.** After adoption, the next release PR proposes the manifest version
  bumped only by the Conventional Commits that followed it.

- **Note (2026-12-06, M7 task 646): what was built, and what differs from this page.** Sources: the F46 notes of
  tasks 619 to 626 and 641, and [M7 design §3.3](../07-implementation/phase-2/m7-design-v1.md).
  - **Rung 4 (§3).** It runs only for a repo whose `.stats.yml` has neither hash, given `--config-repo`. It reads the
    config repository's `stainless/workspace.json`, else `.stainless/workspace.json` (stainlex's choice from two
    observations, UNCONFIRMED), and takes the commits that change `stainless_config` or `openapi_spec` after G0's
    first parent and up to G0 by committer time, inclusive. Exactly one is **date-paired**, and only when rung 3
    passed and that commit's blobs are the candidate's; zero or several fail the rung. Without `--spec` and
    `--config` that one commit is measured as its own candidate inside the scratch clone. `Adoption/InputsUnpinned`
    stays raised until a `diagnostics.ignored` entry with a `reason` suppresses it, and T1 is never built from
    unconfirmed inputs.
  - **The scratch clone (§4).** `adopt` works in `.stainlex/adopt/<repo-name>/` under where stainlex ran: `git init`,
    one fetch of every ref, no remote, so nothing can push back. It is refused (exit 2) when it already exists or
    when stainlex runs inside the adopted repository. It is kept only when T1 was written; deleting it is the
    rollback before `--push`.
  - **G1 and the fast-forward deviation.** ON-13 item 2 chose the scratch clone and accepted one deviation: `--push`
    writes G1 to `generated` as a fast-forward, as the bot did, and only N1 is proposed as a pull request
    (`stainlex/adopt` into the integrated branch). A PR merge would make G1 a merge commit and break "G1 is a child of
    G0". It is built (task 626) and is controller-accepted under ON-13, pending the user's review: ON-13 was a controller
    decision on the user's overnight delegation, and no user ratification of this item is recorded in the sources read.
  - **G1's trailers.** G1 is one commit whose only parent is G0 and whose tree is T1, titled `chore(internal): adopt
    stainlex generator`, with three trailers: `Stainlex-Generator`, `Stainlex-Spec-Hash` and `Stainlex-Config-Hash`
    (the raw-byte MD5s rung 2 compares). N1, the cherry-pick of G1 onto the integrated branch, keeps that message
    and adds `Stainlex-Generated-Commit: <G1>`.
  - **A run that writes no T1** raises `Adoption/NoRegeneratedTree` (Error) and exits 1, instead of reporting success.

<!-- source: 04-migration/runbook.md -->

## Migration runbook — one customer, export to first release

Stainlex is an open-source SDK generator with the full functionality of Stainless, and it reads an
unchanged `stainless.yml` natively. This runbook is the checklist for moving **one** Stainless customer
onto stainlex, from export to the first stainlex release. Work through it in order. Each step has a
**Verify** check, and a step is done only when its check passes. The reasons behind each step are on the
pages it links to: [overview](overview.md), [compatibility mode](compatibility-mode.md),
[repo adoption](repo-adoption.md), [output parity](output-parity.md) and
[publishing handover](publishing-handover.md).

**Terms used below:**

- **G0** is the last Stainless commit on `generated`.
- **N0** is the integrated tip (`next`) before adoption.
- **S** and **C** are the spec and config that produced G0.

The commands are `stainlex migrate`, `stainlex build`, `stainlex adopt`, `stainlex preview` and
`stainlex release` ([F42](../02-spec/f42-stainlex-cli.md)).

---

### A. Export (while Stainless access lasts)

**1. Export the config.** Export `stainless.yml` with its history (X1), and every Studio branch's config
and spec (X4).
*Verify:* the exported `main` config matches what Studio shows, and the number of exported branches
matches the Studio branch menu.

**2. Export the specs.** For each target's last successful build, export the input spec (X2), the
transformed spec (X3), and the build record: config commit, `generated` SHA, diagnostics (X5).
*Verify:* each recorded `generated` SHA exists in the production repo as the tip of `generated` (G0).

**3. Mirror every staging repo.** Clone each project repo in `stainless-sdks` with `git clone --mirror`
(X6).
*Verify:* each mirror's `generated` and `main`/`next` tips match the Stainless UI. Fetching the mirror
afterwards reports nothing new.

**4. Clear open merge-conflict PRs.** Resolve them in Stainless, or export both conflict branches (X7).
*Verify:* `git cherry next generated` in each production repo lists no commit marked `+`.

**5. Inventory secrets and hosted settings.** Record secret names for every production repo and the API
repo, the npm and PyPI trusted-publisher entries, the release environment, the spec-sync URL, the hosted
MCP URL and the pinned generator version (X9, X11).
*Verify:* every publish workflow in every repo references only secrets and variables on the list.

**6. Fork the docs project.** Fork the Astro repo into the customer's org (X10).
*Verify:* the fork builds locally.

**7. Snapshot the public surface.** Download the last released package artefacts, and save `api.md` and
the test directories at the release tag (X12).
*Verify:* the snapshot's version equals `.release-please-manifest.json` on `main`.

---

### B. Config (no repo is touched)

**8. Run `stainlex migrate`** in the directory holding the exported config and spec.
*Verify:* the report's discovery line names the intended files, and its effective editions match the
editions that Stainless used ([compatibility mode §3](compatibility-mode.md)).

**9. Resolve every Error and Fatal, and settle every undocumented key.**
- **`Config/UndocumentedKey`** (Warning): settle each one with the parity comparison in step 11, then
  either suppress it with a `reason` or report it for ownership.
- **`Config/NotYetHonoured`** (Warning) for a target not yet shipped: that target is skipped. Keep
  publishing its existing Stainless-generated output until its phase ships.

*Verify:* `stainlex migrate` exits 0. Every entry in `diagnostics.ignored` added during migration carries
a `reason`.

---

### C. Dry-run parity (scratch checkout)

**10. Build at the frozen inputs.** Run `stainlex build` with S and C in a scratch clone, for each enabled
target.
*Verify:* the build passes its own format, lint and test stages. `configured_endpoints` equals the value
in G0's `.stats.yml`. Where `.stats.yml` has hashes, the report states which candidate matched
([repo adoption §3](repo-adoption.md)).

**11. Run the three parity checks** against G0 and against the release snapshot: compile the old tests,
diff the surface, and compare wire recordings ([output parity](output-parity.md)).
*Verify:* zero compile failures, zero test failures, no breaking surface item, and equal wire recordings.
Fix failures in the order given in [output parity §7](output-parity.md), then repeat steps 10 and 11.

---

### D. Freeze Stainless and adopt

**12. Release or close the open release PR.** Preferably merge and publish it through the existing
pipeline ([repo adoption §5](repo-adoption.md)).
*Verify:* the registry shows the manifest version, and no release PR older than 60 days remains open.

**13. Freeze Stainless.** Switch off spec sync and the Stainless Action (removing
`stainless-push.yml` / `upload-openapi-spec-action` workflows), then remove the Stainless GitHub App's
access to each SDK repo ([publishing handover §2](publishing-handover.md)). Note the freeze time.
*Verify:* the org's installed apps no longer grant Stainless access to these repos, and no
`stainless-app[bot]` commit appears after the freeze time.

**14. Install the customer's codegen bot.** Create and install a GitHub App owned by the customer, and
store its key as a CI secret.
*Verify:* a token minted in CI can push to a scratch branch and open a draft PR.

**15. Run `stainlex adopt`** on each production repo, at S and C, with the pinned stainlex version.
*Verify:* the adoption report shows:

- every precondition passed;
- the generator drift classified, with **zero public-surface hunks**;
- one adoption commit on `generated` whose parent is G0;
- the integrated branch advanced by exactly the drift.

*Added 2026-11-28:* today the command is `stainlex adopt <repo> --frozen-at <time> --spec <spec> --config <config>`
(`--frozen-at` is an ISO 8601 time such as `2026-11-13T09:00:00Z`; `--spec` and `--config` go together).
The report's **Hosted services** section marks H5 *verified* only when the publish workflow file names under
`.github/workflows/` (`publish-npm.yml`, `publish-pypi.yml`) are the same before and after adoption, and
*failed* when one is renamed or gone. Names for other registries are UNCONFIRMED. H12 is marked *verified* only
when `detect-breaking-changes.yml` is already in the repository; otherwise it stays *manual* (UNCONFIRMED). H1
and H8 to H11 are always *manual*: adopt checks none of them.

*Note (2026-12-04, task 628-W):* the adoption report is wired into the command. `stainlex adopt` runs every
step: it prints the report as Markdown, or with `--format json` as a document with `schemaVersion`
(`stainlex schema --result` publishes its schema). Add `--bot-identity '<name> <email>'` (the codegen bot of
step 14) to commit the adoption commit G1 and integrate the drift; without it the run stops after classifying
the drift. Add `--push` to push G1 to `generated` and N1 to `stainlex/adopt`, and to open the adoption PR on
GitHub at the target's `production_repo`, with the token in `GITHUB_TOKEN` (`GITHUB_API_URL` for another API
host). If the forge fails after the push, or the adoption conflict review of step 16 has merged, run
`stainlex adopt <repo> --resume --push` from the same directory. `stainlex adopt <repo> --rollback` undoes the
adoption (M7 appendix §C). UNCONFIRMED, stainlex's own choices: the three flags' names, GitHub as the only
forge, and reading open release PRs only under `--push`.

**16. Review the adoption conflict PR, if one was opened.** Resolve it once, keeping the customer's
intent.
*Verify:* after the merge, the interdiff between `diff(G0, N0)` and `diff(G1, N1)`, excluding
release-managed paths, is empty apart from the resolved hunks ([repo adoption §4](repo-adoption.md)).

**17. Re-run parity on the adopted repo.** Compare N1 with the release snapshot.
*Verify:* same pass condition as step 11.

---

### E. Publishing handover

**18. Re-check the registry trust.** Confirm each trusted publisher still names this repo, the same
workflow file name, and an environment equal to `codeflow.release_environment`. Confirm each token
secret is still present.
*Verify:* `bin/check-release-environment` passes on a draft release PR.

*Added 2026-11-28:* the adoption report's H5 row covers the workflow file name only. The environment and the
token secrets are not read, so check them by hand as above. Check by hand, too, that the Stainless GitHub App
is gone from the repository's installed apps and from every bypass list (H1): `stainlex adopt` cannot see it.

**19. Replace spec sync with stainlex CI.** Add the stainlex CI action to the API repo for previews and
integration. If the spec lives only at a URL, add a scheduled poll instead
([publishing handover §4](publishing-handover.md)).
*Verify:* a no-op spec PR gets a preview comment with an empty SDK diff and installable artefacts.

**20. Make tests independent of Stainless hosts.** Commit the spec into each SDK repo, and confirm that
`scripts/mock` reads it locally.
*Verify:* `./scripts/test` passes with networking to Stainless hosts blocked.

**21. Move the docs and MCP hosting.** Deploy the forked docs site and move the domain. Deploy the MCP
Docker image or Worker, and announce the new MCP URL.
*Verify:* the docs site's API reference lists every method in `api.md`, and an MCP client completes one
call against the new endpoint.

---

### F. First release and retirement

**22. Pull the current spec.** Only now point stainlex at the customer's latest spec. The resulting
commit on `generated` contains API change only.
*Verify:* the diff from the adoption commit to this commit contains no hunk from the drift class list.

**23. Cut the first stainlex release** with `stainlex release`, by merging the release PR.
*Verify:* the proposed version is a patch or minor above the manifest version; the breaking-change check
on the release PR is green; every registry shows the new version, published by the customer's workflow.

**24. Retire Stainless.**
- Archive and delete `codegen/*`, `integrated/*` and the merge-conflict branches under
  `archive/stainless/…`.
- Delete `STAINLESS_API_KEY` and any Stainless OIDC trust.
- Remove the Stainless App from bypass lists.

*Verify:* a repository-wide search for `stainless-app`, `STAINLESS_API_KEY`, `pkg.stainless.com`,
`stldocs.app`, `stlmcp.com` and `stainless-sdk-openapi-specs` finds only history, `CHANGELOG.md` and
deliberately kept names, such as the `X-Stainless-*` headers ([output parity §1](output-parity.md)).

**25. Close out.** Record the migration report, the adoption reports and the parity results with the
release.
*Verify:* all five success conditions in the [overview](overview.md) hold for every adopted repo.

<!-- source: 04-migration/runscope-mapping.md -->

## Runscope mapping — field by field

This page maps each Runscope (BlazeMeter API Monitoring) field to its [stainlex monitor](../02-spec/f48-stainlex-monitor.md)
equivalent, for `stainlex monitor import runscope`. Every row cites
[raw 10](../99-method/raw/10-monitor-research.md) or says UNCONFIRMED.

**Conversion column.**
- **exact:** converts with no change in behaviour.
- **with changes:** converts, and the report names what differs.
- **manual:** not converted. The report says what to do by hand.

**What the importer does with unsupported items.** It reports them. It never drops one silently
([P1](../01-principles/principles.md) in spirit). `runscope-import-report.md` has three lists: converted,
converted with changes, and needs attention. An item whose field or value is UNCONFIRMED is also listed there, with
the value found. The importer scans every imported literal (script source, request body, query, header and URL values, environment
values) for secret-shaped values: known key names, and token, JWT, high-entropy and `Bearer` shapes. Each match
becomes a `{{env.NAME}}` reference, is listed in the report under "secrets moved to env", and its value is never
written to any file (controller ruling, 2026-12-10). `--dry-run` writes nothing.

**Fixtures.** Rows marked UNCONFIRMED are checked against the synthetic fixtures first and the user's real exports
before the M15 close.

**Dated 2026-12-11: grades follow decision U-5(a).** The Conversion column below keeps the wording of 2026-12-10.
Grades are read by [design decision U-5(a)](../07-implementation/phase-3/m13-monitor-design-v1.md) (section 18): a
syntactic rewrite is exact, so a `property` to a JSONPath, `retry_on_failure` to `retries: 1`, a secret moved to
`{{env.NAME}}`, Basic auth to an `Authorization` header and a script that uses only the shim and the vendored
libraries all count as unchanged. A JSON `body` is exact only when `request.json` sends the same bytes (the body
re-serialises to itself and a content type is already set), otherwise it is with changes. "With changes" in the table
and in the report means a semantic change, such as a 30 s interval rounded up or a default weekly time. The Deno engine
difference is stated once, in the report's engine note, not per script. "Needs attention" is independent of the grade:
it lists every item with an action, such as a moved secret to set or an UNCONFIRMED name to confirm.

**Dated 2026-12-12: names confirmed by a real export.** A real Runscope export of 33 tests in two bucket files,
exported 2019-12-05 (`exported_at` 1575567199), from [github.com/alapanme/Runscope-Test-Export](https://github.com/alapanme/Runscope-Test-Export)
(no licence, so its files are read as evidence only and never copied into this repository), confirms these export
names: the comparisons `equal`, `equal_number`, `not_equal`, `contains`, `is_a_number`, `is_less_than` and `empty`;
the assertion sources `response_status`, `response_json`, `response_text` and `response_time`; Basic auth as
`{auth_type: "basic", username, password}`; and the subtest step keys `test_uuid`, `bucket_key`, `environment_uuid`,
`use_parent_environment` and `params`. It also shows `version` as the string `"1.0"`, `description` and
`trigger_token` as `null`, `assertions[].value` as `null` for `is_a_number` and `empty`, and `scripts` and
`before_scripts` entries as plain strings. Request steps also carry `auth.username` and `auth.password`, copies of
`auth`'s keys, which the importer accepts and does not read. 31 further public exports from 17 sources (fetched 2026-12-12; among them
the Okta SCIM suites in `okta/okta-developer-docs` and `oktadev/okta-scim-beta`, the `RapidSoftwareSolutions`
Marketplace packages, `postmanlabs/runscope-to-postman` and public gists; read as evidence, none copied here) add `not_empty`
(134 uses, `value: null`, mapped to `notEmpty`) and `has_value` (37 uses) to the confirmed comparisons, header values
written as a plain string as well as an array, a variable `name` of `null`, and `null` for `multipart_form`.
They also showed the secret scan moving benign values: JIRA body keys such as `propertyKey` and `fieldKey`, camel-case
URL path segments, image URLs and `{{random_int(1,20)}}`. The maintainer ruled (fix round 4, 2026-12-12) to keep
base detection for names: every name with `auth`, `token`, `secret`, `password`, `key`, `cookie`, `session` or
`signature` in it (and, from fix round 5, `pwd`, `passwd`, `passphrase` or `credential`) is secret whatever its value, so `propertyKey: comment-prop` and `merchantKey: abcdefgh` move too: a
false positive costs one environment variable, a miss leaks a secret. The entropy test (20 or more characters, no
whitespace, 4 bits per character) skips only URLs, whose query values are judged by parameter name, camel-case words
and whole template-function calls, so path segments, image URLs and `{{random_int(1,20)}}` stay. The gate spec plants these shapes and asserts none is written (F48 acceptance 7). Runscope's built-in template functions, of which only `random_int` is seen
(`{{random_int(1,20)}}`, `{{random_int(2,6)}}`), have no stainlex equivalent: check-file templates read only
`{{name}}` and `{{env.NAME}}`. The importer lists each call under "Needs attention" and grades the step manual (fix round 1: it
would send the call as text), saying to compute the value in a before script instead. The BlazeMeter test-detail spec
(<https://help.blazemeter.com/apidocs/api-monitoring/tests_test_detail.htm>, retrieved 2026-12-12) agrees that
`version` is `"1.0"`, `description` may be `null` and `exported_at` is in epoch seconds. Where
[raw 10](../99-method/raw/10-monitor-research.md) lists any of these names as UNCONFIRMED, this evidence supersedes
those rows; raw 10 itself is not edited. Every other UNCONFIRMED name below stays UNCONFIRMED. Which id `test_uuid` holds: in the
real export all 23 subtests name one test, `7df1d82b-…`, that is in neither file, so no `trigger_url` uuid of the
33 tests matches; the BlazeMeter test-detail spec shows a run's `test_uuid` equal to the test's `id` and different
from the uuid in its `trigger_url`. An export carries no `id`, so the importer matches `test_uuid` against both a
test's `id` (API pulls) and its `trigger_url` uuid; which one exports use stays UNCONFIRMED. Real exports write
`empty` and `not_empty`, where the synthetic fixtures guessed `is_empty` and `is_not_empty`; the importer reads both.

### 1. Steps

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `step_type: request` | `request` step | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `step_type: pause` | `pause` step. Runscope's limit is 1–180 s (guide) or 1–120 s (API reference), a conflict. A pause in range is the same wait (graded exact, 2026-12-12) | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `step_type: condition` | No equivalent in phase 1 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `step_type: subtest` | A `use: <check>` step (2026-12-12, the maintainer's ruling): the test's steps run inline in the caller's environment and variables. The target is the imported test whose `id` or `trigger_url` uuid is `test_uuid`; otherwise a stub check `runscope-test-<uuid>` is written, the subtest is graded manual (fix round 2: the check cannot run until the target is imported), and it is listed under "Subtest targets to import" with the fix (fix round 5): import the target test, then point each `use:` at the imported check's name, or replace the stub file with the imported check and set its `name:` to the stub's name (`use` finds a check by its `name:` field, not its file name). Importing the target in the same run or exporting the whole bucket may link it automatically, but the `test_uuid` to `id` or trigger-uuid match that relies on is UNCONFIRMED. The stub fails when run, at a step labelled `<stub> is a placeholder: import that test`. `result equal pass` and a `variables.<name>` read under the same name are kept; one read under another name becomes the `use` step's `variables` (`userEmail: "{{emailFromResponse}}"`, fix round 1), so the check runs unedited; another assertion is dropped with changes; `params`, scripts, another environment (`use_parent_environment: false`; with `true` the `environment_uuid` is read as not used, a reading of the field's name that is UNCONFIRMED, so a non-empty one is listed under "Needs attention" with the value found, graded exact, and an empty one is silent: fix rounds 4 and 5) or another variable shape are manual | with changes | [§1.2](../99-method/raw/10-monitor-research.md), real export |
| Conditional loop (at most 100 iterations or 11 minutes) | No equivalent in phase 1 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Ghost Inspector step | Not supported. It needs a connected account | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Newer steps: MCP, WebSocket, cURL, incoming request | Not supported in phase 1. A cURL step may be convertible to `request`; UNCONFIRMED | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `method`, `url` | `request.method`, `request.url` | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `headers` | `request.headers`. A value written as one string, not an array (seen in real exports), is read as one value | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `body` | `request.json` when the body parses as JSON, else `request.text` (the check file has no `body` key) | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `form`, `multipart_form` | `request` form and multipart bodies. File upload content is UNCONFIRMED | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `args` | `request.query`. The meaning of `args` is UNCONFIRMED | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `auth` | See section 7 | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `note` | A comment on the step | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `fragment`, `skipped` | UNCONFIRMED: the meaning is not documented in raw 10. Reported | manual | [§1.4](../99-method/raw/10-monitor-research.md) |

### 2. Assertion sources

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `response_status` (status code) | `status` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `response_json` (JSON body) | `json` with a JSONPath | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `response_time` | `responseTime` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Header | `header` | UNCONFIRMED enum name; maps by documented source name (`response_headers` is seen only in a converter's test fixture and a hand-written file; fix round 3) | [§1.2](../99-method/raw/10-monitor-research.md) |
| Text body | `text` | exact (`response_text`, confirmed 2026-12-12) | [§1.2](../99-method/raw/10-monitor-research.md), real export |
| Response size | `responseSize` | UNCONFIRMED enum name; maps by documented source name (`response_size` is seen only in a converter's test fixture; fix round 3) | [§1.2](../99-method/raw/10-monitor-research.md) |
| XML body | Reported unless M13 adds an XML source | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Any source name not listed above | Reported with the value found | manual | UNCONFIRMED |

`response_status`, `response_json` and `response_time` are confirmed as export enum names
([§1.2](../99-method/raw/10-monitor-research.md)), and `response_text` by real exports (dated note above).
`response_headers` and `response_size` appear only in `postmanlabs/runscope-to-postman` `test/runscope2.json`, a
converter's test fixture, and `response_headers` also in the hand-written `benjithompson/drivelink-demo`; under the
fix round 3 ruling (2026-12-12) that is not real-export evidence, so they stay UNCONFIRMED and flagged, though still
mapped. The XML source `response_xml` stays reported.

### 3. Comparison operators

The documented operators are in [§1.2](../99-method/raw/10-monitor-research.md). `equal`, `equal_number` and
`is_less_than_or_equal` are confirmed as export names by raw 10, and `not_equal`, `contains`, `is_a_number`,
`is_less_than`, `empty`, `not_empty` and `has_value` by real exports (dated note above). `does_not_contain`, `has_key`,
`is_greater_than` and `is_greater_than_or_equal` appear only in `postmanlabs/runscope-to-postman` `test/runscope2.json`,
a converter's test fixture; under the fix round 3 ruling (2026-12-12) they stay UNCONFIRMED, still mapped and flagged.
The other names are UNCONFIRMED too, so the importer
matches them by the documented operator and reports any name it does not recognise.

| Runscope operator | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| equals (`equal`) | `equals` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| equals (number) (`equal_number`) | `equals` on a number. A value that is one template (`"{{numberOfCardsExpected}}"`, seen in real exports) is kept, with changes: `equals` compares a JSON number in the response with a text value as numbers (fix round 3), but a JSON string or a header compares as text, where Runscope's `equal_number` may compare numbers (fix round 5). A string value counts as a number only by the runner's decimal rule, so `0x10` stays text | exact; a templated value with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| less than or equal (`is_less_than_or_equal`) | `lessThanOrEqual` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| not equals | `notEquals` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| empty, not empty | `empty`, `notEmpty` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| contains, not contains | `contains`, `notContains` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| has key, has value | `hasKey`, `hasValue` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| is null | `isNull` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| is a number | `isNumber` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| less than | `lessThan` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| greater than, greater than or equal | `greaterThan`, `greaterThanOrEqual` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Runscope has no schema check on a spec | `matchesSchema` (new in stainlex; nothing to import) | n/a | [§2](../99-method/raw/10-monitor-research.md) |

### 4. Extraction

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `variables[].source: response_json` | Extraction from a JSONPath | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Text body extraction, `response_text` (fix round 2, 2026-12-12; gist heitortsergent/d07b5ad3) | `from: text`, the whole body as text, a new extraction source | exact | real export |
| `variables[].property` | The JSONPath, header name or similar | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `variables[].name` | The variable name, used as `{{name}}`. A `null` or empty name (seen in real exports) is left out with changes: nothing could read it, so the check runs as before | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Other extraction sources (header, status) | Extraction from a header or the status. Enum names UNCONFIRMED | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `{{var}}` references | `{{var}}` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |

### 5. Environment fields

The full shape of an environment export is UNCONFIRMED: the example export has no environments
([§1.4](../99-method/raw/10-monitor-research.md)). The fields below come from the test detail API
([§1.2](../99-method/raw/10-monitor-research.md)). The bucket pull path reads environments through the API.

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Shared (bucket) and test-specific environments | Environments in the monitor config | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `parent_environment_id` | The shared environment is merged into the test one | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `initial_variables` | `environment` variables. A secret-shaped value becomes `{{env.NAME}}`, as in every other imported literal | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `retry_on_failure` | `retries` | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `stop_on_failure` | UNCONFIRMED behaviour. Reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `verify_ssl` | A per-check TLS option, if M13 adds one. Otherwise reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `preserve_cookies` | Reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `client_certificate` | Reported. The certificate is a secret and is never written | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `headers` | Environment-level request headers | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `auth` | See section 7 | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `regions`, `remote_agents` | See section 8 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `emails`, `webhooks`, `integrations` | See section 9 | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |

### 6. Scripts and libraries

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `scripts[].value` (step scripts) | Run in the Deno sandbox behind the Runscope shim | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `before_scripts` | Run before the request in the sandbox | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `script`, `pre_request_scripts`, `post_response_scripts` (environment and test level) | Run in the sandbox. Exact ordering is UNCONFIRMED | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `script_library` and uploaded custom libraries | Reported. The importer cannot fetch uploaded code it was not given | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Underscore 1.13.6, Chai 4.3.8, Chai JSON-Schema, chai-fuzzy, Moment 2.29.4, CryptoJS 3.1.2, json2.js, marknote | Vendored in the sandbox where the licence allows. Any not vendored is reported | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Engine "V8-compatible 3.28" | Deno. Language features differ, so a script may behave differently. Reported per script | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |

### 7. Auth

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Basic auth | A request header built from `{{env.NAME}}` values. Dated 2026-12-12: when the username or password holds a `{{…}}` template (a real export's `{{userEmail}}`), the step gets `request.basicAuth` with the templates, and the header is built at run time; literal credentials stay one `{{env.NAME}}` header, never written | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| OAuth 2.0 | Reported in phase 1. The token is fetched by an earlier `request` step and extracted | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| OAuth 1.0 | Not supported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Client certificates | Not supported in phase 1 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Runscope API token (for `import runscope` pull) | `{{env.NAME}}`; read-only; never stored. The header form `Authorization: Bearer` is UNCONFIRMED | n/a | [§1.4](../99-method/raw/10-monitor-research.md) |

Credentials the importer finds in a file are never copied. They become `{{env.NAME}}` references and are listed in
the report.

### 8. Schedules and regions

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Interval schedules, 30 s to 1 day | `schedule.every`. The preset list is UNCONFIRMED. An interval under 1 minute needs a daemon that supports it, or is reported | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Weekly and monthly schedules | Converted to cron | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Cron schedule (UTC) | `schedule.cron` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Schedule tied to an environment | The check's `environment` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `schedule_uuid` | Not kept | n/a | [§1.2](../99-method/raw/10-monitor-research.md) |
| 19 cloud regions | One location: where the check runs. Multi-region is a later phase | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `remote_agents` (Radar Agents) | The daemon, run in the same network | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Pause per shared environment | Not converted. Reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |

### 9. Notifications and integrations

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Slack integration (per test or per bucket) | The check's Slack route, pointed at the user's webhook in `{{env.NAME}}`. Runscope's own message content is UNCONFIRMED | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: all runs | `notify: every-run` | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: all failures | `notify: failures` | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: N consecutive failures at one location | Reported. Failure thresholds are a later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: back to passing | The "recovered" Slack message | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| `emails{notify_on, notify_threshold, notify_all}` | Reported. Email is a later phase | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Webhooks, advanced webhooks | Reported. Webhooks are a later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| PagerDuty, VictorOps, OpsGenie, ServiceNow | Reported. A later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Microsoft Teams (Preview) | Reported. A later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Grove, Zapier | Reported | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Datadog, Splunk On-Call (historical) | Reported | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| HipChat, New Relic, Jira | UNCONFIRMED whether they still exist. Reported if found | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Bucket-level pause that mutes all channels | Not converted | manual | [§1.3](../99-method/raw/10-monitor-research.md) |

### 10. Test-level fields

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `name` | The check `name` | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `description` | A comment on the check | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `version`, `exported_at` | Recorded in the report only | n/a | [§1.4](../99-method/raw/10-monitor-research.md) |
| `trigger_url` | Not kept. `monitor run` replaces it | n/a | [§1.4](../99-method/raw/10-monitor-research.md) |
| `steps[]` | `steps` | see section 1 | [§1.4](../99-method/raw/10-monitor-research.md) |
| Bucket | A folder of check files under `monitors/` | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Per-request timeout | `timeoutMs` per step. Runscope's value is UNCONFIRMED | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| History retention, shareable result URLs | Not converted. UNCONFIRMED in Runscope | n/a | [§1.2](../99-method/raw/10-monitor-research.md) |
| Import formats other than native (Swagger, OpenAPI, Postman, HAR, VCR, AWS API Gateway) | Not read. Postman import is a later phase | manual | [§1.4](../99-method/raw/10-monitor-research.md) |

---

**See also:** [F48 — stainlex monitor](../02-spec/f48-stainlex-monitor.md) · [Migration overview](index.md)

<!-- source: 04-migration/runscope-migration-guide.md -->

## Migrate from Runscope in 10 minutes

This page takes a Runscope (BlazeMeter API Monitoring) bucket to a stainlex monitor that posts to Slack. It is
[F48](../02-spec/f48-stainlex-monitor.md) acceptance 2: from an export file to the first Slack message in under ten
minutes. It needs Node 24 or later (the repository's requirement), a Slack incoming webhook URL, and a Git
repository on GitHub or GitLab for the schedule. Every command below is checked against the real CLI. For depth, see the
[agent guide](../../docs/agents/monitor.md); for what each Runscope field becomes, see the
[mapping](runscope-mapping.md).

**Install.** Publishing is not approved yet, so the first line works only once a release exists (replace `<version>`).
Until then, run stainlex from a checkout of its repository. Everywhere below, `stainlex` means either; from a checkout,
read it as `node apps/cli/dist/main.js`.

```sh
npx --yes @stainlex/cli@<version> --version
```

```sh
pnpm install
pnpm build
node apps/cli/dist/main.js --version
```

### 1. Export the bucket from Runscope (about 2 minutes)

In Runscope, open a test and use its export action to download the test as a JSON file. Do this for each test you want
to keep, and put the files in one folder, for example `export/`. Runscope's help describes exports in
[import and export](https://help.blazemeter.com/docs/guide/api-monitoring-importing-exporting-tests.html), cited in
[raw 10](../99-method/raw/10-monitor-research.md), section 1.4.

- A test export holds `name`, `steps[]` (with their assertions, variables and scripts) and no environments. How to
  export an environment is **UNCONFIRMED**: raw 10 found no documented export shape for one. Export each environment
  the same way if Runscope offers it, and see the note in step 4 if it does not.
- The menu names and where the export action sits in Runscope's screens are **UNCONFIRMED**: raw 10 cites the help page
  only, not the screens.

*Alternative, UNCONFIRMED.* The importer can pull a bucket through the Runscope API instead of reading files:

```sh
stainlex monitor import runscope --bucket abcd1234 --token-env RUNSCOPE_ACCESS_TOKEN --dry-run
```

It reads the token from the variable you name and needs it exported first. The API routes it calls are UNCONFIRMED
(raw 10 section 1.4 lists the routes it found), so treat this as a shortcut to try, not the supported path.

### 2. Import the export (1 minute)

Look first. `--dry-run` lists the files that would be written and writes none:

```sh
stainlex monitor import runscope export/*.json --dry-run
```

Then import for real:

```sh
stainlex monitor import runscope export/*.json --out monitors
```

You see one `Wrote ...` line per file: a `<name>.monitor.yml` for each test, `monitors/environments.yml`, and
`monitors/runscope-import-report.md`, all directly under `monitors/`.

The import never overwrites a file (`Monitor/ImportTargetExists`): pass another `--out` or remove the old file on
purpose.

### 3. Read the report (2 minutes)

Open `monitors/runscope-import-report.md`. Read it top to bottom; it is short.

- **The table** has one row per test: its steps, how many converted, how many converted with changes, how many are
  manual, and the percentage that came across unchanged.
- **Converted** is a rewrite with no change in behaviour: `equal` becomes `equals`, a `property` becomes a JSON path, a
  secret becomes an `{{env.NAME}}` reference.
- **Converted with changes** is converted, but something differs: a 30 second interval rounded up, a default start time,
  a name stainlex could not confirm. Read each line.
- **Needs attention** lists every item with something for you to do, whatever its grade. This is your to-do list:
  moved secrets to set, retry settings to check, anything UNCONFIRMED to compare with Runscope.
- **The Manual column** counts steps stainlex did not convert (OAuth, client certificates, webhooks, unsupported
  integrations). The report says what to do by hand for each. Nothing is dropped silently.
- **Secrets moved to env** names each variable and where it came from. Names only, never values.
- **Values kept as plain text** lists values that stayed in the files, such as each environment's `baseUrl`. Check
  that none is a secret.
- **The engine note**: scripts run in Deno behind a Runscope-compatible shim, not on Runscope's own engine, so a script
  can behave differently. Run your script checks and compare.

The report's grading rules are in the [mapping](runscope-mapping.md) (the dated U-5 note).

### 4. Set the environment variables (2 minutes)

The report's "Needs attention" and "Secrets moved to env" sections name every variable the checks read. Export each
one in your shell. Stainlex writes no secret value to a file, so you supply them:

```sh
export RUNSCOPE_API_KEY=<your key>
export RUNSCOPE_MERCHANT_TOKEN=<your token>
```

- **Secrets** that were stored in Runscope variables are now `{{env.RUNSCOPE_<NAME>}}` references.
- **Basic auth** becomes an `Authorization: Basic {{env.NAME}}` header. Set that one variable to the base64 of
  `username:password`, for example `export RUNSCOPE_<OWNER>_BASIC_AUTH=$(printf 'user:pass' | base64)`. The report
  gives the exact name.
- **The Slack webhook.** If Runscope had a Slack integration, each check already has a `slack` route reading
  `{{env.RUNSCOPE_SLACK_WEBHOOK}}` (or one variable per channel when the bucket had several). Export your webhook URL
  there. The URL is a secret: it lives only in the environment, never in a file.

  ```sh
  export RUNSCOPE_SLACK_WEBHOOK=<your Slack webhook URL>
  ```

  If a check has no `slack` route, add this to it (and export `SLACK_WEBHOOK_URL`):

  ```yaml
  slack:
    webhook: "{{env.SLACK_WEBHOOK_URL}}"
  ```

- **No environment export?** Add the environments you need to `monitors/environments.yml` by hand, as described in the
  [agent guide](../../docs/agents/monitor.md) section 3.

### 5. Run it locally (1 minute)

```sh
stainlex monitor run --format pretty --no-notify
```

You see one line per check, `PASS name (ms)` or `FAIL name (ms)`, the failed step and why under each failure, and a
last line such as `4 of 4 checks passed, 0 failed, 0 skipped; Slack: 0 sent, 0 failed`. The exit code is 0 only when
everything passed. A `SKIP` names the `Monitor/*` code behind it: usually a variable you have not exported
(`Monitor/EnvironmentVariableMissing`). Fix what a failure points at, then run again. The run also writes
`.stainlex/monitor-report.html`, a self-contained page you can open in a browser. If something fails you do not
understand, see "Debug with explain" in the [agent guide](../../docs/agents/monitor.md).

To see Slack work now, drop `--no-notify` and set `notify: every-run` on one check (the default posts only on a
failure); remove the line afterwards:

```sh
stainlex monitor run catalogue
```

### 6. Run it in CI (2 minutes)

```sh
stainlex monitor init --ci github
```

This writes `.github/workflows/stainlex-monitor.yml` and never overwrites a file (`Monitor/InitTargetExists`). For
GitLab use `stainlex monitor init --ci gitlab`, which writes a job to paste into `.gitlab-ci.yml` (and see the
[agent guide](../../docs/agents/monitor.md) section 7 for the pipeline schedule it also needs). The workflow runs every
five minutes, runs the checks that are due, keeps its state in the CI cache and uploads the HTML report as an artifact.
It uses the install line from the top of this page, so it needs a published release: until then, edit its `run:` line
to install from a checkout.

**Scripts need Deno.** Imported scripts run in Deno, which stainlex never downloads at run time. Run `pnpm seed:deno`
in a stainlex checkout, then set `STAINLEX_TOOLCHAIN_DENO` to the Deno it seeded and `STAINLEX_DENO_DIR` to the
absolute path of its `.cache/deno-dir`, both locally and in CI; the generated workflow has a commented block for them.
Without them every scripted step fails as `script`.

Then give the workflow your secrets:

1. Add every variable from step 4 as a repository secret under the same name (on GitHub: Settings, Secrets and
   variables, Actions).
2. Nothing more to wire: the generated workflow already passes each variable the checks and `monitors/environments.yml`
   use to the run step from `secrets` (an `env:` block, sorted). On GitLab it lists them in a comment; define them as
   CI/CD variables.
3. Commit `monitors/` and the workflow, and push. Start it from the Actions tab (it can run on demand) or wait for the
   schedule.

A check scheduled more often than every 5 minutes raises `Monitor/ScheduleBelowRunnerMinimum`: CI cannot run that
fast. If the scheduler ever stops, nothing runs and nothing is sent; stainlex cannot alert on its own silence.

#### Or run it off your production cloud

If production and the monitor share one cloud account, an outage there silences both. stainlex can run the same checks
on AWS Lambda, Cloudflare Workers or GCP Cloud Run instead of CI. It writes the files; you run every deploy command
yourself (stainlex never deploys, hosts or phones home):

```sh
stainlex monitor bundle --target cloudflare-workers
stainlex monitor init --target cloudflare-workers
```

Use `aws-lambda` for Lambda; Cloud Run needs `monitor init --target gcp-cloud-run` and no bundle. **Imported Runscope
scripts need Deno, which Workers do not support**: `monitor bundle --target cloudflare-workers` refuses them
(`Monitor/BundleScriptUnsupported`), so use Lambda or Cloud Run for those. Every runner fires once a minute and takes
the same `{{env.NAME}}` secrets. Costs, limits and the commands per provider are in
[Run your monitor off your production cloud](../../docs/agents/monitor-off-production-cloud.md); a short form is in the
[agent guide](../../docs/agents/monitor.md) section 7.

### 7. The first Slack message

By default stainlex posts when a check fails, and again when it recovers. Run the workflow with a check that
fails or has `notify: every-run`, and one message arrives in the channel of your webhook. It has:

- A top line, `Monitor run completed.`, with a **View full run** link and an **Edit check** link. View full run opens
  the CI run, where the HTML report is attached as the `stainlex-monitor-report` artifact. Run by the daemon or from
  your shell, the card names the report's saved path instead of linking.
- One card per check, failed ones first (at most 5, then "and N more"). The bar is **red** for a failed check and
  **green** for a passed or recovered one.
- Each card's title is the run label and the check name. Its fields are Status (Passed, Failed, or Recovered after k
  failed runs), Requests executed, Environment, Assertions passed, Runner (GitHub Actions, GitLab CI or the daemon's
  host), Scripts passed, Total response time and Schema checks.
- A failed card adds what failed: the step and its attempt, up to 5 failed assertions with expected and actual, the
  response status and time, and an excerpt of the body (500 characters at most).

Secrets never appear in the message: a resolved environment value is replaced by its `{{env.NAME}}` name, and the
webhook URL is never printed. That is the migration done. Take `notify: every-run` back out when you have seen the
card.

### If it does not work

| You see | Cause | Fix |
|---|---|---|
| `Monitor/EnvironmentVariableMissing` | A `{{env.NAME}}` is not set. | Export it, or add the CI secret under the same name. |
| `Monitor/SlackWebhookMissing` | `slack.webhook` is not exactly `"{{env.NAME}}"`. | Write it that way. |
| `Monitor/ImportFileInvalid` | A file is not a Runscope export. | Export it again. |
| Nothing posted | A passing check with `notify: failures` posts nothing. | Set `notify: every-run` for the first test. |

