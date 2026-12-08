import { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import type { ISurfaceChange } from '../interfaces/i-surface-change.js';

/** Writes the clause for each kind of change, naming both paths of a rename and both types of a change. */
const changeDescribers: Readonly<Record<SurfaceChangeKind, (change: ISurfaceChange) => string>> = {
  [SurfaceChangeKind.removed]: (change) => `${change.path} was removed`,
  [SurfaceChangeKind.added]: (change) => `${change.path} was added`,
  [SurfaceChangeKind.renamed]: (change) =>
    `${change.renamedFrom ?? change.path} was renamed to ${change.path}`,
  [SurfaceChangeKind.ownerMoved]: (change) =>
    `members of ${change.renamedFrom ?? change.path} moved to ${change.path}`,
  [SurfaceChangeKind.changed]: (change) =>
    `${change.path} changed from ${change.base?.typeText ?? 'its base type'} to ${change.head?.typeText ?? 'its head type'}`,
};

/**
 * Says what happened to a symbol, in the words every surface diagnostic uses (`stainlex diff`'s
 * `Breaking/SurfaceChanged`, `adopt`'s `Adoption/PublicSurfaceDrift`).
 *
 * @param change - the change.
 * @returns a clause that starts with the symbol, such as `Client.messages.create was removed`.
 */
export function describeSurfaceChange(change: ISurfaceChange): string {
  return changeDescribers[change.kind](change);
}
