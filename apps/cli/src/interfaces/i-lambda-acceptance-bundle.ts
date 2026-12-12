import type { IMonitorBundleOutcome } from '@stainlex/monitor';

/** The bundle an AWS acceptance spec built with `monitor bundle` into a scratch directory (a test fixture shape). */
export interface ILambdaAcceptanceBundle {
  /** The bundle's root: `function/`, and `layer/` when the checks have scripts. */
  directory: string;
  /** What `monitor bundle` answered; the bundle is written only when it did not fail. */
  outcome: IMonitorBundleOutcome;
}

/** The seeded Deno a scripted bundle's layer is copied from. */
export interface ILambdaAcceptanceDeno {
  /** The seeded Deno the bundle copies into its layer. */
  binary: string;
  /** The seeded `DENO_DIR` the bundle copies into its layer. */
  directory: string;
}

/** What a spec asks `buildLambdaAcceptanceBundle` for. */
export interface ILambdaAcceptanceBundleRequest {
  /** The spec's scratch directory; the bundle is written to `<scratchRoot>/<name>`. */
  scratchRoot: string;
  /** The runtimes from `buildScratchRuntimes`. */
  runtimeDirectory: string;
  /** The check fixture to bundle. */
  fixtureDirectory: string;
  /** The origin each `__NAME__` placeholder of the fixture stands for, by `NAME`. */
  origins: Readonly<Record<string, string>>;
  /** The bundle's directory name under the scratch directory. */
  name: string;
  /** The seeded Deno when a check has a script; `null` for a bundle with none. */
  deno: ILambdaAcceptanceDeno | null;
}

/** A local S3 endpoint over an in-memory bucket, which the bundled handler's real `S3Client` is pointed at. */
export interface ILambdaAcceptanceS3 {
  /** `http://127.0.0.1:<port>`: the value of `AWS_ENDPOINT_URL_S3`. */
  origin: string;
  /** The bucket's content, by `<bucket>/<key>`. */
  objects: ReadonlyMap<string, string>;
  /** Stops the endpoint. */
  stop: () => Promise<void>;
}
