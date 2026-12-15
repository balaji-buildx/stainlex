/** Hears each redirect target a request is about to follow, before anything is sent to it (R2, P8). */
export interface IHttpRedirectListener {
  /**
   * Called once per followed redirect, after the target passed the host and scheme checks and before it is fetched.
   *
   * @param url - the absolute target URL.
   */
  onRedirect(url: string): void;
}
