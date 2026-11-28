// No runtime import: `apps/action/tools/ship-assets.mjs` loads this file with Node's type stripping
// before anything is built, so only an erasable `import type` may appear here.

/**
 * The directory, under the action bundle's shipped tree (`dist/tree/`), that holds the AST merge's
 * grammar files (M6 task 596). The bundle step copies them there, and `resolveGrammarWasmPath` finds
 * it from its own place in that tree.
 */
export const shippedMergeGrammarDirectory = 'merge-grammars';
