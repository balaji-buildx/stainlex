import { createServer, type Server, type Socket } from 'node:net';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { MockServerStartException } from '../exceptions/mock-server-start.exception.js';
import type { IMockServerHandle } from '../interfaces/i-mock-server-handle.js';
import { PrismMockServer } from './prism.mock-server.js';

const fixtureSpecPath = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/openapi.yml', import.meta.url),
);

/** Prism takes a few seconds to load the spec; the integration tests are given room for it. */
const integrationTimeoutMs = 20_000;

/** The default port of `scripts/mock`, which the port-taken test occupies. */
const defaultMockPort = 4010;

/** A port the serving test uses, so it never meets whatever holds the default one. */
const servingPort = 4011;

describe('PrismMockServer', () => {
  const openHandles: IMockServerHandle[] = [];
  const occupiers: Server[] = [];
  const occupierConnections: Socket[] = [];

  afterEach(async () => {
    await Promise.all(openHandles.splice(0).map((handle) => handle.stop()));
    // A server's close waits for its open connections, and the probes' never end by themselves.
    occupierConnections.splice(0).forEach((connection) => connection.destroy());
    await Promise.all(
      occupiers.splice(0).map(
        (occupier) =>
          new Promise<void>((resolve) => {
            occupier.close(() => {
              resolve();
            });
          }),
      ),
    );
  });

  it(
    'PrismMockServer serves GET /accounts/acc_1 with status 200',
    { timeout: integrationTimeoutMs },
    async () => {
      const handle = await new PrismMockServer().start(fixtureSpecPath, servingPort);
      openHandles.push(handle);

      // The fixture's security scheme is bearer, which Prism enforces.
      const response = await fetch(`${handle.baseUrl}/accounts/acc_1`, {
        headers: { Authorization: 'Bearer test' },
      });

      expect(handle.baseUrl).toBe(`http://127.0.0.1:${servingPort}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ id: expect.any(String) as string });
    },
  );

  it(
    'stops the process, so the port refuses connections afterwards',
    { timeout: integrationTimeoutMs },
    async () => {
      const handle = await new PrismMockServer().start(fixtureSpecPath, servingPort);

      await handle.stop();

      await expect(fetch(handle.baseUrl)).rejects.toThrow();
    },
  );

  it(
    'PrismMockServer rejects with MockServerStartException when 4010 is taken, within 10 s',
    { timeout: integrationTimeoutMs },
    async () => {
      // A bare TCP server accepts the connection and never answers, which is the worst case for a
      // readiness poll: it must neither take the occupier for Prism nor wait on it forever.
      const occupier = createServer((connection) => occupierConnections.push(connection));
      occupiers.push(occupier);
      await new Promise<void>((resolve) => {
        occupier.listen(defaultMockPort, '127.0.0.1', resolve);
      });
      const startedAt = Date.now();

      const outcome = new PrismMockServer().start(fixtureSpecPath, defaultMockPort);

      await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
      await expect(outcome).rejects.toMatchObject({ code: 'mockServerStart', exitCode: 1 });
      expect(Date.now() - startedAt).toBeLessThan(10_000);
    },
  );

  it(
    'rejects with the reason when the spec file does not exist',
    { timeout: integrationTimeoutMs },
    async () => {
      const outcome = new PrismMockServer().start(`${fixtureSpecPath}.missing`, servingPort);

      await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
      await expect(outcome).rejects.toThrow(/missing/);
    },
  );
});
