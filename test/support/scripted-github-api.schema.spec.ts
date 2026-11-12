import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { IReferenceFixture } from '../reference/interfaces/i-reference-fixture.js';
import type {
  IJsonValue,
  IOpenApiDocument,
  IOpenApiOperation,
} from './interfaces/i-openapi-document.js';
import type { IGithubAnswer, IScriptedGithubApi } from './interfaces/i-scripted-github-api.js';
import {
  checkAgainstSchema,
  resolveParameter,
  resolveResponse,
  resolveSchema,
} from './openapi-schema-check.mts';
import { servedGithubRoutes, startScriptedGithubApi } from './scripted-github-api.mts';

/** The reference fixture that pins GitHub's OpenAPI description (task 567, ruling ON-41). */
const fixtureName = 'github-rest-api-description-e4d3628f';

/** The fetch command that fills the cache. */
const fetchCommand = `pnpm reference:fetch ${fixtureName}`;

/** The repository every call below uses. */
const repoPath = '/repos/o/r';

/**
 * The paths the fake departs on, skipped by the payload check.
 *
 * DEPARTURE: the description requires `head.repo` and `base.repo` to be full repository objects (about
 * ninety required fields); the fake serves `null`, and a test below asserts exactly that.
 */
const exemptPaths: readonly string[] = [
  '$.head.repo',
  '$.base.repo',
  '$[].head.repo',
  '$[].base.repo',
];

/**
 * The error statuses the fake answers with that an operation does not declare in the description.
 * Each is the generic `404` every GitHub endpoint can answer; the check holds the body to the
 * description's `basic-error` schema instead.
 */
const undeclaredErrorStatuses: Readonly<Record<string, readonly number[]>> = {
  'pulls/update': [404],
  'pulls/request-reviewers': [404],
  'issues/update-comment': [404],
  'repos/upload-release-asset': [404],
};

/** The create operations whose body the description marks fields required on: id, method, path. */
const createOperations: ReadonlyArray<readonly [string, string, string]> = [
  ['pulls/create', 'POST', `${repoPath}/pulls`],
  ['issues/create-comment', 'POST', `${repoPath}/issues/1/comments`],
  ['repos/create-release', 'POST', `${repoPath}/releases`],
];

describe('the scripted GitHub API against the pinned OpenAPI description', () => {
  let document: IOpenApiDocument;
  let api: IScriptedGithubApi | undefined;

  beforeAll(() => {
    const referenceRoot = join(import.meta.dirname, '..', 'reference');
    const fixture = JSON.parse(
      readFileSync(join(referenceRoot, fixtureName, 'reference.json'), 'utf8'),
    ) as IReferenceFixture;
    const [pin] = fixture.tests.files;
    const cached = join(referenceRoot, '.cache', fixture.tests.cacheDirectory, pin?.path ?? '');
    if (!existsSync(cached)) {
      throw new Error(
        `The pinned GitHub OpenAPI description is not cached at ${cached}. Run: ${fetchCommand}`,
      );
    }
    const bytes = readFileSync(cached);
    if (createHash('sha256').update(bytes).digest('hex') !== pin?.sha256) {
      throw new Error(`The cached description does not match its pin. Run: ${fetchCommand}`);
    }
    document = JSON.parse(bytes.toString('utf8')) as IOpenApiDocument;
  });

  afterEach(async () => {
    await api?.stop();
    api = undefined;
  });

  /**
   * Finds an operation of the description by its id.
   *
   * @param operationId - the `operationId`.
   * @returns the operation.
   */
  function findOperation(operationId: string): IOpenApiOperation {
    const found = Object.values(document.paths)
      .flatMap((item) => Object.values(item))
      .find((operation) => operation.operationId === operationId);
    if (found === undefined) {
      throw new Error(`${operationId} is not in the pinned description.`);
    }
    return found;
  }

  /**
   * Sends a request to the fake, starting it on the first call of a test.
   *
   * @param method - the HTTP method.
   * @param path - the path and query.
   * @param body - the JSON body, when there is one.
   * @param contentType - the `Content-Type`; JSON by default.
   * @returns the status and the parsed body.
   */
  async function send(
    method: string,
    path: string,
    body?: IJsonValue,
    contentType = 'application/json',
  ): Promise<IGithubAnswer> {
    api ??= await startScriptedGithubApi();
    const response = await fetch(`${api.origin}${path}`, {
      method,
      headers: { 'content-type': contentType },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, payload: (await response.json()) as IJsonValue };
  }

  /**
   * Checks one answer against the description: its status is declared (or a named departure) and its
   * body matches the declared schema.
   *
   * @param operationId - the operation answered.
   * @param answer - the status and parsed body.
   */
  function expectAnswerMatches(operationId: string, answer: IGithubAnswer): void {
    const declared = findOperation(operationId).responses[String(answer.status)];
    if (declared === undefined) {
      expect(
        undeclaredErrorStatuses[operationId] ?? [],
        `${operationId} ${String(answer.status)}`,
      ).toContain(answer.status);
      const basicError = document.components.schemas['basic-error'] ?? {};
      expect(
        checkAgainstSchema({ document, exemptPaths: [] }, basicError, answer.payload, '$'),
      ).toEqual([]);
      return;
    }
    const media = Object.values(resolveResponse(document, declared).content ?? {})[0];
    if (media?.schema !== undefined) {
      expect(
        checkAgainstSchema({ document, exemptPaths }, media.schema, answer.payload, '$'),
      ).toEqual([]);
    }
  }

  it.each(servedGithubRoutes.map((route) => [route.operationId, route] as const))(
    'serves %s on a route the description has, with the same method and operationId',
    (operationId, route) => {
      const item = document.paths[`/repos/{owner}/{repo}${route.template}`];

      expect(item?.[route.method.toLowerCase()]?.operationId).toBe(operationId);
    },
  );

  it('answers every route with a status and body the description declares', async () => {
    const collected = new Map<string, IGithubAnswer>();
    collected.set(
      'pulls/create',
      await send('POST', `${repoPath}/pulls`, { title: 't', head: 'a', base: 'b' }),
    );
    collected.set('pulls/list', await send('GET', `${repoPath}/pulls`));
    collected.set(
      'pulls/update',
      await send('PATCH', `${repoPath}/pulls/1`, { title: 'new', state: 'closed' }),
    );
    collected.set(
      'pulls/request-reviewers',
      await send('POST', `${repoPath}/pulls/1/requested_reviewers`, {
        reviewers: ['ann'],
        team_reviewers: ['core'],
      }),
    );
    collected.set(
      'issues/create-comment',
      await send('POST', `${repoPath}/issues/1/comments`, { body: 'v1' }),
    );
    collected.set('issues/list-comments', await send('GET', `${repoPath}/issues/1/comments`));
    const commentId = String(api?.listComments('o', 'r', 1)[0]?.id);
    collected.set(
      'issues/update-comment',
      await send('PATCH', `${repoPath}/issues/comments/${commentId}`, { body: 'v2' }),
    );
    collected.set(
      'repos/create-release',
      await send('POST', `${repoPath}/releases`, { tag_name: 'v1' }),
    );
    collected.set('repos/get-release-by-tag', await send('GET', `${repoPath}/releases/tags/v1`));
    const releaseId = String(api?.listReleases('o', 'r')[0]?.id);
    const upload = await fetch(
      `${api?.origin}${repoPath}/releases/${releaseId}/assets?name=sdk.tgz`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/octet-stream' },
        body: 'bytes',
      },
    );
    collected.set('repos/upload-release-asset', {
      status: upload.status,
      payload: (await upload.json()) as IJsonValue,
    });

    expect([...collected.keys()].sort()).toEqual(
      servedGithubRoutes.map((route) => route.operationId).sort(),
    );
    for (const [operationId, answer] of collected) {
      expect(answer.status, operationId).toBeLessThan(300);
      expectAnswerMatches(operationId, answer);
    }
  });

  it('answers the failure paths with bodies the description declares', async () => {
    await send('POST', `${repoPath}/pulls`, { title: 't', head: 'a', base: 'b' });
    await send('POST', `${repoPath}/releases`, { tag_name: 'v1' });
    const failures: ReadonlyArray<
      readonly [string, number, string, string, IJsonValue | undefined]
    > = [
      ['pulls/create', 422, 'POST', `${repoPath}/pulls`, { title: 't', head: 'a', base: 'b' }],
      ['pulls/create', 422, 'POST', `${repoPath}/pulls`, { title: 't', base: 'b' }],
      ['pulls/update', 404, 'PATCH', `${repoPath}/pulls/9`, {}],
      ['pulls/request-reviewers', 404, 'POST', `${repoPath}/pulls/9/requested_reviewers`, {}],
      ['pulls/request-reviewers', 422, 'POST', `${repoPath}/pulls/1/requested_reviewers`, {}],
      ['issues/update-comment', 404, 'PATCH', `${repoPath}/issues/comments/9`, { body: 'x' }],
      ['issues/create-comment', 422, 'POST', `${repoPath}/issues/1/comments`, {}],
      ['repos/create-release', 422, 'POST', `${repoPath}/releases`, { tag_name: 'v1' }],
      ['repos/get-release-by-tag', 404, 'GET', `${repoPath}/releases/tags/nope`, undefined],
    ];
    for (const [operationId, expectedStatus, method, path, body] of failures) {
      const answer = await send(method, path, body);

      expect(answer.status, `${operationId} ${path}`).toBe(expectedStatus);
      expectAnswerMatches(operationId, answer);
    }
  });

  it.each(createOperations)(
    '%s requires exactly the fields the description requires',
    async (operationId, method, path) => {
      const bodySchema = Object.values(findOperation(operationId).requestBody?.content ?? {})[0]
        ?.schema;
      const required = resolveSchema(document, bodySchema ?? {}).required ?? [];

      expect(required.length).toBeGreaterThan(0);
      expect(
        (
          await send(
            method,
            path,
            Object.fromEntries(required.map((field): [string, string] => [field, 'x'])),
          )
        ).status,
      ).toBe(201);
      for (const omitted of required) {
        const partial = required
          .filter((field) => field !== omitted)
          .map((field): [string, string] => [field, 'y']);

        expect(
          (await send(method, path, Object.fromEntries(partial))).status,
          `without ${omitted}`,
        ).toBe(422);
      }
    },
  );

  it('requires the upload name, as the description marks it required', async () => {
    const nameParameter = (findOperation('repos/upload-release-asset').parameters ?? [])
      .map((parameter) => resolveParameter(document, parameter))
      .find((parameter) => parameter.name === 'name');
    const release = await send('POST', `${repoPath}/releases`, { tag_name: 'v1' });
    const releaseId = String(api?.listReleases('o', 'r')[0]?.id);
    const unnamed = await send(
      'POST',
      `${repoPath}/releases/${releaseId}/assets`,
      undefined,
      'application/octet-stream',
    );

    expect(nameParameter).toMatchObject({ in: 'query', required: true });
    expect(release.status).toBe(201);
    expect(unnamed.status).toBe(422);
  });

  describe('deliberate departures from GitHub, named', () => {
    it('serves asset uploads on its own origin, where GitHub uses uploads.github.com', async () => {
      const upload = findOperation('repos/upload-release-asset');
      await send('POST', `${repoPath}/releases`, { tag_name: 'v1' });

      expect(upload.servers?.map((server) => server.url)).toEqual(['https://uploads.github.com']);
      expect(api?.listReleases('o', 'r')[0]?.upload_url.startsWith(api.origin)).toBe(true);
    });

    it('records the Authorization header but does not enforce it', async () => {
      api = await startScriptedGithubApi();
      const unauthenticated = await fetch(`${api.origin}${repoPath}/pulls`);
      const authenticated = await fetch(`${api.origin}${repoPath}/pulls`, {
        headers: { authorization: 'Bearer scripted-token' },
      });

      expect([unauthenticated.status, authenticated.status]).toEqual([200, 200]);
      expect(api.listRecordedRequests().map((request) => request.headers.authorization)).toEqual([
        undefined,
        'Bearer scripted-token',
      ]);
    });

    it('serves null for head.repo and base.repo, where the description requires a repository', async () => {
      await send('POST', `${repoPath}/pulls`, { title: 't', head: 'a', base: 'b' });
      const pull = api?.listPulls('o', 'r')[0];

      expect([pull?.head.repo, pull?.base.repo]).toEqual([null, null]);
    });
  });
});
