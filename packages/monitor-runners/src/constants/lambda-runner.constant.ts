import { posix } from 'node:path';

import { lambdaLayerPaths, type IMonitorBuildSource } from '@stainlex/monitor';

/** The state's object key in the bucket (M16 appendix §C.1). */
export const lambdaStateKey = 'monitor-state.json';

/** The prefix the run reports are kept under in the bucket (M16 design S-5): `reports/<UTC start time>.html`. */
export const lambdaReportsPrefix = 'reports';

/** A bundled run has no directory to build an SDK model from, so the build source is a fixed placeholder. */
export const bundledBuildSource: IMonitorBuildSource = {
  startDirectory: '.',
  configOverride: null,
  specOverrides: [],
  isVerbose: false,
  allowRemoteRefs: false,
};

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
