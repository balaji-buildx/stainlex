/**
 * Imports one module of the SDK by its path below `build/sdk/src`, without extension. Unconfirmed name.
 */
export type SdkModuleImporter = (modulePath: string) => Promise<object>;

/**
 * What the driver hands every run besides the SDK and the name map. Unconfirmed name.
 */
export interface IRunEnvironment {
  /** `runs/<key>/`, the folder of the run's input file, where `downloadToFile` writes. */
  runDirectory: string;
  /**
   * Imports an SDK module with a dynamic `import()`, never a static one, so the driver type-checks
   * with no SDK beside it; `webSocketSession` reaches its class through it.
   */
  importSdkModule: SdkModuleImporter;
  /** The driver's clock, in milliseconds since the epoch; a webhook directive is signed at it. */
  now: () => number;
}
