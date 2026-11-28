/**
 * Lines added to a committed config after one of its lines (test support, M5 task 481): a model the
 * derived Anthropic config does not declare, though the pinned SDK writes it as a standalone module.
 * Each added line carries its evidence as a YAML comment, labelled derived.
 */
export interface ISurfaceConfigInsertion {
  /** The committed config's line the lines follow, which must occur exactly once. */
  readonly anchor: string;
  /** The lines added, in order, each indented as the config needs. */
  readonly lines: readonly string[];
}
