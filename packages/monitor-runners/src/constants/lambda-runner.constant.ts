import { posix } from 'node:path';

import { lambdaLayerPaths } from '@stainlex/monitor';

/** The state's object key in the bucket (M16 appendix §C.1). */
export const lambdaStateKey = 'monitor-state.json';

/** The layer's directory in the bundle, whose content Lambda mounts at `/opt`. */
const layerDirectory = posix.dirname(posix.dirname(lambdaLayerPaths.denoBinary));

/**
 * Where the layer's other parts are, from the Deno binary's path and from the mount (appendix §B.1), derived from
 * `lambdaLayerPaths` so the bundle's layout stays the one copy.
 */
export const lambdaLayerMount = {
  /** From the Deno binary's own path (not its directory) to the mount: resolve the binary's path against it. */
  fromDenoBinary: posix.relative(lambdaLayerPaths.denoBinary, layerDirectory),
  /** The seeded `DENO_DIR`, from the mount. */
  denoDirectory: posix.relative(layerDirectory, lambdaLayerPaths.denoDirectory),
  /** The Runscope shim, from the mount. */
  shim: posix.relative(layerDirectory, lambdaLayerPaths.shim),
} as const;
