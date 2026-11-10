import type { ParameterPassing } from '../enums/parameter-passing.enum.js';

/**
 * One parameter of a public callable symbol, in the neutral surface model (design §3.1.1).
 *
 * @remarks
 * The name is kept for every target, although TypeScript passes by position: whether a rename
 * matters is for the compatibility rules to decide, from {@link ISurfaceParameter.passing}.
 */
export interface ISurfaceParameter {
  /** The parameter's name as the SDK declares it. */
  name: string;
  /** How a caller passes it: by position, by keyword, or as the rest of the arguments. */
  passing: ParameterPassing;
  /**
   * Its type as normalised text, without the rest or optional marker. For an overloaded callable it
   * is the first overload's that has the position.
   */
  typeText: string;
  /** Whether a caller may leave it out: it has a default, or is declared optional. */
  isOptional: boolean;
}
