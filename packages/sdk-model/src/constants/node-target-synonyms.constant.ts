/** The target name of the TypeScript SDK, which `node` also names. */
export const typescriptTarget = 'typescript';

/**
 * The language each spelling of a target is, as targets go: `node` is `typescript` (M1a model plan,
 * global constraints), so `skip: [node]` and `skip: [typescript]` exclude the same SDK.
 */
export const nodeTargetSynonyms: Readonly<Record<string, string>> = { node: typescriptTarget };
