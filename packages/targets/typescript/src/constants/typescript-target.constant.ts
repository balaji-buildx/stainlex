/**
 * The target name the TypeScript writer answers to under `targets` in `stainless.yml`, and names in
 * the failures it raises.
 */
export const typescriptTarget = 'typescript';

/**
 * The TypeScript compiler, as a package bin specifier resolved from stainlex's own installation: the
 * one program the SDK's lint check, the README block check and the conformance driver's compile
 * step run.
 */
export const typescriptCompilerCommand = 'typescript/bin/tsc';
