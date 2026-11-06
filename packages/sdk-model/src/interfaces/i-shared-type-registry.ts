import type { IDeclaredModel } from './i-declared-model.js';

/**
 * The `$ref`'d schemas normalizer V2 writes as one shared type each, filled as the build reaches
 * them (F7, D34: "SDK types will now always use shared references").
 *
 * @remarks
 * One per build, mutable like the build's claimed names: a use registers the schema the first
 * time and names it every time, so the order is the build's walk order, which is the config's
 * source order (P3).
 */
export interface ISharedTypeRegistry {
  /** The shared type name of each `$ref` registered so far, for example `#/components/schemas/Address` → `Address`. */
  namesByReference: Map<string, string>;
  /** Each registered schema as a model to define under `$shared`, in the order first used. */
  models: IDeclaredModel[];
  /** The declared models' names, which a shared name must not take. */
  declaredModelNames: ReadonlySet<string>;
  /**
   * The inferred type names claimed so far: the build context's own set, so shared names and
   * inferred names never take one another's.
   */
  claimedTypeNames: Set<string>;
}
