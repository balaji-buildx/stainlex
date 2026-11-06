import type { JsonValue } from '@stainlex/config';

import type { ILoadedSpecFile } from './i-loaded-spec-file.js';

/**
 * The node a relative `$ref` reaches: in which file, at which pointer.
 */
export interface IReferenceTarget {
  /** The file holding the node. */
  file: ILoadedSpecFile;
  /** The node's pointer in that file, as segments. */
  segments: readonly string[];
  /** The node itself, as parsed. */
  node: JsonValue;
  /** The node's identity across the bundle: the file key and the pointer. */
  key: string;
}
