import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { mockServerHost } from '@stainlex/sdk-model';
import { afterEach, describe, expect, it } from 'vitest';

import { shippedPrismEntry } from '../constants/shipped-prism-entry.constant.js';
import { MockServerStartException } from '../exceptions/mock-server-start.exception.js';
import type { ILaunchRequest } from '../interfaces/i-launch-request.js';
import type { ILaunchedProcess } from '../interfaces/i-launched-process.js';
import type { IMockServerHandle } from '../interfaces/i-mock-server-handle.js';
import type { IProcessLauncher } from '../ports/process-launcher.port.js';
import { PrismMockServer } from './prism.mock-server.js';

const fixtureSpecPath = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/openapi.yml', import.meta.url),
);

/** The mock-server package's own source, which must spawn nothing itself (G47-I6). */
const packageSourceDirectory = fileURLToPath(new URL('..', import.meta.url));

/** The line Prism prints once bound to its port, which the fake prints too. */
const listeningLine = 'Prism is listening on http://127.0.0.1\n';

/**
 * A launcher that starts no process. `answering` makes each launch an in-process HTTP server on the
 * requested port that prints Prism's listening line; otherwise each launch prints `failureOutput`
 * and exits at once. Real Prism, through the real launcher, is covered in `@stainlex/core`.
 */
class FakeProcessLauncher implements IProcessLauncher {
  readonly launches: ILaunchRequest[] = [];

  stops = 0;

  /**
   * @param answering - whether each launch serves the port.
   * @param failureOutput - what a launch that does not serve prints before it exits.
   */
  constructor(
    private readonly answering: boolean,
    private readonly failureOutput = '',
  ) {}

  /**
   * Records the request and fakes the process it asks for.
   */
  launch(request: ILaunchRequest): ILaunchedProcess {
    this.launches.push(request);
    return this.answering ? this.serve(request) : this.exitAtOnce();
  }

  /**
   * A process that has already exited, and printed `failureOutput`.
   */
  private exitAtOnce(): ILaunchedProcess {
    return {
      onOutput: (listener): void => {
        listener(this.failureOutput);
      },
      exited: Promise.resolve(),
      hasExited: () => true,
      stop: () => Promise.resolve(),
    };
  }

  /**
   * A process that serves the requested port until it is stopped.
   */
  private serve(request: ILaunchRequest): ILaunchedProcess {
    const port = Number(request.args[request.args.indexOf('--port') + 1]);
    const server = createHttpServer((_request, response) => {
      response.statusCode = 404;
      response.end();
    });
    let hasExited = false;
    let markExited = (): void => undefined;
    const exited = new Promise<void>((resolve) => {
      markExited = (): void => {
        hasExited = true;
        resolve();
      };
    });
    const listening = new Promise<void>((resolve) => {
      server.listen(port, mockServerHost, resolve);
    });
    return {
      onOutput: (listener): void => {
        void listening.then(() => {
          listener(listeningLine);
        });
      },
      exited,
      hasExited: () => hasExited,
      stop: async (): Promise<void> => {
        this.stops += 1;
        server.closeAllConnections();
        await new Promise<void>((resolve) => {
          server.close(() => {
            resolve();
          });
        });
        markExited();
      },
    };
  }
}

/**
 * Lists every non-spec TypeScript file under a directory.
 *
 * @param directory - where to start.
 * @returns their absolute paths.
 */
function listSourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.ts') && !path.endsWith('.spec.ts'))
    .map((path) => join(directory, path));
}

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

  it('starts and stops through the launcher it is given', async () => {
    const launcher = new FakeProcessLauncher(true);
    const port = await findFreePort();

    const handle = await new PrismMockServer(launcher).start(fixtureSpecPath, port);
    await handle.stop();

    expect(handle.baseUrl).toBe(`http://${mockServerHost}:${port}`);
    expect(launcher.launches).toHaveLength(1);
    expect(launcher.launches[0]).toMatchObject({ command: process.execPath, environment: {} });
    expect(launcher.launches[0]?.args.slice(1)).toEqual([
      'mock',
      fixtureSpecPath,
      '--host',
      mockServerHost,
      '--port',
      String(port),
      '--multiprocess=false',
    ]);
    expect(launcher.launches[0]?.args[0]).toMatch(/prism-cli[\\/]dist[\\/]index\.js$/);
    expect(launcher.stops).toBe(1);
    await expect(fetch(handle.baseUrl)).rejects.toThrow();
  });

  it('launches the Prism in the toolchain modules directory when it holds one (M6 task 596)', async () => {
    const modulesDirectory = mkdtempSync(join(tmpdir(), 'stainlex-prism-modules-'));
    const entry = join(modulesDirectory, '@stoplight', 'prism-cli', 'dist', 'index.js');
    mkdirSync(dirname(entry), { recursive: true });
    writeFileSync(entry, '');
    const launcher = new FakeProcessLauncher(true);
    try {
      const handle = await new PrismMockServer(launcher, () => modulesDirectory).start(
        fixtureSpecPath,
        await findFreePort(),
      );
      await handle.stop();

      expect(launcher.launches[0]?.args[0]).toBe(entry);
    } finally {
      rmSync(modulesDirectory, { recursive: true, force: true });
    }
  });

  it('starts Prism from the shipped copy when the bundle has one', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'stainlex-prism-shipped-'));
    const shippedPrism = join(directory, 'prism', 'prism.cjs');
    const toolchainEntry = join(
      directory,
      'node_modules',
      '@stoplight',
      'prism-cli',
      'dist',
      'index.js',
    );
    for (const entry of [shippedPrism, toolchainEntry]) {
      mkdirSync(dirname(entry), { recursive: true });
      writeFileSync(entry, '');
    }
    const launcher = new FakeProcessLauncher(true);
    try {
      const handle = await new PrismMockServer(
        launcher,
        () => join(directory, 'node_modules'),
        shippedPrism,
      ).start(fixtureSpecPath, await findFreePort());
      await handle.stop();

      expect(launcher.launches[0]?.args[0]).toBe(shippedPrism);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('never takes a Prism outside the repository for the shipped copy, and falls back to the installed one', async () => {
    // A fake checkout inside a temp directory: `<temp>/repository/packages/mock-server/src/services/`,
    // with a stray Prism at the checkout's parent, `<temp>/prism/prism.cjs`, where a lookup climbing out
    // of `dist/tree/` would land (review of task 1106). Nothing is written outside the temp directory.
    const directory = mkdtempSync(join(tmpdir(), 'stainlex-prism-outside-'));
    const moduleUrl = pathToFileURL(
      join(
        directory,
        'repository',
        'packages',
        'mock-server',
        'src',
        'services',
        'prism.mock-server.ts',
      ),
    );
    const strayEntry = join(directory, shippedPrismEntry);
    mkdirSync(dirname(strayEntry), { recursive: true });
    writeFileSync(strayEntry, '');
    // The shipped-copy lookup, derived as the server derives it: `dist/tree/` is four levels up.
    const shippedPrism = join(fileURLToPath(new URL('../../../../', moduleUrl)), shippedPrismEntry);
    const launcher = new FakeProcessLauncher(true);
    try {
      const handle = await new PrismMockServer(launcher, () => null, shippedPrism).start(
        fixtureSpecPath,
        await findFreePort(),
      );
      await handle.stop();

      expect(shippedPrism.startsWith(join(directory, 'repository'))).toBe(true);
      expect(launcher.launches[0]?.args[0]).not.toBe(strayEntry);
      expect(launcher.launches[0]?.args[0]).toMatch(/prism-cli[\\/]dist[\\/]index\.js$/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('imports no spawn: every process goes through the launcher', () => {
    const spawningFiles = listSourceFiles(packageSourceDirectory).filter((path) =>
      /['"](?:node:)?child_process['"]/.test(readFileSync(path, 'utf8')),
    );

    expect(spawningFiles).toEqual([]);
  });

  it('PrismMockServer rejects with MockServerStartException when the port is taken, before starting Prism', async () => {
    // A bare TCP server accepts the connection and never answers, which is the worst case for a
    // readiness poll: it must neither take the occupier for Prism nor wait on it forever.
    const port = await occupyFreePort(createServer());
    const launcher = new FakeProcessLauncher(true);
    const startedAt = Date.now();

    const outcome = new PrismMockServer(launcher).start(fixtureSpecPath, port);

    await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
    await expect(outcome).rejects.toMatchObject({ code: 'mockServerStart', exitCode: 1, port });
    await expect(outcome).rejects.toThrow(String(port));
    expect(Date.now() - startedAt).toBeLessThan(10_000);
    expect(launcher.launches).toEqual([]);
  });

  it('rejects, and does not take the foreign server for the mock, when an HTTP server already answers 200 on the port', async () => {
    let requestsSeen = 0;
    const foreignServer = createHttpServer((_request, response) => {
      requestsSeen += 1;
      response.statusCode = 200;
      response.end('not prism');
    });
    const port = await occupyFreePort(foreignServer);
    const launcher = new FakeProcessLauncher(true);

    const outcome = new PrismMockServer(launcher).start(fixtureSpecPath, port);

    await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
    await expect(outcome).rejects.toThrow(/already listening/);
    // It was refused before Prism was launched, so nothing was ever asked of the foreign server.
    expect(requestsSeen).toBe(0);
    expect(launcher.launches).toEqual([]);
  });

  it('rejects with the reason when the spec file does not exist', async () => {
    const launcher = new FakeProcessLauncher(true);

    const outcome = new PrismMockServer(launcher).start(
      `${fixtureSpecPath}.missing`,
      await findFreePort(),
    );

    await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
    await expect(outcome).rejects.toThrow(/missing/);
    // The path is absolute; the CLI rewrites it relative to the workspace root (M59/M63).
    await expect(outcome).rejects.toMatchObject({
      reportedPaths: [`${fixtureSpecPath}.missing`],
    });
    expect(launcher.launches).toEqual([]);
  });

  it('starts Prism a second time when the first start fails, and names the last attempt when that fails too', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'stainlex-prism-retry-'));
    const brokenSpecPath = join(directory, 'broken.yml');
    writeFileSync(brokenSpecPath, ['openapi: 3.0.3', 'paths: [unclosed', ''].join('\n'));
    const launcher = new FakeProcessLauncher(false, 'Prism could not parse broken.yml');
    try {
      const outcome = new PrismMockServer(launcher).start(brokenSpecPath, await findFreePort());

      await expect(outcome).rejects.toBeInstanceOf(MockServerStartException);
      await expect(outcome).rejects.toThrow(/after 2 attempts/);
      await expect(outcome).rejects.toThrow(/exited during start-up\.\nPrism could not parse/);
      await expect(outcome).rejects.toMatchObject({ reportedPaths: [brokenSpecPath] });
      expect(launcher.launches).toHaveLength(2);
    } finally {
      rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
});
