import type { IYamlComment } from '@stainlex/source-positions';

/**
 * What the emitter threads through the blocks it builds.
 */
export interface IInitEmitContext {
  /** The rule comments collected so far, one per guessed block. */
  comments: IYamlComment[];
  /** The dotted paths of the lists no pagination scheme fits (`PaginationGuess.unmatchedMethodPaths`). */
  unmatchedMethodPaths: ReadonlySet<string>;
}
