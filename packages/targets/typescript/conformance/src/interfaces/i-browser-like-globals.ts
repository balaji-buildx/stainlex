/**
 * The runtime globals the driver sets to make its runtime browser-like for a scenario whose client
 * sets `browserLike` (M2c task 117): a `window` holding a `document`, and a `navigator`, the two an
 * SDK's `isRunningInBrowser` reads. Either may be absent before the driver sets it.
 */
export interface IBrowserLikeGlobals {
  /** The page's window; browser-like only when it holds a `document`. */
  window?: { document?: object | undefined } | undefined;
  /** The browser's navigator, which Node 21 and later also define. */
  navigator?: object | undefined;
}
