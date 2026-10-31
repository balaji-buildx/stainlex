---
id: F5
title: OpenAPI transforms
status: specified
area: core
phase: 1
depends_on: [F1, F4]
stainless_keys: [openapi.transforms, openapi, "openapi.transforms[].command", "openapi.transforms[].reason", "openapi.transforms[].args", "openapi.transforms[].args.target", "openapi.transforms[].args.target[].matches_schema", "openapi.transforms[].args.target[].ignore", "openapi.transforms[].args.value", "openapi.transforms[].args.template", "openapi.transforms[].args.keys", "openapi.transforms[].args.from", "openapi.transforms[].args.to", openapi.transformations]
---

# F5 — OpenAPI transforms

**Area: core · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. A **transform** is an ordered edit to the OpenAPI spec, declared in `openapi.transforms`. It
lets an SDK owner fix or reshape a spec they cannot change at the source. For example, they can hide an
internal field, rename a property, or add a missing `discriminator`. Transforms run after
[ingestion (F1)](f01-openapi-ingestion.md) and before [normalisation (F7)](f07-models-and-naming.md), so
every later stage sees only the transformed spec.

**Must do**
- **Run every entry in declared order.**
  - Each entry is `{command, reason, args}`.
  - Every entry sees the output of the previous one.
  - All values are deep-cloned, so no two nodes share identity after a transform.
- **Support exactly the six Stainless commands, with their arguments:**

| Command | Args | Semantics |
|---|---|---|
| `update` | `target`, `value`, optional `template` | Replace the value at existing paths. With `template: true`, `value` is a string containing `{{value}}`, which is substituted with each target's current string value. Fails if a path does not exist |
| `append` | `target`, `value` | Push items onto arrays, or add properties to objects. Fails if an added object property already exists, in which case use `merge` instead |
| `merge` | `target`, `value` (object) | Deep-merge into each target object. Existing properties are overwritten and nested objects are merged recursively |
| `remove` | `target`, optional `keys` | Delete the matched nodes, or only the listed keys of matched objects. Array items are removed in descending index order |
| `copy` | `from`, `to` (string or list) | `from` must match exactly one node. A destination is created if its parent exists. Cannot create array indices |
| `move` | `from`, `to` | `from` must match exactly one node. If both are under the same parent, the key is renamed. Otherwise the node is copied and the source removed |

- **Targets are JSONPath-Plus expressions.**
  - A target can be one string or a list.
  - Supported syntax: bracket keys (`$.paths["/users/{id}"].get`), wildcards, recursive descent (`..`),
    indices and filters (`[?(@.in == "query")]`).
  - The JSONPath dialect must match JSONPath-Plus semantics exactly, because existing configs were
    written against it.
- **Schema matching.**
  - An `update` target may be `{matches_schema: <path>, ignore: <path>}`.
  - It selects every schema that deep-equals the schema at `matches_schema`, excluding the `ignore`
    path.
- **Fail loudly (P6).**
  - A transform that cannot apply is `Transform/Failed` (Error) and stops the transform stage.
  - The diagnostic names the entry's index, its `reason`, the config line, and the specific failure:
    - no node matched
    - the property already exists
    - the target is not an object
    - an array index cannot be created
    - the document root cannot be updated
- **Report useless transforms.** An entry whose application leaves the document unchanged is
  `Transform/Useless` (Note), so dead transforms are found after the upstream spec is fixed.
- **Keep provenance.**
  - Every node a transform writes records the transform's config location as its origin.
  - A diagnostic about that node can then point at the config line that introduced it, as well as the
    spec.
- **Expose the transformed spec.**
  - `stainlex spec --transformed` writes it out.
  - The [OpenAPI target (F32)](f32-openapi-target.md) publishes it as `openapi.with-transforms.yml`.
  - The language server shows it live ([F44](f44-language-server.md)).
- **Be deterministic (P3).** No transform reads the clock, the environment or the network.

**Stainless behaviour honoured**
- The command set, argument names, `template`/`{{value}}`, `matches_schema`/`ignore`, the deep-clone
  rule, the failure cases and the JSONPath-Plus dialect all follow S12.
- The config reference shows entries without `command`, but the transforms reference includes it
  ([raw 01 §2](../99-method/raw/01-config-schema.md)). Stainlex requires `command`.
  - An entry without `command` is an Error that suggests the inferred command, but only when exactly one
    command fits its `args`.
  - Whether Stainless inferred the command is UNCONFIRMED.
- `Transform/Failed` (Error) and `Transform/Useless` (Note) (S9).
- Reference: [config reference](../03-stainless-reference/config-reference.md),
  [diagnostics catalogue](../03-stainless-reference/diagnostics-catalogue.md).

**Beyond Stainless**
- Per-node provenance from config to spec.
- The CLI flag that exports the transformed spec, without needing a hosted "live transformed spec" view.

**Out of scope**
- Any command beyond the six.
- Scripting, loops and conditionals.
- Changing the input file on disk. Transforms only ever change the in-memory document.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S12: https://www.stainless.com/docs/openapi/transforms/reference/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.

**Acceptance**
1. `{command: remove, reason: hide internal, args: {target: "$.components.schemas.Account.properties.internal"}}`
   removes the property from every generated SDK type.
2. `update` with `template: true` and `value: "Acme {{value}}"` rewrites every matched `description`.
3. `append` adding an existing property fails with `Transform/Failed`, pointing at the entry's config line
   and suggesting `merge`.
4. A `remove` whose target no longer exists after an upstream fix raises `Transform/Useless`, not an
   Error.
5. Every worked example on the Stainless transforms reference (S12), rebuilt as a fixture, produces the
   result the reference describes.

**Open item (from M1a task 4):** real configs use transform commands the reference does not list: `extractToRefs`
(scaleapi/scale-agentex `stainless/stainless.yml`), `mergeObject` and `guessDiscriminantUnions` (Stainless's
docs-platform `sample-configs/stainless-v0/stainless.yml`). The config schema accepts any command name, so F5 decides
whether each is honoured or reported (UNCONFIRMED, D38).

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F4](f04-diagnostics.md)
**Applies:** [P3, P6](../01-principles/principles.md) · **Catalogue:** [all features](index.md)
