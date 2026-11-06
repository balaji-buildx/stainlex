import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import {
  createMockServerModule,
  type IMockServer,
  type IMockServerHandle,
} from '@stainlex/mock-server';
import { mockServerHost } from '@stainlex/sdk-model';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { childProcessKillGraceMs } from '../constants/child-process-kill-grace.constant.js';
import { ChildProcessService } from './child-process.service.js';
import { EnvService } from './env.service.js';

const fixtureSpecPath = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/openapi.yml', import.meta.url),
);

/** Prism takes a few seconds to load the spec; each test is given room for two 30 s starts. */
const integrationTimeoutMs = 70_000;

/** How long a killed Prism has to free its port: far above a kill, far below the case's timeout. */
const refusalTimeoutMs = 10_000;

/**
 * Finds a port that is free right now, by binding one and releasing it, so a mock already running on
 * this machine (a developer's own, on 4010) can never clash with the test's.
 *
 * @returns the port.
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

/**
 * Waits until nothing answers on a server's origin any more, or the time runs out.
 *
 * @param baseUrl - the server's origin.
 * @returns whether it stopped answering within 10 s.
 */
async function waitUntilRefused(baseUrl: string): Promise<boolean> {
  const deadline = Date.now() + refusalTimeoutMs;
  while (Date.now() < deadline) {
    const isAnswering = await fetch(baseUrl, { signal: AbortSignal.timeout(500) }).then(
      () => true,
      () => false,
    );
    if (!isAnswering) {
      return true;
    }
    await delay(100);
  }
  return false;
}

/**
 * Real Prism, started the way `createStainlexCore` binds it: the mock-server module over the one
 * `ChildProcessService` (G47-I6), so `stop` and `kill` reach it with its whole process tree.
 */
describe('Prism through the one process service', () => {
  const openHandles: IMockServerHandle[] = [];
  let childProcessService: ChildProcessService;
  let mockServer: IMockServer;

  beforeEach(() => {
    childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs);
    ({ mockServer } = createMockServerModule(childProcessService));
  });

  afterEach(async () => {
    await Promise.all(openHandles.splice(0).map((handle) => handle.stop()));
    // Whatever a failed case left running, Prism still starting included.
    childProcessService.killAllNow();
  });

  it('serves GET /accounts/acc_1 with status 200', { timeout: integrationTimeoutMs }, async () => {
    const port = await findFreePort();
    const handle = await mockServer.start(fixtureSpecPath, port);
    openHandles.push(handle);

    // The fixture's security scheme is bearer, which Prism enforces.
    const response = await fetch(`${handle.baseUrl}/accounts/acc_1`, {
      headers: { Authorization: 'Bearer test' },
    });

    expect(handle.baseUrl).toBe(`http://${mockServerHost}:${port}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: expect.any(String) as string });
  });

  it(
    'stops the process, so the port refuses connections afterwards',
    { timeout: integrationTimeoutMs },
    async () => {
      const handle = await mockServer.start(fixtureSpecPath, await findFreePort());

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
        const handle = await mockServer.start(fixtureSpecPath, await findFreePort());

        await handle.stop();

        await expect(fetch(handle.baseUrl)).rejects.toThrow();
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  it(
    'killAllNow() on the process service kills a running Prism, freeing its port',
    { timeout: integrationTimeoutMs },
    async () => {
      const handle = await mockServer.start(fixtureSpecPath, await findFreePort());
      openHandles.push(handle);

      childProcessService.killAllNow();

      // No handle.stop() here: only killAllNow can free the port before the deadline.
      expect(await waitUntilRefused(handle.baseUrl)).toBe(true);
    },
  );
});
