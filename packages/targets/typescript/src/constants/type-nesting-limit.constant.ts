/**
 * The deepest the TypeScript writer nests object types: a model, params or response type counts
 * one level, and each object inside it, named nested type or inline, one more.
 *
 * @remarks
 * Stainlex's own value; Stainless documents no limit. Prettier formats a generated file
 * recursively, and a type nested some 250–300 levels deep exhausts its call stack. A deeper type
 * is refused at the SDK-model stage as `Unsupported/NotYetWritten`, so `lint` and `build` agree
 * (design §3C) and `build` never ends in an internal error. 64 leaves a wide margin below the
 * crash on any platform and is far deeper than any spec seen so far.
 */
export const typeNestingLimit = 64;
