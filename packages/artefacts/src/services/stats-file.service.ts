import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

/** Where the stats file sits in an SDK repository. */
const statsFilePath = '.stats.yml';

/**
 * Writes `.stats.yml`, the record of what an SDK was generated from (F34, D24).
 */
export class StatsFileService {
  /**
   * Builds the stats file.
   *
   * @param model - the SDK model, which carries the endpoint count and both input hashes.
   * @returns `.stats.yml` holding `configured_endpoints`, `openapi_spec_hash` and `config_hash`.
   * @remarks
   * `openapi_spec_url` is left out: stainlex reads a local spec, and the URL is written only when the
   * config names one the user controls. The hashes are MD5 digests of the input files' raw bytes, so
   * the file is the same on every machine (P3).
   */
  build(model: ISdkModel): IOutputFile {
    return {
      path: statsFilePath,
      content: [
        `configured_endpoints: ${model.configuredEndpointCount}`,
        `openapi_spec_hash: ${model.specHash}`,
        `config_hash: ${model.configHash}`,
        '',
      ].join('\n'),
    };
  }
}
