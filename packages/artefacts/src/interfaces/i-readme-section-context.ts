import type { ISdkModel } from '@stainlex/sdk-model';

import type { IReadmeSlotCall } from './i-readme-slot-call.js';

/**
 * What every README section builder reads: the SDK model, the package the README installs and the
 * calls the model's README examples render to.
 */
export interface IReadmeSectionContext {
  /** The SDK model. */
  model: ISdkModel;
  /** The npm package name the README installs and imports. */
  packageName: string;
  /** The model's README examples as calls, one per slot the config sets, `default` first. */
  slotCalls: readonly IReadmeSlotCall[];
}
