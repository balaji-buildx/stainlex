import type { IFixOperation } from './i-fix-operation.js';

/**
 * A machine-applicable form of a diagnostic's `fix`: config edits that, applied in order to the
 * file of the diagnostic's config location, remove the finding (F4, Beyond Stainless).
 *
 * @remarks
 * Stainlex's own shape; Stainless documents no patch format. Every operation is idempotent: a
 * `set` of a key already holding the value, or a `remove` of a key already gone, changes nothing.
 */
export interface IFixPatch {
  /** The edits, in the order they are applied. */
  operations: readonly IFixOperation[];
}
