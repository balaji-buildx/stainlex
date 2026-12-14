/**
 * The shapes `tools/release-publish.spec.ts` uses to run `tools/release/publish-cli-npm.sh` with bash
 * against the fake npm registry and a fake `npm` that records what it was asked to publish.
 */

/** How one run of the publish script is set up. */
export interface IPublishRunOptions {
  /** `NPM_TOKEN` for the run; omitted means the variable is not set at all. */
  readonly token?: string;
  /** Whether the script is given `--dry-run`. */
  readonly dryRun?: boolean;
  /** Whether bash traces the script (`bash -x`), as a caller with tracing on would. */
  readonly traced?: boolean;
  /** The registry npm asks, in place of the fake registry, such as one that is not listening. */
  readonly registry?: string;
}

/** What one run of the publish script did. */
export interface IPublishRunResult {
  /** The script's exit status. */
  readonly status: number | null;
  /** Its standard output and standard error together. */
  readonly output: string;
  /** The arguments the fake `npm publish` was called with, or `undefined` when it never was. */
  readonly publishArguments?: readonly string[];
  /** The npm user config the fake `npm publish` ran with, as recorded at that moment. */
  readonly publishUserConfig?: IRecordedUserConfig;
}

/** The npm user config file a publish ran with. */
export interface IRecordedUserConfig {
  /** Its path (`NPM_CONFIG_USERCONFIG`). */
  readonly path: string;
  /** Its text at the moment of the publish. */
  readonly text: string;
}
