/**
 * Whether a TypeScript client may be constructed in a browser-like runtime,
 * `targets.typescript.options.browser.state` (F21, M2c task 117). The values are the config
 * reference's; the default, `disallow`, is stainlex's ruling M2-Q26 (the Stainless schema's own
 * default is `allow`, a conflict that is UNCONFIRMED).
 */
export enum BrowserState {
  /** Construction is never checked, and the client has no browser option. */
  allow = 'allow',
  /** Construction in a browser-like runtime throws. The default. */
  disallow = 'disallow',
  /** Construction in a browser-like runtime throws unless `dangerouslyAllowBrowser` is `true`. */
  dangerousAllow = 'dangerous_allow',
}
