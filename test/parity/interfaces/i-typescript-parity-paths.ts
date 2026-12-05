/** The paths one TypeScript fixture's parity comparison reads, once its new SDK is written. */
export interface ITypescriptParityPaths {
  /** The assembled baseline repository, committed under the baseline ref. */
  readonly repositoryPath: string;
  /** The new SDK, with the baseline's custom code laid over it. */
  readonly headDirectory: string;
  /** The pinned spec the new SDK was built from and the mock serves. */
  readonly specPath: string;
  /** The config the new SDK was built from. */
  readonly configPath: string;
}
