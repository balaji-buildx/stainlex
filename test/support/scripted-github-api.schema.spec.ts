import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { IJsonValue, IOpenApiDocument } from './interfaces/i-openapi-document.js';
import type { IGithubAnswer, IGithubRequestCase } from './interfaces/i-scripted-github-api.js';
import { GithubFakeClient, repoPath } from './github-fake-client.mts';
import {
  declaredBodyNames,
  declaredQueryNames,
  exemptPaths,
  expectAnswerMatches,
  findOperation,
  loadPinnedDescription,
} from './github-description-checks.mts';
import { checkAgainstSchema, resolveParameter, resolveSchema } from './openapi-schema-check.mts';
import { servedGithubRoutes } from './scripted-github-api.mts';
import { pullListStates, pullUpdateStates } from './scripted-github-pull-routes.mts';

/**
 * The create operations whose body the description marks fields required on.
 */
const createOperations: readonly IGithubRequestCase[] = [
  { operationId: 'pulls/create', status: 201, method: 'POST', path: `${repoPath}/pulls` },
  {
    operationId: 'issues/create-comment',
    status: 201,
    method: 'POST',
    path: `${repoPath}/issues/1/comments`,
  },
  {
    operationId: 'repos/create-release',
    status: 201,
    method: 'POST',
    path: `${repoPath}/releases`,
  },
];

/** A tree no one seeded, which the description declares a `404` for. */
const missingTreeCase: IGithubRequestCase = {
  operationId: 'git/get-tree',
  status: 404,
  method: 'GET',
  path: `${repoPath}/git/trees/absent?recursive=1`,
};

/** A body the fake cannot parse. */
const notJson = '{not json';

/**
 * Merges pull request 1 as a fixed commit, then lists the pull requests associated with it.
 *
 * @param client - the client of the running fake.
 * @returns the answer.
 */
async function listMergedPull(client: GithubFakeClient): Promise<IGithubAnswer> {
  const mergeCommit = 'm'.repeat(40);
  client.api?.mergePull('o', 'r', 1, mergeCommit);
  return client.send('GET', `${repoPath}/commits/${mergeCommit}/pulls`);
}

/**
 * Seeds one tree, then lists it recursively.
 *
 * @param client - the client of the running fake.
 * @returns the answer.
 */
async function getSeededTree(client: GithubFakeClient): Promise<IGithubAnswer> {
  client.api?.seedTree('o', 'r', 'main', { paths: ['src/acme/version.py'], isTruncated: false });
  return client.send('GET', `${repoPath}/git/trees/main?recursive=1`);
}

describe('the scripted GitHub API against the pinned OpenAPI description', () => {
  let document: IOpenApiDocument;
  const client = new GithubFakeClient();

  beforeAll(() => {
    document = loadPinnedDescription();
  });

  afterEach(async () => {
    await client.stop();
  });

  it.each(servedGithubRoutes.map((route) => [route.operationId, route] as const))(
    'serves %s on a route the description has, with the same method and operationId',
    (operationId, route) => {
      const item = document.paths[`/repos/{owner}/{repo}${route.template}`];

      expect(item?.[route.method.toLowerCase()]?.operationId).toBe(operationId);
    },
  );

  it.each(servedGithubRoutes.map((route) => [route.operationId, route] as const))(
    'reads only query parameters and body fields the description names for %s',
    (operationId, route) => {
      const operation = findOperation(document, operationId);

      expect(declaredQueryNames(document, operation)).toEqual(
        expect.arrayContaining([...route.readsQuery]),
      );
      expect(declaredBodyNames(document, operation)).toEqual(
        expect.arrayContaining([...route.readsBody]),
      );
    },
  );

  it('accepts exactly the state values the description enumerates', () => {
    const listState = resolveParameter(
      document,
      findOperation(document, 'pulls/list').parameters?.find(
        (parameter) => resolveParameter(document, parameter).name === 'state',
      ) ?? {},
    );
    const updateSchema = Object.values(
      findOperation(document, 'pulls/update').requestBody?.content ?? {},
    )[0]?.schema;
    const updateState = resolveSchema(document, updateSchema ?? {}).properties?.state;

    expect([...pullListStates]).toEqual(listState.schema?.enum);
    expect([...pullUpdateStates]).toEqual(updateState?.enum);
  });

  it('answers every route with a status and body the description declares', async () => {
    const collected = new Map<string, IGithubAnswer>();
    collected.set(
      'pulls/create',
      await client.send('POST', `${repoPath}/pulls`, { title: 't', head: 'a', base: 'b' }),
    );
    collected.set('pulls/list', await client.send('GET', `${repoPath}/pulls`));
    collected.set(
      'pulls/update',
      await client.send('PATCH', `${repoPath}/pulls/1`, { title: 'new', state: 'closed' }),
    );
    collected.set(
      'pulls/request-reviewers',
      await client.send('POST', `${repoPath}/pulls/1/requested_reviewers`, {
        reviewers: ['ann'],
        team_reviewers: ['core'],
      }),
    );
    collected.set('repos/list-pull-requests-associated-with-commit', await listMergedPull(client));
    collected.set('git/get-tree', await getSeededTree(client));
    collected.set(
      'issues/create-comment',
      await client.send('POST', `${repoPath}/issues/1/comments`, { body: 'v1' }),
    );
    collected.set(
      'issues/list-comments',
      await client.send('GET', `${repoPath}/issues/1/comments`),
    );
    const commentId = String(client.api?.listComments('o', 'r', 1)[0]?.id);
    collected.set(
      'issues/update-comment',
      await client.send('PATCH', `${repoPath}/issues/comments/${commentId}`, { body: 'v2' }),
    );
    collected.set(
      'repos/create-release',
      await client.send('POST', `${repoPath}/releases`, { tag_name: 'v1' }),
    );
    collected.set(
      'repos/get-release-by-tag',
      await client.send('GET', `${repoPath}/releases/tags/v1`),
    );
    const releaseId = String(client.api?.listReleases('o', 'r')[0]?.id);
    collected.set(
      'repos/upload-release-asset',
      await client.sendRaw(
        'POST',
        `${repoPath}/releases/${releaseId}/assets?name=sdk.tgz`,
        'bytes',
        'application/octet-stream',
      ),
    );

    expect([...collected.keys()].sort()).toEqual(
      servedGithubRoutes.map((route) => route.operationId).sort(),
    );
    for (const [operationId, answer] of collected) {
      expect(answer.status, operationId).toBeLessThan(300);
      expectAnswerMatches(document, operationId, answer);
    }
  });

  it('answers the declared failure paths with bodies the description declares', async () => {
    const { commentId, releaseId } = await client.seed();
    const json = (body: IJsonValue): string => JSON.stringify(body);
    const failures: IGithubRequestCase[] = [
      missingTreeCase,
      {
        operationId: 'pulls/create',
        status: 422,
        method: 'POST',
        path: `${repoPath}/pulls`,
        text: json({ title: 't', head: 'a', base: 'b' }),
      },
      {
        operationId: 'pulls/create',
        status: 422,
        method: 'POST',
        path: `${repoPath}/pulls`,
        text: json({ title: 't', base: 'b' }),
      },
      {
        operationId: 'pulls/list',
        status: 422,
        method: 'GET',
        path: `${repoPath}/pulls?state=bogus`,
      },
      {
        operationId: 'pulls/update',
        status: 422,
        method: 'PATCH',
        path: `${repoPath}/pulls/1`,
        text: json({ state: 'bogus' }),
      },
      {
        operationId: 'pulls/request-reviewers',
        status: 422,
        method: 'POST',
        path: `${repoPath}/pulls/1/requested_reviewers`,
        text: json({}),
      },
      {
        operationId: 'issues/update-comment',
        status: 422,
        method: 'PATCH',
        path: `${repoPath}/issues/comments/${commentId}`,
        text: json({}),
      },
      {
        operationId: 'issues/create-comment',
        status: 422,
        method: 'POST',
        path: `${repoPath}/issues/1/comments`,
        text: json({}),
      },
      {
        operationId: 'repos/create-release',
        status: 422,
        method: 'POST',
        path: `${repoPath}/releases`,
        text: json({ tag_name: 'v1' }),
      },
      {
        operationId: 'repos/get-release-by-tag',
        status: 404,
        method: 'GET',
        path: `${repoPath}/releases/tags/nope`,
      },
      {
        operationId: 'repos/upload-release-asset',
        status: 422,
        method: 'POST',
        path: `${repoPath}/releases/${releaseId}/assets`,
        text: 'x',
        contentType: 'application/octet-stream',
      },
    ];
    await client.sendRaw(
      'POST',
      `${repoPath}/releases/${releaseId}/assets?name=a.tgz`,
      'x',
      'application/octet-stream',
    );
    failures.push({
      operationId: 'repos/upload-release-asset',
      status: 422,
      method: 'POST',
      path: `${repoPath}/releases/${releaseId}/assets?name=a.tgz`,
      text: 'x',
      contentType: 'application/octet-stream',
    });
    for (const failure of failures) {
      const answer = await client.sendRaw(
        failure.method,
        failure.path,
        failure.text,
        failure.contentType,
      );

      expect(answer.status, `${failure.operationId} ${failure.path}`).toBe(failure.status);
      expect(
        findOperation(document, failure.operationId).responses[String(failure.status)],
      ).toBeDefined();
      expectAnswerMatches(document, failure.operationId, answer);
    }
  });

  describe('deliberate departures from GitHub, named', () => {
    it('answers statuses the description does not declare for an operation, each as a basic-error', async () => {
      const { commentId, releaseId } = await client.seed();
      const undeclared: readonly IGithubRequestCase[] = [
        {
          operationId: 'pulls/update',
          status: 404,
          method: 'PATCH',
          path: `${repoPath}/pulls/9`,
          text: '{}',
        },
        {
          operationId: 'pulls/request-reviewers',
          status: 404,
          method: 'POST',
          path: `${repoPath}/pulls/9/requested_reviewers`,
          text: '{}',
        },
        {
          operationId: 'issues/update-comment',
          status: 404,
          method: 'PATCH',
          path: `${repoPath}/issues/comments/999`,
          text: '{"body":"x"}',
        },
        {
          operationId: 'repos/upload-release-asset',
          status: 404,
          method: 'POST',
          path: `${repoPath}/releases/999/assets?name=x`,
          text: 'x',
          contentType: 'application/octet-stream',
        },
        {
          operationId: 'pulls/create',
          status: 400,
          method: 'POST',
          path: `${repoPath}/pulls`,
          text: notJson,
        },
        {
          operationId: 'pulls/update',
          status: 400,
          method: 'PATCH',
          path: `${repoPath}/pulls/1`,
          text: notJson,
        },
        {
          operationId: 'pulls/request-reviewers',
          status: 400,
          method: 'POST',
          path: `${repoPath}/pulls/1/requested_reviewers`,
          text: notJson,
        },
        {
          operationId: 'issues/create-comment',
          status: 400,
          method: 'POST',
          path: `${repoPath}/issues/1/comments`,
          text: notJson,
        },
        {
          operationId: 'issues/update-comment',
          status: 400,
          method: 'PATCH',
          path: `${repoPath}/issues/comments/${commentId}`,
          text: notJson,
        },
        {
          operationId: 'repos/create-release',
          status: 400,
          method: 'POST',
          path: `${repoPath}/releases`,
          text: notJson,
        },
        {
          operationId: 'repos/upload-release-asset',
          status: 400,
          method: 'POST',
          path: `${repoPath}/releases/${releaseId}/assets?name=n.tgz`,
          contentType: null,
        },
      ];
      for (const departure of undeclared) {
        const answer = await client.sendRaw(
          departure.method,
          departure.path,
          departure.text,
          departure.contentType,
        );

        expect(answer.status, `${departure.operationId} ${departure.path}`).toBe(departure.status);
        expect(
          findOperation(document, departure.operationId).responses[String(departure.status)],
        ).toBeUndefined();
        expectAnswerMatches(document, departure.operationId, answer);
      }
    });

    it('answers a request to an unscripted route 501, with a basic-error body, and fails stop()', async () => {
      const answer = await client.sendRaw('DELETE', `${repoPath}/pulls/1`);
      expect(answer.status).toBe(501);
      expect(
        checkAgainstSchema(
          { document, exemptPaths },
          document.components.schemas['basic-error'] ?? {},
          answer.payload,
          '$',
        ),
      ).toEqual([]);
      await expect(client.stop()).rejects.toThrow(/DELETE/);
    });

    it('serves asset uploads on its own origin, where GitHub uses uploads.github.com', async () => {
      const upload = findOperation(document, 'repos/upload-release-asset');
      await client.send('POST', `${repoPath}/releases`, { tag_name: 'v1' });

      expect(upload.servers?.map((server) => server.url)).toEqual(['https://uploads.github.com']);
      expect(client.api?.listReleases('o', 'r')[0]?.upload_url.startsWith(client.api.origin)).toBe(
        true,
      );
    });

    it('records the Authorization header but does not enforce it', async () => {
      const unauthenticated = await client.send('GET', `${repoPath}/pulls`);
      const authenticated = await fetch(`${client.api?.origin}${repoPath}/pulls`, {
        headers: { authorization: 'Bearer scripted-token' },
      });

      expect([unauthenticated.status, authenticated.status]).toEqual([200, 200]);
      expect(
        client.api?.listRecordedRequests().map((request) => request.headers.authorization),
      ).toEqual([undefined, 'Bearer scripted-token']);
    });

    it('serves null for head.repo and base.repo, where the description requires a repository', async () => {
      await client.send('POST', `${repoPath}/pulls`, { title: 't', head: 'a', base: 'b' });
      const pull = client.api?.listPulls('o', 'r')[0];

      expect([pull?.head.repo, pull?.base.repo]).toEqual([null, null]);
    });
  });

  it.each(createOperations)(
    '$operationId requires exactly the fields the description requires',
    async ({ operationId, method, path }) => {
      const bodySchema = Object.values(
        findOperation(document, operationId).requestBody?.content ?? {},
      )[0]?.schema;
      const required = resolveSchema(document, bodySchema ?? {}).required ?? [];

      expect(required.length).toBeGreaterThan(0);
      expect(
        (
          await client.send(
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
          (await client.send(method, path, Object.fromEntries(partial))).status,
          `without ${omitted}`,
        ).toBe(422);
      }
    },
  );

  it('requires the upload name, as the description marks it required', () => {
    const nameParameter = (findOperation(document, 'repos/upload-release-asset').parameters ?? [])
      .map((parameter) => resolveParameter(document, parameter))
      .find((parameter) => parameter.name === 'name');

    expect(nameParameter).toMatchObject({ in: 'query', required: true });
  });

  describe('paging', () => {
    it('serves a Link header the description declares, pointing at the next page', async () => {
      for (const body of ['a', 'b', 'c']) {
        await client.send('POST', `${repoPath}/issues/1/comments`, { body });
      }
      const firstPage = await client.send('GET', `${repoPath}/issues/1/comments?per_page=2`);
      const lastPage = await client.send('GET', `${repoPath}/issues/1/comments?per_page=2&page=2`);

      expect(
        Object.keys(
          findOperation(document, 'issues/list-comments').responses['200']?.headers ?? {},
        ),
      ).toContain('Link');
      expect(firstPage.link).toMatch(/^<http:\/\/127\.0\.0\.1:\d+\/[^>]*page=2[^>]*>; rel="next"$/);
      expect(lastPage.link).toBeNull();
      expectAnswerMatches(document, 'issues/list-comments', firstPage);
    });

    it.each(['per_page=abc', 'per_page=0', 'page=0', 'page=-1', 'page=1.5'])(
      'falls back to the defaults for %s, never an empty page',
      async (query) => {
        await client.send('POST', `${repoPath}/issues/1/comments`, { body: 'a' });
        const answer = await client.send('GET', `${repoPath}/issues/1/comments?${query}`);

        expect(answer.status).toBe(200);
        expect((answer.payload as readonly IJsonValue[]).length).toBe(1);
      },
    );
  });
});
