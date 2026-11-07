/** The target name of the TypeScript SDK, which `node` also names. */
export const typescriptTarget = 'typescript';

/**
 * The language each spelling of a target is, as targets go: `node` is `typescript` (M1a model plan,
 * global constraints), so `skip: [node]` and `skip: [typescript]` exclude the same SDK.
 *
 * @remarks
 * Declared in config, below the SDK model, because config reads it too: `targets.node` is read as
 * `targets.typescript` (F21, M2c task 103), and the unhonoured-key report judges a `targets.node`
 * key as its `targets.typescript` twin.
 */
export const nodeTargetSynonyms: Readonly<Record<string, string>> = { node: typescriptTarget };
