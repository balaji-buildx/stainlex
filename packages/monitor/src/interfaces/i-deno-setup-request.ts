/**
 * What `stainlex monitor setup` asks the setup service to do (R2, R-21). Where it downloads from and writes to comes
 * from the environment (`IDenoSetupEnvironment`), never from the request.
 */
export interface IDenoSetupRequest {
  /** The Node `process.platform` to set Deno up for, such as `linux`. */
  readonly platform: string;
  /** The Node `process.arch` to set Deno up for, such as `x64`. */
  readonly arch: string;
  /**
   * Whether only the binary is set up, with no `deno cache`: for a foreign platform, whose binary cannot run here
   * (`monitor setup --platform`, R-21).
   */
  readonly isBinaryOnly: boolean;
}
