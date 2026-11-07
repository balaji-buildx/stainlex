/**
 * The `targets.typescript.options.node_migration` section of `stainless.yml`: the versions the
 * generated `MIGRATION.md` names when a `node` SDK moves to the `typescript` target (F21, M2c task
 * 106).
 */
export interface INodeMigrationConfig {
  /** The version string the guide migrates from. */
  readonly previous_version?: string;
  /** The version string the guide migrates to. */
  readonly migrated_version?: string;
}
