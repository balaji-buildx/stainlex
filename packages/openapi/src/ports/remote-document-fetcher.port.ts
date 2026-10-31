import type { IRemoteDocument } from '../interfaces/i-remote-document.js';

/**
 * Fetches one remote `$ref` document: stainlex's only network access, used only under
 * `--allow-remote-refs` (D35, P8).
 *
 * @remarks
 * A port so the bundler's tests answer from fixed bodies and never touch the network, and so the
 * one networked adapter can be read and reviewed on its own.
 */
export interface IRemoteDocumentFetcher {
  /**
   * Fetches a document over HTTPS.
   *
   * @param url - an absolute URL without a fragment.
   * @returns the document's bytes, under the URL asked for.
   * @throws RemoteFetchFailedException when the URL or any redirect is not `https:`, the server
   *   cannot be reached or trusted, answers with anything but success, sends more than
   *   `remoteReferenceLimits.maxBytes`, redirects more than `maxRedirects` times, or does not
   *   finish within `timeoutMs`.
   */
  fetch(url: string): Promise<IRemoteDocument>;
}
