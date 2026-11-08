import type { IJsonObject } from './i-json-value.js';

/**
 * The `targets.typescript.options.browser` section of `stainless.yml`: whether the SDK may be
 * constructed in a browser-like runtime, and what it sends from one (F21, M2c task 117).
 */
export interface IBrowserConfig {
  /**
   * `allow` checks nothing; `disallow` refuses construction in a browser-like runtime;
   * `dangerous_allow` refuses it unless the caller passes `dangerouslyAllowBrowser: true`. Unset is
   * `disallow` (M2-Q26; the Stainless schema's own default is `allow`, a conflict that is
   * UNCONFIRMED).
   */
  readonly state?: 'allow' | 'disallow' | 'dangerous_allow';
  /** The text of the error the guard throws, replacing stainlex's default. */
  readonly message?: string;
  /** Headers sent on every request made from a browser-like runtime, by header name. */
  readonly headers?: IJsonObject;
}
