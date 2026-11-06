import type { ILoadedSpecFile } from './i-loaded-spec-file.js';
import type { IPointerOrigin } from './i-pointer-origin.js';

/**
 * Where the bundler is while it copies a node: in which file it reads, and where in the bundled
 * document the copy goes.
 */
export interface IBundleContext {
  /** The file the node is read from. Its relative references resolve against it. */
  file: ILoadedSpecFile;
  /** The node's pointer in that file, as segments. */
  sourceSegments: readonly string[];
  /** The copy's pointer in the bundled document, as segments. */
  outputSegments: readonly string[];
  /** Receives the origin of every node inlined below this one. */
  origins: IPointerOrigin[];
}
