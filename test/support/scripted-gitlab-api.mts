import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import type {
  IGitlabCall,
  IGitlabMergeRequest,
  IGitlabNote,
  IGitlabProjectState,
  IGitlabReply,
  IGitlabUser,
  IRecordedGitlabRequest,
  IScriptedGitlabApi,
  IScriptedGitlabFailure,
} from './interfaces/i-scripted-gitlab-api.js';
import { gitlabRoutes } from './scripted-gitlab-routes.mts';

/**
 * The scripted GitLab API: an in-process HTTP fake on `127.0.0.1` for the GitLab adapter (task 593).
 *
 * @remarks
 * It implements only what that adapter calls, below `/api/v4`, and records every request. Routes
 * and payload fields follow GitLab's REST documentation, read on 2026-11-14:
 * https://docs.gitlab.com/api/merge_requests/ (list, get, create, update),
 * https://docs.gitlab.com/api/notes/ (merge request notes: list, create, modify),
 * https://docs.gitlab.com/api/users/ (`GET /users?username=`, answers an array) and
 * https://docs.gitlab.com/api/rest/ (`page`, `per_page` default 20 and max 100). Unlike the GitHub
 * fake there is no machine-readable description to check the payloads against, so the shapes are
 * hand-written from that prose. Deliberate departures, all UNCONFIRMED against GitLab:
 * - the `PRIVATE-TOKEN` header is recorded but not enforced;
 * - an error body is `{ "message": string }` (only a 405 example shows it) and the statuses are
 *   400 for a missing required attribute and 404 for an unknown merge request or note;
 * - lists carry no pagination headers, and an invalid `per_page` or `page` falls back to the default;
 * - `state` is `opened` until a `state_event` closes or reopens it, and timestamps and `author`
 *   are not served;
 * - `501` for a request that reaches no route, which makes `stop()` throw.
 */

/** The only host the fake binds to and accepts as a base URL. */
const loopbackHost = '127.0.0.1';

/** The status of a request that reached no route. */
const unscriptedStatus = 501;

/** Raised when a base URL would leave the loopback, or when a request reached no scripted route. */
export class ScriptedGitlabApiError extends Error {}

/**
 * Refuses any base URL whose host is not the loopback address the fake binds to.
 *
 * @param baseUrl - the URL to check.
 * @throws ScriptedGitlabApiError when the URL is unparseable, not `http`, or not on `127.0.0.1`.
 */
export function assertLoopbackGitlabUrl(baseUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ScriptedGitlabApiError(`Refusing an unparseable GitLab base URL: ${baseUrl}`);
  }
  if (parsed.protocol !== 'http:' || parsed.hostname !== loopbackHost) {
    throw new ScriptedGitlabApiError(
      `Refusing a non-loopback GitLab base URL (only http://${loopbackHost} is allowed): ${baseUrl}`,
    );
  }
}

/**
 * Reads a whole request body as text.
 *
 * @param request - the request.
 * @returns the body.
 */
async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** The node:http implementation of the scripted GitLab API; use `startScriptedGitlabApi`. */
class ScriptedGitlabApi implements IScriptedGitlabApi {
  origin = '';

  private readonly recorded: IRecordedGitlabRequest[] = [];
  private readonly failures: IScriptedGitlabFailure[] = [];
  private readonly users: IGitlabUser[] = [];
  private readonly projects = new Map<string, IGitlabProjectState>();
  private readonly server: Server = createServer((request, response) => {
    this.handle(request, response).catch(() => {
      response.destroy();
    });
  });
  private stopping: Promise<void> | undefined;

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
    assertLoopbackGitlabUrl(this.origin);
  }

  /** @inheritdoc */
  seedUser(username: string): IGitlabUser {
    const user: IGitlabUser = { id: this.users.length + 1, username };
    this.users.push(user);
    return user;
  }

  /** @inheritdoc */
  listMergeRequests(projectPath: string): readonly IGitlabMergeRequest[] {
    return [...this.projectOf(projectPath).mergeRequests];
  }

  /** @inheritdoc */
  listNotes(projectPath: string, iid: number): readonly IGitlabNote[] {
    return [...(this.projectOf(projectPath).notesByIid.get(iid) ?? [])];
  }

  /** @inheritdoc */
  seedTree(projectPath: string, ref: string, paths: readonly string[]): void {
    this.projectOf(projectPath).filesByRef.set(ref, paths);
  }

  /** @inheritdoc */
  listRecordedRequests(): readonly IRecordedGitlabRequest[] {
    return [...this.recorded];
  }

  /** @inheritdoc */
  scriptFailure(failure: IScriptedGitlabFailure): void {
    this.failures.push(failure);
  }

  /** @inheritdoc */
  stop(): Promise<void> {
    return (this.stopping ??= this.close());
  }

  /**
   * Gets a project's state, creating it empty on first use.
   *
   * @param projectPath - the decoded `namespace/project` path.
   * @returns the state.
   */
  private projectOf(projectPath: string): IGitlabProjectState {
    const existing = this.projects.get(projectPath);
    if (existing !== undefined) {
      return existing;
    }
    const created: IGitlabProjectState = {
      mergeRequests: [],
      notesByIid: new Map(),
      filesByRef: new Map(),
    };
    this.projects.set(projectPath, created);
    return created;
  }

  /**
   * Reads, records, routes and answers one request.
   *
   * @param request - the request.
   * @param response - where the answer goes.
   */
  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const draft = await toRecordedRequest(request);
    const reply = this.dispatch(draft);
    this.recorded.push(reply === undefined ? { ...draft, isUnscripted: true } : draft);
    const answer = reply ?? {
      status: unscriptedStatus,
      body: { message: `Scripted GitLab API has no route for ${draft.method} ${draft.path}` },
    };
    response.writeHead(answer.status, {
      'content-type': 'application/json; charset=utf-8',
      connection: 'close',
    });
    response.end(JSON.stringify(answer.body));
  }

  /**
   * Answers a request from the first queued failure for it, else from the first route that matches.
   *
   * @param request - the request.
   * @returns the reply, or `undefined` when nothing is scripted for it.
   */
  private dispatch(request: IRecordedGitlabRequest): IGitlabReply | undefined {
    const index = this.failures.findIndex(
      (failure) => failure.method === request.method && failure.path === request.path,
    );
    if (index !== -1) {
      const [failure] = this.failures.splice(index, 1);
      return failure && { status: failure.status, body: { message: failure.message } };
    }
    for (const route of gitlabRoutes) {
      const match = route.method === request.method ? route.pattern.exec(request.path) : null;
      if (match !== null) {
        return route.handle(this.toCall(request, match.groups ?? {}));
      }
    }
    return undefined;
  }

  /**
   * Builds what a route handler is given.
   *
   * @param request - the request.
   * @param params - the route's captured path parameters; `project` is still percent-encoded.
   * @returns the call.
   */
  private toCall(
    request: IRecordedGitlabRequest,
    params: Readonly<Record<string, string | undefined>>,
  ): IGitlabCall {
    const projectPath = decodeURIComponent(params.project ?? '');
    return {
      origin: this.origin,
      project: this.projectOf(projectPath),
      projectPath,
      users: this.users,
      params,
      query: new URLSearchParams(request.rawQuery),
      request,
    };
  }

  /**
   * Drops every connection and closes the server, then throws when any request was unscripted.
   *
   * @returns resolves once closed, or rejects with the unscripted requests.
   * @throws ScriptedGitlabApiError naming each unscripted request.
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
      throw new ScriptedGitlabApiError(`Requests reached no scripted route: ${lines}`);
    }
  }
}

/**
 * Builds the log entry of a request, reading its body.
 *
 * @param request - the request.
 * @returns the entry, not yet marked unscripted.
 */
async function toRecordedRequest(request: IncomingMessage): Promise<IRecordedGitlabRequest> {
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
    bodyText: await readBody(request),
    isUnscripted: false,
  };
}

/**
 * Starts the scripted GitLab API on `127.0.0.1` and an ephemeral port.
 *
 * @remarks
 * Callers must `stop()` it on every path (an `afterEach`); `stop()` throws when a request reached
 * no route, so the test that made it fails loudly.
 *
 * @returns the running fake.
 */
export async function startScriptedGitlabApi(): Promise<IScriptedGitlabApi> {
  const api = new ScriptedGitlabApi();
  await api.listen();
  return api;
}
