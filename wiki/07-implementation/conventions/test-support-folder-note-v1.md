---
title: The src/test-support/ folder (note, v1)
status: enforced from M4 (phase 2), 2026-11-10
amends: code-conventions-v1.md §1
---

# The `src/test-support/` folder

## Note, 2026-11-10 (M4 task 319, ruling ON-19)

This note adds a row to §1 of [Code conventions v1](code-conventions-v1.md#1-where-a-file-goes); that page's
text stays as written. `tools/check-file-placement.mjs` enforces the rule below.

| Filename | Folder | Holds |
|---|---|---|
| `*.spec-support.ts` | a target's `src/test-support/` | test code that builds the target for specs **outside** it, e.g. `sdk-pipeline.spec-support.ts` and `typescript-compile.spec-support.ts` in `packages/targets/typescript` |

- **Only `*.spec-support.ts` files.** Any other file in a target's `src/test-support/` is a violation.
- **Test code, so exempt.** A spec-support file there may import what a spec may, such as `@stainlex/config` to
  build an SDK model. It is excluded from the target's `tsconfig.build.json`, so it never reaches `dist`.
- **Never imported by production code.** Only a target's specs and its `*.spec-support.ts` files may import its
  `src/test-support/`.
- **The one way into a target from `artefacts`.** An artefacts spec may reach a target only through that target's
  `src/test-support/`. A target's `*.spec-support.ts` elsewhere, such as in `services/`, is not reachable from
  artefacts. Artefacts production code reaches no target at all, and reads a target's rules only through
  `ILanguageProfile`.
- **Spec-support files used only inside the target** stay in `services/`, beside the specs that load them, as §1
  says.
