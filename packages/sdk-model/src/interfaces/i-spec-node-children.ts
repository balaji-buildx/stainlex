import type { SpecNodeKind } from '../enums/spec-node-kind.enum.js';

/**
 * What the children of one kind of spec node are.
 */
export interface ISpecNodeChildren {
  /** The kind of each child with a fixed key. */
  named: Readonly<Partial<Record<string, SpecNodeKind>>>;
  /** The kind of every other child, or `null` when only the named ones are read. */
  other: SpecNodeKind | null;
  /** `true` when the keys are names the user chose (a property, a schema), so `x-` keys are names too. */
  isNameMap: boolean;
}
