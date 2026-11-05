import type { IComposedTypeSource } from './i-composed-type-source.js';
import type { IDiscriminatorSetting } from './i-discriminator-setting.js';

/** An object with one variant of a union it composes merged in, as a test value may fill it. */
export interface IVariantCandidate {
  /** The object with the variant merged in. */
  source: IComposedTypeSource;
  /** The discriminator property the value sets, or `null`. */
  discriminator: IDiscriminatorSetting | null;
}
