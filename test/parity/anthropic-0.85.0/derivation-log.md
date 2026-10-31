# Derivation log: `stainless.yml` for `@anthropic-ai/sdk` 0.85.0

The `stainless.yml` beside this file is **DERIVED**. It is not Stainless's config for this SDK, which
Stainless does not publish. It was built mechanically on 2026-10-31 from three inputs, and every choice is
listed here so a mismatch can be traced to the derivation rather than to stainlex.

| Input | Source |
|---|---|
| `api.md` | The SDK repository at tag `sdk-v0.85.0`. It is not in the npm package |
| `package.json` | The same tag |
| The spec | The archived spec pinned in `reference.json` by its SHA-256 |

## Rules

- `organization.name`: `anthropic`, from the `api.md` title. `docs` and `contact` are left out, because
  `api.md` does not give them.
- `environments.production`: `https://api.anthropic.com`, the spec's `servers[0]`.
- `client_settings.opts.api_key`: `type: string`, `read_env: ANTHROPIC_API_KEY`, as the SDK's client
  reads it. There is **no** `auth.security_scheme`, because the spec defines no `securitySchemes`. The
  real config must declare the `x-api-key` credential itself, so cases about auth headers are marked
  `needsRealConfig`.
- `targets.typescript.package_name`: `@anthropic-ai/sdk`, from `package.json`.
- `resources`: one resource per `api.md` heading, with `Shared` as `$shared`. Heading depth gives
  `subresources`. A method's key is the snake_case of its `api.md` name, and its endpoint is the
  `verb path` in the method's code title.
- `models`: an `api.md` type name is kept only when the spec has a component of the same name. 287 names
  had none and were dropped. They are SDK-side names, for example `MessageParam`.
- A method with no endpoint in `api.md` is skipped, because it is a hand-written helper: `stream`.
- `edition` is left out, because it is unknown. Stainlex reads a missing edition as the oldest.

The full derivation has 33 methods in four top-level sections: `$shared`, `messages`, `models` and
`beta`. Nesting reaches three levels (`beta.messages.batches`, `beta.skills.versions`).

## Trimmed to the current milestone

The committed config holds only what the current milestone builds.

| Milestone | Resources kept | Why |
|---|---|---|
| **M0** | `models`: `retrieve`, `list`, and its 7 models | The parity gate plan's M0 wire cases are `models.retrieve` and `models.list` |
| M1 | adds `messages` (`create`, `count_tokens`) and its nested `batches` | Wire cases for `messages.create`, `countTokens` and nested resources (F6, F7) |
| M2 | adds `beta` and its nested `models`, `messages`, `files` and `skills` | Multipart, binary, JSONL, streaming and pagination (F13–F15) |
| M3 | every resource and `$shared` | All 33 methods as wire cases |

The refuse cases do not use this block. Each one replaces `resources` with its own one-method variant,
defined in `cases.ts`.
