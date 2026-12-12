import type { IMonitorBuildSource } from '@stainlex/monitor';

/**
 * The build source of a bundled run (F48, M16 appendix §A.2): a fixed placeholder, because a bundle has no directory
 * to build an SDK model from and takes its model from `BundledApiModelLoader`.
 */
export const bundledBuildSource: IMonitorBuildSource = {
  startDirectory: '.',
  configOverride: null,
  specOverrides: [],
  isVerbose: false,
  allowRemoteRefs: false,
};
