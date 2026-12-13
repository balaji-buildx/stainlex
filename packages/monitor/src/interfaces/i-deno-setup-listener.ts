/** Hears each URL `stainlex monitor setup` is about to fetch, so the CLI prints it first (R2, P8). */
export interface IDenoSetupListener {
  /**
   * Called once per URL, before anything is sent to it.
   *
   * @param url - the URL: the Deno zip, then each registry URL `deno cache` fetches.
   */
  onFetch(url: string): void;
}
