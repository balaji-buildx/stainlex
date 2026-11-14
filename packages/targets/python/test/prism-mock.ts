/**
 * Test support of the target-python package (not shipped, not under `src/`): stainlex's own Prism,
 * started on a spec so a generated suite's requests are validated against it. It lives outside
 * `src/` because a target's source may not import the core or the mock server.
 */
import { createServer } from 'node:net';

import {
  ChildProcessService,
  childProcessKillGraceMs,
  EnvService,
} from '../../../core/src/index.js';
import { createMockServerModule, type IMockServerHandle } from '../../../mock-server/src/index.js';

export type { IMockServerHandle };

/** The loopback host Prism and the probe bind. */
const loopbackHost = '127.0.0.1';

/**
 * Finds a free TCP port on the loopback host, by binding port 0 and releasing it.
 *
 * @returns the port.
 */
async function findFreePort(): Promise<number> {
  const probe = createServer();
  const port = await new Promise<number>((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, loopbackHost, () => {
      const address = probe.address();
      if (address === null || typeof address === 'string') {
        reject(new Error('the probe did not bind a TCP port'));
        return;
      }
      resolve(address.port);
    });
  });
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

/**
 * Starts Prism on a spec, on a free port. Prism answers a request the spec refuses with 422, so a
 * generated test whose values the spec rejects fails.
 *
 * @param specPath - the OpenAPI spec.
 * @returns the running mock: its base URL and how to stop it.
 */
export async function startPrism(specPath: string): Promise<IMockServerHandle> {
  const processes = new ChildProcessService(new EnvService(), childProcessKillGraceMs);
  const { mockServer } = createMockServerModule(processes);
  return mockServer.start(specPath, await findFreePort());
}
