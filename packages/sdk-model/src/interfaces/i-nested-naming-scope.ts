import type { ICasingModel } from './i-casing-model.js';
import type { INestedNameCollision } from './i-nested-name-collision.js';

/**
 * Where nested types are being named: the names down to the current owner, the casing, and what a
 * clashing name is reported to (F7).
 */
export interface INestedNamingScope {
  /** The names from the named root type down to the current owner, for example `['Card']`. */
  parentNames: readonly string[];
  /** The SDK's casing. */
  casing: ICasingModel;
  /** The type names a nested type is never given, because a writer names them in members. */
  reservedTypeNames: readonly string[];
  /**
   * Reports a nested name a sibling or an ancestor already has, and the fallback used instead.
   *
   * @param collision - the clashing name, its fallback and what it clashed with.
   */
  reportCollision(collision: INestedNameCollision): void;
}
