import type { ICasingConfig } from './i-casing-config.js';

/**
 * The object form of a `custom_casings.<term>` entry (F7): an initialism flag, a casing config, or
 * casing configs for the term's singular and plural forms.
 */
export interface ICustomCasingConfig extends ICasingConfig {
  /** `true` treats the term as an initialism; `false` removes a default one. */
  readonly initialism?: boolean;
  /** The casings of the term's singular form. */
  readonly singular?: ICasingConfig;
  /** The casings of the term's plural form. */
  readonly plural?: ICasingConfig;
}
