import type { IAjvRuntimeHelpers } from '@stainlex/monitor';

/** The bundle target the stand-in data module names. */
export const target: string;

/**
 * The stand-in validator factory.
 *
 * @returns a validator that passes a name of at most two code points with the tags `a`, `b`.
 */
export function createPrecompiledValidators(
  helpers: IAjvRuntimeHelpers,
): (name: string, tags: readonly string[]) => boolean;
