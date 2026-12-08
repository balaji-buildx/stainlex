/**
 * What `stainlex migrate --check-export` is asked to check besides the config and the spec
 * (F46, M7 appendix §B).
 *
 * @remarks
 * Every path is absolute, or relative to the workspace root. Where a customer keeps the exported
 * transformed spec (X3), the build record (X5) and the config repository's copy of the config (X1)
 * is UNCONFIRMED, so each is a flag, not a convention.
 */
export interface IMigrateExportCheckRequest {
  /** `--repo`, repeatable: the mirrored repositories checked for X6, X7 and X12. */
  repositoryPaths: readonly string[];
  /** `--config-repo`: the repository the config was cloned from (X1 history), or `null` when none is given. */
  configRepositoryPath: string | null;
  /** `--transformed-spec`: the exported transformed spec (X3), or `null` when none is given. */
  transformedSpecPath: string | null;
  /** `--build-record`: the exported build record (X5), or `null` when none is given. */
  buildRecordPath: string | null;
}
