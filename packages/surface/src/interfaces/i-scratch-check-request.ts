import type { IToolCommand } from '@stainlex/writer-kit';

import type { IScratchFile } from './i-scratch-file.js';

/**
 * A check to run in a throwaway directory: files written there, then commands run in it.
 */
export interface IScratchCheckRequest {
  /** A directory copied into the scratch directory first (without `node_modules` or `.git`), or `null` for an empty one. */
  readonly seedDirectory: string | null;
  /** The files written over the seed, in order. */
  readonly files: readonly IScratchFile[];
  /** The commands run in the scratch directory, in order; every one runs whatever the earlier ones did. */
  readonly commands: readonly IToolCommand[];
}
