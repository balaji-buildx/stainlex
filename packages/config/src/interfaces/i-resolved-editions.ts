import type { ITargetEdition } from './i-target-edition.js';

/**
 * The editions a config resolves to: one for the config as a whole, and one per target.
 *
 * @remarks
 * The two never cascade (F3): a target with no edition of its own resolves to its own oldest
 * edition, never to the top-level one.
 */
export interface IResolvedEditions {
  /** The top-level edition, which governs how the config is interpreted. */
  topLevel: string;
  /** The edition of each target the config lists and the registry knows, in registry order. */
  byTarget: readonly ITargetEdition[];
}
