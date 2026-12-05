import { fileURLToPath } from 'node:url';

import { editionRegistry } from '@stainlex/config';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { createConformanceModule } from '../conformance.module.js';
import type { IDivergence } from '../interfaces/i-divergence.js';
import type { ILoadedScenario } from '../interfaces/i-loaded-scenario.js';

const shippedScenariosRoot = fileURLToPath(new URL('../../scenarios/', import.meta.url));
const shippedFixturesRoot = fileURLToPath(new URL('../../fixtures/', import.meta.url));
const pythonEditions = editionRegistry
  .filter(({ scope }) => scope === 'python')
  .map(({ edition }) => edition);
const { scenarioLoaderService } = createConformanceModule(
  createSourcePositionsModule().yamlSourceService,
  // This spec runs no driver; a scenario run would reject.
  { run: () => Promise.reject(new Error('this spec runs no driver')) },
);

/** The Python request line of a call (`O _base_client.py:1003@b90fe1f`). */
const requestLinePrefix = 'Sending HTTP Request: ';

/**
 * Loads the shipped scenarios and returns one.
 *
 * @param key - `<row>/<id>`.
 * @returns the loaded scenario.
 */
async function loadShipped(key: string): Promise<ILoadedScenario> {
  const loaded = await scenarioLoaderService.loadAll(
    shippedScenariosRoot,
    shippedFixturesRoot,
    new Map([
      ['python', { buildVariants: ['default'], runVariants: ['sync', 'async'] }],
      ['typescript', { buildVariants: ['default'], runVariants: ['default'] }],
    ]),
  );
  const found = loaded.find(({ row, id }) => `${row}/${id}` === key);
  return found ?? expect.unreachable(`no shipped scenario ${key}`);
}

/**
 * Finds a scenario's one `python` divergence.
 *
 * @param scenario - the loaded scenario.
 * @returns its `python` divergence.
 */
function pythonDivergenceOf({ scenario }: ILoadedScenario): IDivergence {
  const divergences = scenario.divergences.filter(({ target }) => target === 'python');
  expect(divergences).toHaveLength(1);
  return divergences[0] ?? expect.unreachable('no python divergence');
}

describe('the Python divergences of the shipped scenarios (M5a task 424)', () => {
  it('there are two Python editions, and f12-acceptance-5 expects the Python retry key under both', async () => {
    expect(pythonEditions).toHaveLength(2);

    const loaded = await loadShipped('idempotency/f12-acceptance-5');
    const divergence = pythonDivergenceOf(loaded);

    expect(divergence.editions).toEqual(pythonEditions);
    expect(divergence.expect.requests[0]?.headers).toEqual({
      'idempotency-key': { pattern: '^stainless-python-retry-' },
    });
    expect(divergence.expect.requests.slice(1)).toEqual(loaded.scenario.expect.requests.slice(1));
    expect(divergence.expect.outcomes).toEqual(loaded.scenario.expect.outcomes);
  });

  it.each([
    ['escapeHatches/f18-acceptance-4', 'GET https://api.conformance.invalid/accounts/acc_1'],
    [
      'escapeHatches/f18-log-query-api-key',
      'GET https://api.conformance.invalid/records/search?api_key=***',
    ],
    [
      'escapeHatches/f18-log-oauth-token-request',
      'POST https://auth.conformance.invalid/oauth/token',
    ],
  ])(
    '%s diverges for Python under both editions: its request line, and the same absences',
    async (key, requestLine) => {
      const loaded = await loadShipped(key);
      const divergence = pythonDivergenceOf(loaded);

      expect(divergence.editions).toEqual(pythonEditions);
      expect(divergence.expect.requests).toEqual(loaded.scenario.expect.requests);
      expect(divergence.expect.outcomes).toEqual(loaded.scenario.expect.outcomes);
      expect(divergence.expect.logs?.present).toEqual([`${requestLinePrefix}${requestLine}`]);
      expect(divergence.expect.logs?.absent).toEqual(loaded.scenario.expect.logs?.absent);
    },
  );

  it.each([
    ['errors/f16-acceptance-2', ["Error code: 404 - {'message': 'no such card'}"]],
    [
      'errors/f16-message-forms',
      [
        "Error code: 404 - {'message': {'code': 1}}",
        "Error code: 404 - {'detail': 'x'}",
        'Error code: 404',
        'oops',
      ],
    ],
  ])(
    '%s diverges for Python under both editions (task 425): its status messages, and no request ID compared (M7 parity round 3)',
    async (key, messages) => {
      const loaded = await loadShipped(key);
      const divergence = pythonDivergenceOf(loaded);

      expect(divergence.editions).toEqual(pythonEditions);
      expect(divergence.expect.requests).toEqual(loaded.scenario.expect.requests);
      expect(divergence.expect.outcomes).toEqual(
        loaded.scenario.expect.outcomes.map((outcome, index) => ({
          error: { ...outcome.error, requestID: undefined, message: { equals: messages[index] } },
        })),
      );
      expect(divergence.expect.outcomes.every(({ error }) => error?.requestID === undefined)).toBe(
        true,
      );
    },
  );

  it.each([
    'escapeHatches/f18-acceptance-5-a',
    'timeouts/f12-acceptance-6',
    'serialisation/f19-query-null-omitted',
    'uploads/f15-acceptance-4',
    'uploads/f15-null-in-form',
  ])('%s diverges for Python under both editions (task 425), with its outcomes', async (key) => {
    const loaded = await loadShipped(key);
    const divergence = pythonDivergenceOf(loaded);

    expect(divergence.editions).toEqual(pythonEditions);
    expect(divergence.expect.outcomes).toEqual(
      key === 'uploads/f15-null-in-form'
        ? [{ result: { id: 'file_1' } }]
        : loaded.scenario.expect.outcomes,
    );
  });

  it('f15-acceptance-4 expects the same parts for Python, the text part first', async () => {
    const loaded = await loadShipped('uploads/f15-acceptance-4');
    const divergence = pythonDivergenceOf(loaded);
    const reversedParts = loaded.scenario.expect.requests.map((request) =>
      [...(request.body?.multipart ?? [])].reverse(),
    );

    expect(divergence.expect.requests.map((request) => request.body?.multipart)).toEqual(
      reversedParts,
    );
  });

  it('errors/f16-acceptance-4 does not apply to the sync Python client only (task 425)', async () => {
    const loaded = await loadShipped('errors/f16-acceptance-4');

    expect(loaded.scenario.targetExceptions).toEqual([
      expect.objectContaining({ target: 'python', kind: 'notApplicable', runVariant: 'sync' }),
    ]);
  });

  it('errors/f16-acceptance-4 aborts after 1000 ms, against a route that never answers, so the request is in flight on a loaded machine (task 426)', async () => {
    const { scenario } = await loadShipped('errors/f16-acceptance-4');

    expect(scenario.calls).toEqual([expect.objectContaining({ abortAfterMs: 1000 })]);
    expect(scenario.routes.map(({ responses }) => responses.map(({ action }) => action))).toEqual([
      ['hang'],
    ]);
  });
});
