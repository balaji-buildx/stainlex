---
title: Naming conventions (v1)
status: proposed — names are suggest-and-confirm
derived_from: Amethyst/wiki/07-implementation/conventions/naming-conventions-v1.md
---

# Naming conventions

These are the rules for naming packages, files, interfaces, classes and identifiers in **stainlex**, the
open-source SDK generator with the full functionality of Stainless and native `stainless.yml` migration.
They are adopted from Amethyst's naming rules. They govern the **generator's source only**. Names in
generated SDKs and in the SDK runtime files are fixed by Stainless parity, never by this page
([code conventions §0](code-conventions-v1.md)).

## The test

A name must be unambiguous **in the form it is actually read and written**:

- an interface or class, as its declaration;
- a file, as its path;
- a field, as `owner.field`.

`model.name` is fine; `method.methodName` is a stutter.

**Both failure directions are real.** Under-naming hides meaning, and over-naming buries the words that
carry it.

## Under-naming: always fix

| Rule | Wrong | Right |
|---|---|---|
| **No abbreviations** beyond the exempt list below | `cfg`, `ref`, `op`, `diag`, `ctx` | `config`, `reference`, `operation`, `diagnostic`, `context` |
| **No bare noun where the owner doesn't supply the missing half** | `method.mode` | `method.streamingMode` |
| **Name the type accurately** | `spec` for a parsed, transformed document | `transformedSpec` |
| **Never overload a word the model already uses.** `target` means an output kind (`typescript`, `go`…) throughout | `transform.target` for a JSONPath | `transform.jsonPath`. The Stainless key `args.target` keeps its spelling in the config interface only |
| **Carry the unit** on any quantity. Milliseconds are `Ms` | `timeout`, `delay` | `timeoutMs`, `initialDelayMs` |
| **Every boolean starts `is`** (or `has` for possession) | `skip`, `deprecated` | `isSkipped`, `isDeprecated` |
| **A flag whose meaning needs a comment is the wrong shape** | `isStreamingAlways` | `streamingMode: 'never' \| 'always' \| 'byParameter'` |

**Config interfaces mirror Stainless keys.** The `I…Config` interfaces that type a parsed `stainless.yml`
keep the file's own snake_case keys (`positional_params`, `read_env`), because they describe an external
vocabulary. External vocabularies win, as they do in Amethyst. The SDK model, which stainlex owns, uses
camelCase and this page's rules.

## Plain words over textbook terms

If a name needs a compiler textbook to decode, it is the wrong name ([D20](../../06-decisions/decision-log-phase-1.md)).

| Textbook term | Use instead |
|---|---|
| IR, intermediate representation | **SDK model**: `sdk-model` package, `ISdkModel` |
| emitter, code generator | **target writer**: `ITargetWriter`, `TypeScriptWriter` |
| AST, code model | **source model**: `ISourceFile`, `ISourceDeclaration`. "Code model" may be used in prose, as in D12 |
| lowering, desugaring | **resolving**: `resolveMethodBinding()` |
| visitor | name the job: `collectReferencedModels()` |

Keep the textbook term as an alias **in prose** where a spec page uses it, so the trail survives
("SDK model, called the IR in architecture v1").

## Over-naming: equally wrong

| Rule | Wrong | Right |
|---|---|---|
| Don't stutter the owner | `resource.resourceName` | `resource.name` |
| Don't qualify against a distinction that doesn't exist | `stainlessConfigFile` when there is only one config | `configFile` |
| Don't name a function for its shape; name what it does, verb first | `configOf()`, `diagnostics()` | `resolveConfig()`, `collectDiagnostics()` |

## Verbs mean behaviour

These are taken from the workspace naming rules:

| Prefix | Means |
|---|---|
| `assert…` | throws, returns nothing |
| `require…` | narrows and returns |
| `to…` | pure mapping that returns |
| `build…` | constructs something new from parts |
| `resolve…` | decides among sources by precedence |
| `apply…` | mutates what it is given |

**Suffix families** follow what is already in the package: `…Source` for what something is derived from,
`…Target` for what is acted on (never in the output-kind sense), `…Outcome` for a decided result, and
`…Context` for resolved inputs.

## Exempt abbreviations

These are established beyond expansion. Adding to the list is a deliberate choice.

`id` · `api` · `url` · `env` · `json` · `yaml` · `http` · `uuid` · `sdk` · `cli` · `ms` (as a unit
suffix only) · `md5` · `sha256` · `oauth` · `sse` · `jsonl` · `mcp`

**`openapi`** is a proper noun, not an abbreviation. **`oas`** is not exempt; write `openapi`.

## One word per concept

| Concept | The word | Never |
|---|---|---|
| An output kind enabled under `targets` | **target** | "language" (`go` and `terraform` are both targets), "platform" |
| The language-neutral SDK description | **SDK model** | IR, AST, schema |
| The component writing one target | **target writer** | emitter, generator, renderer |
| A finding about the user's input | **diagnostic** | error, warning, issue (`Error` and `Warning` are *severities*) |
| The parsed OpenAPI document | **spec** | "schema" (a schema is a node inside it), "definition" |
| One callable SDK operation | **method** | "endpoint" (an endpoint is `verb path` in the spec), "operation" |
| A file the generator writes | **output file** | "artefact" in code. "Artefacts" names only the README and scaffolding feature, F34 |

## Casing

| Kind | Case | Example |
|---|---|---|
| Package | `kebab-case`, scope `@stainlex/` | `@stainlex/sdk-model` |
| File | `kebab-case` plus role suffix | `endpoint-accounting.service.ts` |
| Interface | `IPascalCase` | `IDiagnostic` |
| Class, enum, type alias | `PascalCase` | `DiagnosticSeverity` |
| Enum value | `camelCase` | `DiagnosticSeverity.fatal` |
| Function, variable, field | `camelCase` | `configuredEndpointCount` |
| Constant | `camelCase` when exported via a `*.constant.ts` object, `UPPER_SNAKE` only for an injection token | `retryDefaults.maxRetries` |
| Diagnostic code | `Category/Name`, PascalCase both halves. Stainless's Misc codes keep their unprefixed spelling | `Config/NotYetHonoured` |

## Related

- [Code conventions](code-conventions-v1.md): where a file goes and how big it may get
- [Glossary](../../00-orientation/glossary.md): the domain terms these names spell
