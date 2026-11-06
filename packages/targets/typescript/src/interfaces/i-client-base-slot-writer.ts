import type { ISdkModel } from '@stainlex/sdk-model';

import type { IClientBaseSlotFill } from './i-client-base-slot-fill.js';

/**
 * A writer that fills some of the client base template's slots from the SDK model (D71).
 *
 * @remarks
 * The seam later tasks extend: each feature that owns a slot implements this, and no two writers
 * fill one slot.
 */
export interface IClientBaseSlotWriter {
  /**
   * Lists the fills this writer owns.
   *
   * @param model - the SDK model.
   * @returns one fill per slot the writer owns.
   */
  listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[];
}
