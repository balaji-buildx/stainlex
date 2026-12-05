import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import type {
  IGithubIssueComment,
  IGithubPull,
  IGithubRelease,
  IGithubRepoState,
  IGithubReply,
  IGithubRoute,
  IRecordedGithubRequest,
  IScriptedGithubApi,
  IScriptedGithubFailure,
} from './interfaces/i-scripted-github-api.js';
import type { IGithubTreeSeed } from './interfaces/i-scripted-github-tree.js';
import { commentRoutes } from './scripted-github-comment-routes.mts';
import { commitRoutes } from './scripted-github-commit-routes.mts';
import { fixedTimestamp } from './scripted-github-payloads.mts';
import { pullRoutes } from './scripted-github-pull-routes.mts';
import { releaseRoutes } from './scripted-github-release-routes.mts';
import { treeRoutes } from './scripted-github-tree-routes.mts';
import { errorReply } from './scripted-github-replies.mts';

/**
 * The scripted GitHub API: an in-process HTTP fake on `127.0.0.1` for the forge work of M6 (F37-F40).
 *
 * @remarks
 * It implements only what the GitHub REST adapter (task 568) calls, and records every request.
 * Every route and payload shape follows GitHub's OpenAPI description, pinned by
 * `test/reference/github-rest-api-description-e4d3628f/reference.json` (`github/rest-api-description`
 * at commit `e4d3628f`, retrieved 2026-11-12; cache file
 * `descriptions/api.github.com/api.github.com.json`, fetched by `pnpm reference:fetch`). Each route
 * names its `operationId` in that file, and `scripted-github-api.schema.spec.ts` checks the routes
 * and every payload against it. Nothing here is copied from GitHub's prose.
 *
 * Deliberate departures, each asserted by that spec:
 * - asset uploads are served on the fake's own origin, where GitHub uses `uploads.github.com`;
 * - the `Authorization` header is recorded but not enforced;
 * - `head.repo` and `base.repo` are `null`, where the schema requires a full repository object;
 * - `404` on `pulls/update`, `pulls/request-reviewers`, `issues/update-comment` and
 *   `repos/upload-release-asset`, which the description does not declare;
 * - `400` for a body that is not JSON (every route that reads one) and for an asset
 *   upload with no `Content-Type`, which the description does not declare;
 * - `501` for a request that reaches no route, which is not an API answer at all and makes `stop()`
 *   throw;
 * - an invalid or non-positive `per_page` or `page` falls back to the default, as GitHub does, and
 *   `per_page` is capped at 100;
 * - timestamps are one fixed instant, ids and node ids are counters, and lists page by `per_page`
 *   and `page` with a `link` header and nothing more.
 */

/** The only host the fake binds to and accepts as a base URL. */
const loopbackHost = '127.0.0.1';

/** The status of a request that reached no route. */
const unscriptedStatus = 501;

/** Every route, below `/repos/{owner}/{repo}`; the spec checks each against the pinned description. */
export const servedGithubRoutes: readonly IGithubRoute[] = [
  ...pullRoutes,
  ...commitRoutes,
  ...commentRoutes,
  ...releaseRoutes,
  ...treeRoutes,
];

/** Matches `/repos/{owner}/{repo}` and the rest of the path. */
const repoPathPattern = /^\/repos\/(?<owner>[^/]+)\/(?<repo>[^/]+)(?<rest>\/.*)$/;

/** Raised when a base URL would leave the loopback, or when a request reached no scripted route. */
export class ScriptedGithubApiError extends Error {}

/**
 * Refuses any base URL whose host is not the loopback address the fake binds to.
 *
 * @remarks
 * Adapter specs call it on the base URL they hand the adapter, so a mistake that points a test at a
 * real forge fails before any request leaves the machine.
 *
 * @param baseUrl - the URL to check.
 * @throws ScriptedGithubApiError when the URL is unparseable, not `http`, or not on `127.0.0.1`.
 */
export function assertLoopbackBaseUrl(baseUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ScriptedGithubApiError(`Refusing an unparseable GitHub base URL: ${baseUrl}`);
  }
  if (parsed.protocol !== 'http:' || parsed.hostname !== loopbackHost) {
    throw new ScriptedGithubApiError(
      `Refusing a non-loopback GitHub base URL (only http://${loopbackHost} is allowed): ${baseUrl}`,
    );
  }
}

/**
 * Reads a whole request body.
 *
 * @param request - the request.
 * @returns the body bytes.
 */
async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

/**
 * The node:http implementation of the scripted GitHub API.
 *
 * @remarks
 * Use `startScriptedGithubApi`. State is per repository (`owner/repo`), created on first use, and
 * every answer carries `connection: close`.
 */
class ScriptedGithubApi implements IScriptedGithubApi {
  origin = '';

  private readonly recorded: IRecordedGithubRequest[] = [];
  private readonly failures: IScriptedGithubFailure[] = [];
  private readonly repos = new Map<string, IGithubRepoState>();
  private readonly server: Server = createServer((request, response) => {
    this.handle(request, response).catch(() => {
      response.destroy();
    });
  });
  private stopping: Promise<void> | undefined;
  private resolveTip: ((branch: string) => string) | undefined;

  /** The login each mapped bearer token acts as. */
  private readonly loginByToken = new Map<string, string>();

  /**
   * Binds the server to the loopback on an ephemeral port.
   *
   * @returns resolves once it is listening and `origin` is set.
   */
  async listen(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(0, loopbackHost, resolve);
    });
    // A server listening on a TCP host always reports an `AddressInfo`, never a pipe name or null.
    const { port } = this.server.address() as AddressInfo;
    this.origin = `http://${loopbackHost}:${port}`;
    assertLoopbackBaseUrl(this.origin);
  }

  /** @inheritdoc */
  listRecordedRequests(): readonly IRecordedGithubRequest[] {
    return [...this.recorded];
  }

  /** @inheritdoc */
  scriptFailure(failure: IScriptedGithubFailure): void {
    this.failures.push(failure);
  }

  /** @inheritdoc */
  trackBranchTips(resolveTip: (branch: string) => string): void {
    this.resolveTip = resolveTip;
  }

  /** @inheritdoc */
  listPulls(owner: string, repo: string): readonly IGithubPull[] {
    return [...this.repoStateOf(`${owner}/${repo}`).pulls];
  }

  /** @inheritdoc */
  listComments(owner: string, repo: string, issueNumber: number): readonly IGithubIssueComment[] {
    return [...(this.repoStateOf(`${owner}/${repo}`).commentsByNumber.get(issueNumber) ?? [])];
  }

  /** @inheritdoc */
  listReleases(owner: string, repo: string): readonly IGithubRelease[] {
    return [...this.repoStateOf(`${owner}/${repo}`).releases];
  }

  /** @inheritdoc */
  authenticateAs(token: string, login: string): void {
    this.loginByToken.set(token, login);
  }

  /** @inheritdoc */
  mergePull(owner: string, repo: string, pullNumber: number, mergeCommitSha: string): void {
    const pull = this.repoStateOf(`${owner}/${repo}`).pulls.find(
      (candidate) => candidate.number === pullNumber,
    );
    if (pull === undefined) {
      throw new ScriptedGithubApiError(`No pull request ${String(pullNumber)} in ${owner}/${repo}`);
    }
    pull.state = 'closed';
    pull.merged = true;
    pull.closed_at = fixedTimestamp;
    pull.merged_at = fixedTimestamp;
    pull.merge_commit_sha = mergeCommitSha;
  }

  /** @inheritdoc */
  seedTree(owner: string, repo: string, revision: string, seed: IGithubTreeSeed): void {
    this.repoStateOf(`${owner}/${repo}`).trees.set(revision, seed);
  }

  /** @inheritdoc */
  stop(): Promise<void> {
    return (this.stopping ??= this.close());
  }

  /**
   * Gets a repository's state, creating it empty on first use.
   *
   * @param repoName - `owner/repo`.
   * @returns the state.
   */
  private repoStateOf(repoName: string): IGithubRepoState {
    const existing = this.repos.get(repoName);
    if (existing !== undefined) {
      return existing;
    }
    const created: IGithubRepoState = {
      nextNumber: 1,
      nextObjectId: 1,
      pulls: [],
      commentsByNumber: new Map<number, IGithubIssueComment[]>(),
      releases: [],
      trees: new Map<string, IGithubTreeSeed>(),
    };
    this.repos.set(repoName, created);
    return created;
  }

  /**
   * Reads, records, routes and answers one request.
   *
   * @param request - the request.
   * @param response - where the answer goes.
   */
  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const draft = await this.toRecordedRequest(request);
    const reply = this.dispatch(draft);
    this.recorded.push(reply === undefined ? { ...draft, isUnscripted: true } : draft);
    const answer =
      reply ??
      errorReply(
        unscriptedStatus,
        `Scripted GitHub API has no route for ${draft.method} ${draft.path}`,
      );
    response.writeHead(answer.status, {
      'content-type': 'application/json; charset=utf-8',
      connection: 'close',
      ...answer.headers,
    });
    response.end(JSON.stringify(answer.body));
  }

  /**
   * Builds the log entry of a request, reading its body.
   *
   * @param request - the request.
   * @returns the entry, not yet marked unscripted.
   */
  private async toRecordedRequest(request: IncomingMessage): Promise<IRecordedGithubRequest> {
    const body = await readBody(request);
    const target = request.url ?? '';
    const queryStart = target.indexOf('?');
    const headers: Record<string, string> = {};
    for (const [name, values] of Object.entries(request.headersDistinct)) {
      headers[name] = (values ?? []).join(', ');
    }
    return {
      method: request.method ?? '',
      path: queryStart === -1 ? target : target.slice(0, queryStart),
      rawQuery: queryStart === -1 ? '' : target.slice(queryStart + 1),
      headers,
      bodyText: body.toString('utf8'),
      bodyBytes: body.byteLength,
      isUnscripted: false,
    };
  }

  /**
   * Takes the first queued failure for the request's method and path.
   *
   * @param request - the request.
   * @returns the failure, now spent, or `undefined` when none is queued for it.
   */
  private takeScriptedFailure(request: IRecordedGithubRequest): IScriptedGithubFailure | undefined {
    const index = this.failures.findIndex(
      (failure) => failure.method === request.method && failure.path === request.path,
    );
    return index === -1 ? undefined : this.failures.splice(index, 1)[0];
  }

  /**
   * Answers a request from the first queued failure for its route, else from the route itself.
   *
   * @param request - the request.
   * @returns the reply, or `undefined` when nothing is scripted for it.
   */
  private dispatch(request: IRecordedGithubRequest): IGithubReply | undefined {
    const failure = this.takeScriptedFailure(request);
    if (failure !== undefined) {
      return errorReply(failure.status, failure.message, failure.errors);
    }
    const { owner, repo, rest } = repoPathPattern.exec(request.path)?.groups ?? {};
    if (owner === undefined || repo === undefined || rest === undefined) {
      return undefined;
    }
    return this.routeRepoRequest(request, owner, repo, rest);
  }

  /**
   * Answers a request on `/repos/{owner}/{repo}` from the first route that matches it.
   *
   * @param request - the request.
   * @param owner - the repository owner.
   * @param repo - the repository name.
   * @param rest - the path after the repository.
   * @returns the reply, or `undefined` when no route matches.
   */
  private routeRepoRequest(
    request: IRecordedGithubRequest,
    owner: string,
    repo: string,
    rest: string,
  ): IGithubReply | undefined {
    for (const route of servedGithubRoutes) {
      const match = route.method === request.method ? route.pattern.exec(rest) : null;
      if (match !== null) {
        const repoState = this.repoStateOf(`${owner}/${repo}`);
        this.followBranchTips(repoState);
        return route.handle({
          origin: this.origin,
          repoState,
          owner,
          repoName: `${owner}/${repo}`,
          actorLogin: this.resolveActorLogin(request, owner),
          params: match.groups ?? {},
          query: new URLSearchParams(request.rawQuery),
          request,
        });
      }
    }
    return undefined;
  }

  /**
   * Finds who a request acts as, from its bearer token.
   *
   * @param request - the request.
   * @param owner - the repository's owner, who any unmapped token acts as.
   * @returns the login.
   */
  private resolveActorLogin(request: IRecordedGithubRequest, owner: string): string {
    const token = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    return this.loginByToken.get(token) ?? owner;
  }

  /**
   * Points each open pull request's head at its branch's tip, when a resolver was given.
   *
   * @param repoState - the repository's state, changed in place.
   */
  private followBranchTips(repoState: IGithubRepoState): void {
    const resolveTip = this.resolveTip;
    if (resolveTip === undefined) {
      return;
    }
    for (const pull of repoState.pulls.filter((candidate) => candidate.state === 'open')) {
      pull.head = { ...pull.head, sha: resolveTip(pull.head.ref) };
    }
  }

  /**
   * Drops every connection and closes the server, then throws when any request was unscripted.
   *
   * @returns resolves once closed, or rejects with the unscripted requests.
   * @throws ScriptedGithubApiError naming each unscripted request.
   */
  private async close(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      this.server.close((error) => {
        if (error === undefined) {
          resolve();
          return;
        }
        reject(error);
      });
    });
    const unscripted = this.recorded.filter((request) => request.isUnscripted);
    if (unscripted.length > 0) {
      const lines = unscripted.map((request) => `${request.method} ${request.path}`).join(', ');
      throw new ScriptedGithubApiError(`Requests reached no scripted route: ${lines}`);
    }
  }
}

/**
 * Starts the scripted GitHub API on `127.0.0.1` and an ephemeral port.
 *
 * @remarks
 * Callers must `stop()` it on every path (an `afterEach`). A request that reaches no route, and no
 * scripted failure, is answered 501 and recorded as unscripted, and `stop()` then throws, so the
 * test that made it fails loudly.
 *
 * @returns the running fake.
 */
export async function startScriptedGithubApi(): Promise<IScriptedGithubApi> {
  const api = new ScriptedGithubApi();
  await api.listen();
  return api;
}
