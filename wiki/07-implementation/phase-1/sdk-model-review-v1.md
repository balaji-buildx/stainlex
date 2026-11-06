---
title: ISdkModel review (v1) — the SDK model at the end of M1a
version: 1
status: awaiting review 2026-11-02
milestone: M1a
---

# `ISdkModel` review (v1)

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Its SDK model, `ISdkModel`, is the only input a target writer reads
([architecture v2](../architecture-v2.md)). The [phase 1 plan](../phase-1-plan-v1.md) §9 names "the SDK
model shape is wrong, found only when the second target arrives" as a risk, and plans a design review of
`ISdkModel` at the end of M1. The [M1 design](m1-design-v1.md) §11 holds that review at the end of M1a,
before M1b builds on the model. This page is that review's input. It is written for one pass:

1. [every field](#1-every-field), with the key or extension it comes from and who reads it;
2. [open questions](#2-open-questions) about the model's shape, each with a recommendation;
3. [every name to confirm](m1a-names-to-confirm-v1.md) from the M1a model plan, grouped by task, on a
   page of its own.

Rulings M*n* are in `.superpowers/sdd/m1a-model-plan-v1/progress.md`, and "task *N*" is that plan's
task report in the same folder. The source is `packages/sdk-model/src/interfaces/`, as of commit
`c19e42d` on branch `m1-pipeline`.

---

## 1. Every field

**Consumer** says who reads the field today:
- **TS**: the TypeScript writer reads it to write output (`packages/targets/typescript`), or the
  artefacts (`.stats.yml`, README) do.
- **TS refuses → owner**: the writer reads it only to refuse what it cannot write yet, with
  `Unsupported/NotYetWritten` naming the owner (M1b unless stated). Nothing is dropped.
- **M1b / M2**: nothing reads it yet; the named owner will. The writer cannot meet the field's value
  in a way that changes output, so nothing is dropped.
- **Model-only (D31)**: carried for Go, Terraform, docs or code samples, proven at the SDK-model level
  ([D31](../../06-decisions/decision-log-phase-1.md)) and re-checked when those targets ship.

Every collection is an ordered array, so two builds are deep-equal (P3). The one map is raw JSON:
`IReadmeExampleModel.params` (`IJsonObject`), whose keys keep the config's order. Type names are
PascalCase in the model; resource, method, option and parameter names keep their config or wire
spelling for each writer to case.

### `ISdkModel`

| Field | Source key or extension | Consumer |
|---|---|---|
| `client: IClientModel` | `organization`, `environments`, `client_settings`, `resources.$client` | TS |
| `resources: IResourceModel[]` | `resources.*` (not `$client`, `$shared`), config order | TS |
| `models: IModelDefinition[]` | `resources.*.models.*` (incl. `$shared`), then schemas with `x-stainless-model` | TS |
| `casing: ICasingModel` | `custom_casings`, the default initialisms | TS (through `ModelNamingService`) |
| `packageConstants: IPackageConstantModel[]` | `constants.package` | TS (`src/index.ts`) |
| `configuredEndpointCount: number` | bound endpoints (F6) | TS (`.stats.yml`) |
| `specHash: string` | MD5 of the spec's raw bytes (D24) | TS (`.stats.yml`) |
| `configHash: string` | MD5 of the config's raw bytes (D24) | TS (`.stats.yml`) |
| `targetPackages: ITargetPackageModel[]` | `targets.<target>.package_name` | TS (package files, test imports) |
| `docsUrl: string \| null` | `organization.docs` | TS (README) |
| `readmeExamples: IReadmeExampleModel[]` | `readme.example_requests` | TS (README) |

### Client

**`IClientModel`**

| Field | Source key or extension | Consumer |
|---|---|---|
| `className` | `organization.name`, PascalCased with the casing | TS |
| `environmentVariablePrefix` | `organization.name`, upper snake case | TS |
| `options: IClientOptionModel[]` | `client_settings.opts.*` | TS |
| `securitySchemes: ISecuritySchemeModel[]` | `components.securitySchemes` named by `opts.*.auth.security_scheme` | TS; TS refuses → F11 for all but one bearer scheme |
| `environments: IEnvironmentModel[]` | `environments` | TS |
| `retryPolicy: IRetryPolicyModel` | F12's defaults; no key read yet | TS |
| `timeoutMs` | F12's default; no key read yet | TS |
| `methods: IMethodModel[]` | `resources.$client.methods` | TS |

**`IClientOptionModel`**: `name` (`opts` key), `type` (`opts.*.type`), `environmentVariable`
(`opts.*.read_env`), `securitySchemeName` (`opts.*.auth.security_scheme`), `isRequired` (always `true`
today) — all TS.

**`ISecuritySchemeModel`**

| Field | Source key or extension | Consumer |
|---|---|---|
| `name` | `components.securitySchemes` key | TS |
| `specPointer` | its pointer, for findings | TS (locates refusals) |
| `kind: SecuritySchemeKind` | `type`, `scheme` | TS; TS refuses → F11 for all but `bearer` |
| `apiKeyName`, `apiKeyLocation` | `name`, `in` of an `apiKey` scheme | M1b (F11) |
| `authKeyword` | `x-stainless-auth.scheme_keyword` (config wins, M56) | TS refuses → F11 |
| `isBase64Disabled` | `x-stainless-auth.disable_base64` | M1b (F11); basic schemes are refused today |

**`IEnvironmentModel`**: `name`, `baseUrl` (`environments.*`) — TS. **`IRetryPolicyModel`**:
`maxRetries`, `initialDelayMs`, `maxDelayMs` (F12 defaults) — TS.

### Resources and methods

**`IResourceModel`**

| Field | Source key or extension | Consumer |
|---|---|---|
| `name` | `resources` key | TS |
| `description` | `resources.*.description` | TS |
| `methods: IMethodModel[]` | `resources.*.methods`, then `x-stainless-method` operations | TS |
| `subresources: IResourceModel[]` | `resources.*.subresources` | TS |
| `excludedTargets` | `skip`, `only`, inherited from ancestors (skip wins) | TS |
| `deprecation: IDeprecationModel \| null` | `deprecated` | TS |
| `isCustom` | `custom: true` | TS refuses → F37 (phase 2) |

**`IMethodModel`**

| Field | Source key or extension | Consumer |
|---|---|---|
| `name` | `methods` key, or `x-stainless-method` | TS |
| `specPointer` | the operation's pointer | TS (locates refusals) |
| `aliasOf` | `type: alias`, `to` | TS |
| `httpMethod: HttpMethod`, `path` | the endpoint string, or the object form's `endpoint` | TS; TS refuses → F21 (M2) for a verb the client has no helper for |
| `parameters: IParameterModel[]` | `parameters`, the request body's properties, `positional_params` | TS |
| `paramsTypeName` | inferred `<Resource><Method>Params`, or `x-stainless-param` | TS |
| `bodyParameterName` | `body_param_name`, else `body`, for a body that is not an object | TS refuses → F19 |
| `requestMediaType` | `requestBody.content` | TS; TS refuses → F15 (M2) for a non-JSON body |
| `responseType: TypeReference \| null` | the success response's JSON schema, unwrapped | TS |
| `responseEnvelopeProperty` | `unwrap_response`, `settings.unwrap_response_fields` | TS |
| `isResponseEnvelopePropertyRequired` | the envelope's `required` | TS |
| `responseTypeName` | inferred `<Resource><Method>Response` | TS |
| `responseMediaType` | the success response's media type | TS; TS refuses → F14, F15 (M2) for a non-JSON response |
| `unmodelledShapes: IUnmodelledShape[]` | parts the model cannot describe yet | TS refuses → F19, F1 |
| `excludedTargets` | `skip`, `only`, and the resource's (skip wins) | TS |
| `deprecation: IDeprecationModel \| null` | `deprecated` | TS |
| `isDocumented` | `document: false` | M2 (F34; ruling M42) |
| `snippets: ICodeSnippetModel[]` | `x-stainless-snippets` | Model-only (F36, D31) |
| `examples: IMethodExampleModel[]` | `x-stainless-examples` | Model-only (F45, D31) |
| `requestMediaTypes: IMediaTypeModel[]` | `requestBody.content` and each `x-stainless-only` | TS refuses → F8 for an excluded media type |
| `namingOverrides: INamingOverrideModel[]` | `x-stainless-naming` on the operation | TS refuses → F7 |

**`IParameterModel`**

| Field | Source key or extension | Consumer |
|---|---|---|
| `wireName` | `name`, or the body property's name | TS |
| `specPointer` | the parameter, or the body property's schema | TS (locates refusals) |
| `location: ParameterLocation` | `in`, or `body` | TS; TS refuses → F19 for header, cookie or mixed params |
| `type: TypeReference` | `schema` | TS |
| `isRequired` | `required` | TS |
| `isPositional` | the last path parameter, `positional_params`, `settings.positional_params` | TS; TS refuses → F6, F21 for a path parameter in the params object |
| `isSoftRequired` | `x-stainless-soft-required` | TS |
| `defaultValue: JsonValue \| null` | the schema's `default` | TS refuses → F19 (with `isDefaultSent`) |
| `isDefaultSent` | `x-stainless-useDefault` | TS refuses → F19 |
| `paginationPurpose` | `x-stainless-pagination-property.purpose` on its schema | M1b (F13; ruling M51) |

**`IUnmodelledShape`**: `kind: UnmodelledShapeKind` (`jsonBodyWithoutFields`, `unresolvedReference`),
`specPointer` — TS refuses → F19, F1.

**`IMediaTypeModel`**: `mediaType`, `excludedTargets` (`x-stainless-only`) — TS.

**`ICodeSnippetModel`**: `target`, `code` (`x-stainless-snippets`, an example's `request`) —
model-only (D31). **`IMethodExampleModel`**: `title`, `requests`, `response: JsonValue \| null`
(`x-stainless-examples`) — model-only (D31).

**`IDeprecationModel`**: `defaultMessage` (the string form, or the map's `default`; ruling M40),
`byTarget: ITargetMessageModel[]` (the map's language keys) — TS. **`ITargetMessageModel`**:
`target`, `message` — TS.

### Models

**`IModelDefinition`**

| Field | Source key or extension | Consumer |
|---|---|---|
| `name` | the `models` key PascalCased, or `x-stainless-model` | TS |
| `specPointer` | the schema's pointer; `''` for an alias | TS (locates refusals) |
| `resourceName` | the declaring resource | TS |
| `properties: IPropertyModel[]` | `properties`, `allOf` merged in | TS |
| `additionalProperties: TypeReference \| null` | `additionalProperties` (D41) | TS refuses → F7 beside properties |
| `composedModels: IModelTypeReference[]` | `allOf` entries that are declared models | TS refuses → F21 |
| `unmergedTypes: TypeReference[]` | `allOf` entries no object can merge, `oneOf`/`anyOf` beside fields | TS refuses → F21 |
| `nonObjectType: TypeReference \| null` | a schema that is not an object; `x-stainless-empty-object` | TS refuses → F21, F19 |
| `description` | `description` | TS |
| `aliasOf` | `type: alias`, `to` | TS |
| `deprecation: string \| null` | config `deprecated`, else `deprecated` and `x-stainless-deprecation-message` | TS |
| `paramsModelName` | `param_model` | TS refuses → F21 |
| `excludedTargets` | `skip`, `only`, `x-stainless-skip`, `x-stainless-model-skip`, `x-stainless-model-only` | TS; TS refuses → F21 (M2) a written use of an excluded model (ruling M21) |
| `isForced` | `force_generation` | Model-only, for targets that prune (ruling M19) |
| `hasArraySuffix` | `x-stainless-typescript-use-array-suffix` | TS refuses → F21 (ruling M55) |
| `keepsGoParamsName` | `x-stainless-go-rename-response-model` | Model-only (F23, D31) |
| `namingOverrides: INamingOverrideModel[]` | `x-stainless-naming` on the schema | TS refuses → F7 |

**`IPropertyModel`**

| Field | Source key or extension | Consumer |
|---|---|---|
| `wireName` | the property name | TS |
| `specPointer` | its schema's pointer | TS (locates refusals) |
| `type: TypeReference` | its schema | TS |
| `isRequired` | the parent's `required` | TS |
| `description` | `description` | TS |
| `paginationPurpose` | `x-stainless-pagination-property.purpose` | M1b (F13; ruling M51) |
| `terraform: ITerraformPropertyModel \| null` | the Terraform extensions | Model-only (F29, D31) |

**`ITerraformPropertyModel`**: `configurability` (`x-stainless-terraform-configurability`),
`collectionType` (`x-stainless-collection-type`), `isAlwaysSent`
(`x-stainless-terraform-always-send`) — model-only (D31).

**`INamingOverrideModel`**: `target`, `category`, `name` (`x-stainless-naming`) — TS refuses → F7.

### Type references

`TypeReference` is a union discriminated by `kind: TypeReferenceKind`. Every variant has
`isNullable` (`nullable`, a `null` type or a `null` variant), read by TS.

| Variant | Fields | Source | Consumer |
|---|---|---|---|
| `IPrimitiveTypeReference` | `primitive: PrimitiveKind`, `format`, `constraints: IValueConstraintsModel \| null` | `type`, `format`, bounds | `primitive` TS; `format`, `constraints` M1b (F35 test values, D41) |
| `IModelTypeReference` | `name` | a `$ref` to a declared or shared model | TS |
| `IArrayTypeReference` | `items`, `minItems`, `maxItems` | `items`, bounds | `items` TS; bounds M1b (F35, D41) |
| `IObjectTypeReference` | `properties`, `additionalProperties`, `composedModels`, `unmergedTypes`, `isEmptyObject`, `nestedName: INestedTypeNameModel \| null` | an inline object | TS; TS refuses → F7, F21, F19 for properties with `additionalProperties`, compositions and empty objects |
| `IEnumTypeReference` | `primitive`, `members: IEnumMemberModel[]`, `isNominal` | `enum` | TS writes the primitive (open question 2.6); `members` TS (test values); `isNominal` model-only (F23) |
| `IUnionTypeReference` | `variants: IUnionVariantModel[]`, `discriminatorProperty` | `oneOf`, `anyOf`, `discriminator` | TS refuses → F21 |
| `IConstantTypeReference` | `value`, `isNominal` | `const`, a one-member `enum` | `value` TS; `isNominal` model-only (F23) |

- **`IValueConstraintsModel`**: `minimum`, `maximum`, `isMinimumExclusive`, `isMaximumExclusive`,
  `minLength`, `maxLength`, `pattern` — M1b (F35, D41).
- **`INestedTypeNameModel`**: `parentNames`, `name` (the property, or its singular for an array item;
  rulings M27, M30) — TS.
- **`IEnumMemberModel`**: `value` (TS), `name` (`x-stainless-renameMap`), `description`
  (`x-enum-descriptions`), `deprecation` (`x-stainless-enum-deprecations`) — the last three M1b (F21).
- **`IUnionVariantModel`**: `name` (model name, `x-stainless-variantName`, title or ref name by
  edition, else `UnionVariant<n>`; rulings M7, M8), `type`, `discriminatorValue` (ruling M10) — M1b
  (F21).

### Casing, constants, packages and README

| Interface | Fields | Source | Consumer |
|---|---|---|---|
| `ICasingModel` | `initialisms`, `overrides: ICustomCasingModel[]` | the default initialisms, `custom_casings` (`initialism: true/false`) | TS (through `ModelNamingService`) |
| `ICustomCasingModel` | `word`, `snake`, `pascal`, `capital`, `camel`, `singular`, `plural` | `custom_casings.<term>` (ruling M18) | TS through `ModelNamingService`; `snake` is unused by file names (open question 2.7) |
| `IPackageConstantModel` | `name`, `value` | `constants.package` (scalars only, M23) | TS |
| `ITargetPackageModel` | `target`, `packageName` | `targets.<target>.package_name` | TS |
| `IReadmeExampleModel` | `name`, `resourcePath`, `methodName`, `params: IJsonObject` | `readme.example_requests.<slot>` | TS (README) |

Enums: `PrimitiveKind` (`string`, `integer`, `number`, `boolean`, `unknown`), `SecuritySchemeKind`
(`bearer`, `basic`, `apiKey`, `oauth2`), `ParameterLocation` (`path`, `query`, `header`, `cookie`,
`body`), `HttpMethod` (the eight OpenAPI verbs), `TypeReferenceKind` (the seven variants above) and
`UnmodelledShapeKind`.

**Exported beside the model, not inside it.** `writerGlobalTypeNames` (`{ array: 'Array', map:
'Record' }`) is a constant the sdk-model package exports and uses when it names nested types; the
TypeScript writer reads it to write members (open question 2.1).

---

## 2. Open questions

Each question ends with a recommendation. None is built; each is for the user to decide before M1b.

### 2.1 Per-target data in a language-neutral model

The model is meant to be language-neutral, but it already holds data only one target reads.

- **`writerGlobalTypeNames` puts TypeScript knowledge in the sdk-model package** (task 16, fix round
  3). Nested-type naming avoids `Array` and `Record` because the TypeScript writer names them in
  members (ruling M33). Python or Go reserve other names, so a nested type named `List` or `Map`
  would clash there. A top-level name such as a schema called `Record` has the same problem (task 16,
  deferred minor).
- **Fields named for one target:** `hasArraySuffix` (TypeScript), `keepsGoParamsName` and the two
  `isNominal` flags (Go), `terraform` (Terraform).
- **Per-target lists:** every `excludedTargets`, `INamingOverrideModel.target`,
  `ITargetPackageModel`, `ITargetMessageModel` and `ICodeSnippetModel.target` key data by target name.

*Recommendation:* when target 2 lands, give each writer a naming hook (its reserved identifiers) that
the naming service takes per target, and remove `writerGlobalTypeNames` from sdk-model. Until then,
keep the constant and record the coupling. Keep target-keyed data (the lists) as it is: it is
config data that names targets, not target knowledge. Group the single-target flags under a
per-target extension object only if a third target adds more of them.

### 2.2 Pointer fields: `specPointer` and `configKeyPath`

Six interfaces carry `specPointer` (method, parameter, property, model, security scheme,
unmodelled shape), and `IUnwritableShape` in writer-kit adds `configKeyPath`. They exist only so
`Unsupported/NotYetWritten` findings are located (design §3C), not to write output. An alias model's
is `''`, not `null` (task 23, concern 9).

*Recommendation:* keep them. Located refusals are P6, and the alternative, a side table keyed by
model object, breaks the deep-equal guarantee. Make an alias model's `specPointer` `string | null`,
so `''` stops meaning "none".

### 2.3 `JsonValue` in the model

`IParameterModel.defaultValue`, `IMethodExampleModel.response` and `IReadmeExampleModel.params`
(`IJsonObject`) hold raw JSON (spec plan task 7's `JsonValue`). Each writer must serialise and type
it, and nothing checks a default against the parameter's type.

*Recommendation:* keep raw JSON for examples and README params. Type-check `defaultValue` against the
parameter's type in the SDK model when F19 honours `x-stainless-useDefault` in M1b, and raise a
located finding for a mismatch.

### 2.4 `excludedTargets` semantics differ

Models take the union of `skip` and `only` (every target `skip` names, plus every target `only`
leaves out). Resources and methods follow "`skip` wins when both are set" (task 18). One config can
therefore exclude different targets for a model and a method that set the same keys.

*Recommendation:* settle one rule under D38 research (Q15's sources), apply it to all three, and say
which in F6 and F7. Until then the difference is recorded, not changed.

### 2.5 Models under subresources (ruling M43)

Models declared under `resources.*.subresources.*.models` raise `Config/NotYetHonoured` (Error,
ruling M41). 11 of the 17 real public configs declare them (ruling M43), so most real configs fail
the model build today.

*Recommendation:* an **M1b must**, before the Atoa check: read them, place each model in its
subresource's file, and name it under the prefix rule of ruling M15.

### 2.6 Enums are written as their primitive

`IEnumTypeReference` reaches TypeScript as its primitive (`string`), not as a union of its literals.
That is a valid but wider type, so it is not refused. F21 writes enums as unions in M1b
(design §3B), and `IEnumMemberModel.name`, `description` and `deprecation` are unread until then.

*Recommendation:* keep it for M1a, since the type is correct if loose. Make F21's enum writing the
first M1b type task, because it changes the public surface of every enum-typed field.

### 2.7 Smaller shape questions

- **Two deprecation shapes.** Resources and methods use `IDeprecationModel` (per-target messages),
  and models a plain `string | null`. *Recommendation:* use `IDeprecationModel` for models too, once
  a per-language model `deprecated` map is honoured (ruling M20 refuses it today).
- **`ICustomCasingModel.snake`** is not used for file names (task 16 minor). *Recommendation:* confirm
  Stainless's file naming under D38 before M1b writes more files.
- **`IClientOptionModel.isRequired` is always `true`.** *Recommendation:* derive it with F10/F11 in
  M1b, when optional options land.
- **`retryPolicy` and `timeoutMs` are defaults**, with no config key read. They are F12's (M2).
- **A key that cannot apply to its variant** (`to` on an `http` method, `endpoint` on an alias, the
  resource keys on `$client` and `$shared`) raises `Config/NotYetHonoured` [E], which overstates
  "not yet" (ruling M45). A dedicated stainlex-only code is proposed with the [names to confirm](m1a-names-to-confirm-v1.md#from-the-plan-task-24-brief).

---

## 3. Names to confirm

Every name the M1a model plan proposed is listed, grouped by task, on its own page:
[M1a names to confirm v1](m1a-names-to-confirm-v1.md). It includes the stainlex-only code proposed
for ruling M45 (section 2.7).

---

## Sign-off

**Closed (2026-11-06).** Questions 2.2–2.6 and the "key cannot apply" code (2.7) were resolved during M1b: no `''` pointer remains, defaults are type-checked, `skip` wins everywhere (D47), subresource models are built (task 31), enums are written as unions (task 26), and `Config/KeyNotApplicable` exists (D49); `writerGlobalTypeNames` became the per-target `reservedTypeNamesByTarget` (task 32). The user accepted the remaining recommendations of 2.1 and 2.7 ([D59](../../06-decisions/decision-log-phase-1.md)).

## Related

- [M1 design v1](m1-design-v1.md) §3, §9 and §11 · [M1a model plan v1](m1a-model-plan-v1.md)
- [Phase 1 plan v1](../phase-1-plan-v1.md) §9 · [architecture v2](../architecture-v2.md)
- [Open questions](../../06-decisions/open-questions.md) Q11–Q15, the Stainless behaviours still to
  research · [decision log, phase 1](../../06-decisions/decision-log-phase-1.md)
- Features: [F6](../../02-spec/f06-resources-and-methods.md), [F7](../../02-spec/f07-models-and-naming.md),
  [F8](../../02-spec/f08-openapi-extensions.md), [F42](../../02-spec/f42-stainlex-cli.md)
