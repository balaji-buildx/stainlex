/**
 * Where the SDK model a monitor command needs comes from (F48, appendix D.2): the `--config` and `--spec` inputs of
 * a build.
 *
 * @remarks
 * The monitor cannot import core's `IBuildRequest`, because core depends on the monitor; core's
 * `monitor.wiring.ts` maps this to one, with the threshold and every build-only flag fixed.
 */
export interface IMonitorBuildSource {
  /** Where stainlex was run; the search for the workspace file and the config starts here. */
  startDirectory: string;
  /** The `--config` path, relative to `startDirectory`, or `null` to discover it. */
  configOverride: string | null;
  /** The `--spec` paths, relative to `startDirectory`; empty to discover the spec. */
  specOverrides: string[];
  /** Whether `--verbose` is on. */
  isVerbose: boolean;
  /** Whether remote `$ref`s may be fetched. */
  allowRemoteRefs: boolean;
}
