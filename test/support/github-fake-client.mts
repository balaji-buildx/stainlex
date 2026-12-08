import type { IJsonValue } from './interfaces/i-openapi-document.js';
import type {
  IGithubAnswer,
  IGithubSeedIds,
  IScriptedGithubApi,
} from './interfaces/i-scripted-github-api.js';
import { startScriptedGithubApi } from './scripted-github-api.mts';

/** The repository every spec call uses. */
export const repoPath = '/repos/o/r';

/**
 * A spec's handle on one scripted GitHub API: starts it on the first request, sends requests to it,
 * and stops it.
 *
 * @remarks
 * A spec creates one per describe block and calls `stop()` in `afterEach`, so the fake is closed on
 * every path.
 */
export class GithubFakeClient {
  /** The running fake; `undefined` until the first request and after `stop()`. */
  api: IScriptedGithubApi | undefined;

  /**
   * Sends a request to the fake, starting it on the first call.
   *
   * @param method - the HTTP method.
   * @param path - the path and query.
   * @param text - the raw body, when there is one.
   * @param contentType - the `Content-Type`, or `null` to send none.
   * @returns the status, the parsed JSON body and the `Link` header.
   */
  async sendRaw(
    method: string,
    path: string,
    text?: string,
    contentType: string | null = 'application/json',
  ): Promise<IGithubAnswer> {
    this.api ??= await startScriptedGithubApi();
    const response = await fetch(`${this.api.origin}${path}`, {
      method,
      headers: contentType === null ? {} : { 'content-type': contentType },
      body: text,
    });
    return {
      status: response.status,
      payload: (await response.json()) as IJsonValue,
      link: response.headers.get('link'),
    };
  }

  /**
   * Sends a JSON request to the fake.
   *
   * @param method - the HTTP method.
   * @param path - the path and query.
   * @param body - the JSON body, when there is one.
   * @returns the answer.
   */
  send(method: string, path: string, body?: IJsonValue): Promise<IGithubAnswer> {
    return this.sendRaw(method, path, body === undefined ? undefined : JSON.stringify(body));
  }

  /**
   * Creates the pull request, comment and release the failure cases act on.
   *
   * @returns the comment's and the release's ids.
   */
  async seed(): Promise<IGithubSeedIds> {
    await this.send('POST', `${repoPath}/pulls`, { title: 't', head: 'a', base: 'b' });
    await this.send('POST', `${repoPath}/issues/1/comments`, { body: 'v1' });
    await this.send('POST', `${repoPath}/releases`, { tag_name: 'v1' });
    return {
      commentId: String(this.api?.listComments('o', 'r', 1)[0]?.id),
      releaseId: String(this.api?.listReleases('o', 'r')[0]?.id),
    };
  }

  /**
   * Stops the fake, if one is running. Throws when a request reached no scripted route.
   *
   * @returns resolves once it is closed.
   */
  async stop(): Promise<void> {
    const running = this.api;
    this.api = undefined;
    await running?.stop();
  }
}
