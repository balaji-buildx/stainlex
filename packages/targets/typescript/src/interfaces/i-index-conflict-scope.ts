import type { IComposedPart } from './i-composed-part.js';
import type { IComposedTypeSource } from './i-composed-type-source.js';

/**
 * What `IndexSignatureService` checks a composition's index signatures against: the composition,
 * its parts and where it is found.
 */
export interface IIndexConflictScope {
  /** What the composition is, for a finding, for example `model Account`. */
  subject: string;
  /** The composed object or model. */
  source: IComposedTypeSource;
  /** Its parts: composed models first, its own properties last. */
  parts: readonly IComposedPart[];
  /** The spec node that locates a finding, or `null`. */
  specPointer: string | null;
}
