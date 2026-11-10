import type { IPublicSurface } from './i-public-surface.js';

/**
 * The two whole surfaces a change was found between, handed to a target's compatibility rules so a rule
 * can look at more than the one changed symbol (design §3.1.3).
 */
export interface IChangeSurfaces {
  /** The surface before the change. */
  base: IPublicSurface;
  /** The surface after it. */
  head: IPublicSurface;
}
