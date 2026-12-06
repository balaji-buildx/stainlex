import type { IAdoptionRegenerationFixture } from './i-adoption-regeneration-fixture.js';
import type { ICustomCodeSource } from './i-custom-code-source.js';

/**
 * Where one adoption fixture's repository lives and what it is built from.
 */
export interface IRegenerationLayout {
  /** The fixture's scratch directory. */
  root: string;
  /** The working clone: adopt's source repository and `build --integrate`'s output path. */
  workingPath: string;
  /** The bare mirror, the clone's `origin`. */
  mirrorPath: string;
  /** The fixture. */
  fixture: IAdoptionRegenerationFixture;
  /** The anchor texts the overlay's generated-line edits find. */
  overlayAnchors: Pick<ICustomCodeSource, 'anchorDescription' | 'anchorOperationPath'>;
}
