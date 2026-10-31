import type { ILoadedSpecFile } from './i-loaded-spec-file.js';

/**
 * The node a relative `$ref` reaches: in which file, at which pointer.
 */
export interface IReferenceTarget {
  /** The file holding the node. */
  file: ILoadedSpecFile;
  /** The node's pointer in that file, as segments. */
  segments: readonly string[];
  /**
   * The node itself.
   *
   * @remarks
   * `unknown` on purpose: it is plain parsed data until it is rewritten into the bundle.
   */
  node: unknown;
  /** The node's identity across the bundle: the file key and the pointer. */
  key: string;
}
