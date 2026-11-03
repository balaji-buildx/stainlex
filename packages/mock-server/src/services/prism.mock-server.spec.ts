import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { mockServerHost } from '@stainlex/sdk-model';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MockServerStartException } from '../exceptions/mock-server-start.exception.js';
import type { IMockServerHandle } from '../interfaces/i-mock-server-handle.js';
import { PrismMockServer } from './prism.mock-server.js';

const fixtureSpecPath = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/openapi.yml', import.meta.url),
);

/** Prism takes a few seconds to load the spec; the integration tests are given room for two 30 s starts. */
const integrationTimeoutMs = 70_000;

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

  /**
   * Starts a server on a port the operating system picks, so a mock already running on this machine
   * (a developer's own, on 4010) can never clash with it, and keeps it as the port's occupier.
   *
   * @param server - a net or HTTP server, not yet listening.
   * @returns the port it listens on.
   */
  async function occupyFreePort(server: Server): Promise<number> {
    occupiers.push(server);
    server.on('connection', (connection: Socket) => occupierConnections.push(connection));
    return new Promise<number>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, mockServerHost, () => {
        const address = server.address();
        if (address === null || typeof address === 'string') {
          reject(new Error('the occupier did not bind a TCP port'));
          return;
        }
        resolve(address.port);
      });
    });
  }

  /**
   * Finds a port that is free right now, by binding one and releasing it.
   */
  async function findFreePort(): Promise<number> {
    const probe = createServer();
    const port = await new Promise<number>((resolve, reject) => {
      probe.once('error', reject);
      probe.listen(0, mockServerHost, () => {
        const address = probe.address();
        if (address === null || typeof address === 'string') {
          reject(new Error('the probe did not bind a TCP port'));
          return;
        }
        resolve(address.port);
      });
    });
    await new Promise<void>((resolve) => {
      probe.close(() => {
        resolve();
      });
    });
    return port;
  }

  it(
    'PrismMockServer serves GET /accounts/acc_1 with status 200',
    { timeout: integrationTimeoutMs },
    async () => {
      const port = await findFreePort();
      const handle = await new PrismMockServer().start(fixtureSpecPath, port);
      openHandles.push(handle);

      // The fixture's security scheme is bearer, which Prism enforces.
      const response = await fetch(`${handle.baseUrl}/accounts/acc_1`, {
        headers: { Authorization: 'Bearer test' },
      });

      expect(handle.baseUrl).toBe(`http://${mockServerHost}:${port}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ id: expect.any(String) as string });
    },
  );

  it(
    'stops the process, so the port refuses connections afterwards',
    { timeout: integrationTimeoutMs },
    async () => {
      const handle = await new PrismMockServer().start(fixtureSpecPath, await findFreePort());

      await handle.stop();

      await expect(fetch(handle.baseUrl)).rejects.toThrow();
    },
  );

  it(
    'stays one process under NODE_ENV=production, so stopping it frees the port',
    { timeout: integrationTimeoutMs },
    async () => {
      // Prism's --multiprocess default follows NODE_ENV; a forked worker would keep serving.
      vi.stubEnv('NODE_ENV', 'production');
      try {
        const handle = await new PrismMockServer().start(fixtureSpecPath, await findFreePort());

        await handle.stop();

        await expect(fetch(handle.baseUrl)).rejects.toThrow();
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  it(
    'PrismMockServer rejects with MockServerStartException when the port is taken, before starting Prism',
    { timeout: integrationTimeoutMs },
    async () => {
      // A bare TCP server accepts the connection and never answers, which is the worst case for a
      // readiness poll: it must neither take the occupier for Prism nor wait on it forever.
      const port = await occupyFreePort(createServer());
      const startedAt = Date.now();

      const outcome = new PrismMockServer().start(fixtureSpecPath, port);

      await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
      await expect(outcome).rejects.toMatchObject({ code: 'mockServerStart', exitCode: 1, port });
      await expect(outcome).rejects.toThrow(String(port));
      expect(Date.now() - startedAt).toBeLessThan(10_000);
    },
  );

  it(
    'rejects, and does not take the foreign server for the mock, when an HTTP server already answers 200 on the port',
    { timeout: integrationTimeoutMs },
    async () => {
      let requestsSeen = 0;
      const foreignServer = createHttpServer((_request, response) => {
        requestsSeen += 1;
        response.statusCode = 200;
        response.end('not prism');
      });
      const port = await occupyFreePort(foreignServer);
      const startedAt = Date.now();

      const outcome = new PrismMockServer().start(fixtureSpecPath, port);

      await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
      await expect(outcome).rejects.toThrow(/already listening/);
      expect(Date.now() - startedAt).toBeLessThan(10_000);
      // It was refused before Prism was spawned, so nothing was ever asked of the foreign server.
      expect(requestsSeen).toBe(0);
    },
  );

  it(
    'rejects with the reason when the spec file does not exist',
    { timeout: integrationTimeoutMs },
    async () => {
      const outcome = new PrismMockServer().start(
        `${fixtureSpecPath}.missing`,
        await findFreePort(),
      );

      await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
      await expect(outcome).rejects.toThrow(/missing/);
      // The path is absolute; the CLI rewrites it relative to the workspace root (M59/M63).
      await expect(outcome).rejects.toMatchObject({
        reportedPaths: [`${fixtureSpecPath}.missing`],
      });
    },
  );

  it(
    'starts Prism a second time when the first start fails, and names both attempts when that fails too',
    { timeout: integrationTimeoutMs },
    async () => {
      const directory = mkdtempSync(join(tmpdir(), 'stainlex-prism-retry-'));
      const brokenSpecPath = join(directory, 'broken.yml');
      writeFileSync(brokenSpecPath, ['openapi: 3.0.3', 'paths: [unclosed', ''].join('\n'));
      try {
        const outcome = new PrismMockServer().start(brokenSpecPath, await findFreePort());

        await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
        await expect(outcome).rejects.toThrow(/after 2 attempts/);
        await expect(outcome).rejects.toMatchObject({ reportedPaths: [brokenSpecPath] });
      } finally {
        rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      }
    },
  );

  it(
    'killAll kills a running Prism synchronously, freeing its port',
    { timeout: integrationTimeoutMs },
    async () => {
      const mockServer = new PrismMockServer();
      const port = await findFreePort();
      const handle = await mockServer.start(fixtureSpecPath, port);

      mockServer.killAll();
      await handle.stop();

      await expect(fetch(`${handle.baseUrl}/accounts/acc_1`)).rejects.toThrow();
    },
  );
});
