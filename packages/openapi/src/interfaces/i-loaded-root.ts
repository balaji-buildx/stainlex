import type { IBundledSpec } from './i-bundled-spec.js';

/**
 * One root spec, read, version-checked and bundled, before it is combined with the others.
 */
export interface ILoadedRoot {
  /** The root with every relative reference it reaches bundled in. */
  bundled: IBundledSpec;
  /** The root's major.minor version. */
  openapiVersion: '3.0' | '3.1';
}
