/**
 * The keys of a repo's `.stats.yml` that adoption reads (repo adoption §1, "Detection signals").
 */
export interface IAdoptionStatsFile {
  /** `configured_endpoints`, or `null` when the key is missing or not a whole number. */
  configuredEndpoints: number | null;
  /** `openapi_spec_url`, or `null` when absent. */
  openapiSpecUrl: string | null;
  /** `openapi_spec_hash`, or `null` when absent. */
  openapiSpecHash: string | null;
  /** `config_hash`, or `null` when absent. */
  configHash: string | null;
}
