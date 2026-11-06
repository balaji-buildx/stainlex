import type { ISdkModel } from '@stainlex/sdk-model';

import type { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import type { IClientBaseSlotFill } from './i-client-base-slot-fill.js';

/**
 * A writer that fills some of a runtime code template's slots from the SDK model: the client base
 * template's (D71) by default, or another template's own slot set (ruling 21-a).
 *
 * @typeParam TSlot - the template's slot set, `ClientBaseSlot` unless given.
 *
 * @remarks
 * The seam later tasks extend: each feature that owns a slot implements this, and no two writers
 * fill one slot.
 */
export interface IClientBaseSlotWriter<TSlot extends string = ClientBaseSlot> {
  /**
   * Lists the fills this writer owns.
   *
   * @param model - the SDK model.
   * @returns one fill per slot the writer owns.
   */
  listSlotFills(model: ISdkModel): ReadonlyArray<IClientBaseSlotFill<TSlot>>;
}
