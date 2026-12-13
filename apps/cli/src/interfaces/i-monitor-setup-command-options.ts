/**
 * The flags of `stainlex monitor setup`, as commander parses them (R2, R-21).
 */
export interface IMonitorSetupCommandOptions {
  /** `--platform <os-arch>`: the pinned `<platform>-<arch>` to fetch the Deno binary for; `null` for this machine. */
  platform: string | null;
}
