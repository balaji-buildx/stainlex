import type { IBuildSourceRequest } from './i-build-source-request.js';

/**
 * What `stainlex adopt` asks the pipeline to adopt (F46).
 */
export interface IAdoptRequest {
  /** The Stainless-generated repository to read: an absolute path to a clone or a mirror. It is never written. */
  repositoryPath: string;
  /** Where stainlex was run, absolute: the scratch clone is made under its `.stainlex/adopt/`. */
  startDirectory: string;
  /** When Stainless was frozen (`--frozen-at`): a commit by its bot after this time is a finding. */
  frozenAt: Date;
  /**
   * Where the candidate spec and config of the input-pinning ladder's rung 1 are read from: the
   * global `--spec` and `--config`, given from the export. `null` when they were not both given.
   */
  candidateSources: IBuildSourceRequest | null;
  /** The config repository for rung 4 (`--config-repo`), absolute; `null` when none was given. */
  configRepositoryPath: string | null;
  /** The exported transformed spec for rung 5 (`--transformed-spec`), absolute; `null` when none was given. */
  transformedSpecPath: string | null;
}
