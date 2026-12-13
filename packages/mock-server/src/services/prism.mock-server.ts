import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { mockServerHost } from '@stainlex/sdk-model';

import { shippedPrismEntry } from '../constants/shipped-prism-entry.constant.js';
import { MockServerStartException } from '../exceptions/mock-server-start.exception.js';
import type { IMockServerHandle } from '../interfaces/i-mock-server-handle.js';
import type { IPrismProcess } from '../interfaces/i-prism-process.js';
import type { IMockServer } from '../ports/mock-server.port.js';
import type { IProcessLauncher } from '../ports/process-launcher.port.js';

/**
 * How long one start of Prism has to answer a request before it is given up: stainlex's own value,
 * of the order of `remoteReferenceLimits.timeoutMs`, so a loaded CI runner does not fail a target's
 * check step for a slow start (review I7, ruling F-a).
 */
const startLimitMs = 30_000;

/** How many times Prism is started before the start fails: once, then one retry (ruling F-a). */
const startAttempts = 2;

/** The pause between two readiness probes. */
const probeIntervalMs = 100;

/** How long one readiness probe may wait, so a listener that never answers cannot stall the poll. */
const probeTimeoutMs = 500;

/** The line Prism prints once it is bound to its port, which an unrelated server never prints. */
const listeningMessage = 'Prism is listening';

/** How much of Prism's output is kept for an error message. */
const outputTailChars = 2000;

/**
 * Keeps Prism in one process. Its `--multiprocess` default is on when `NODE_ENV` is `production`,
 * and then a forked worker holds the port: stopping the process stainlex started would leave the
 * worker serving, and the port taken.
 */
const multiprocessDisabledFlag = '--multiprocess=false';

/** Prism's entry point inside its package. The package declares no `exports`, so the path resolves. */
const prismBinSpecifier = '@stoplight/prism-cli/dist/index.js';

/**
 * Where the CLI's bundle ships Prism (release 0.1, task 1106): `shippedPrismEntry` under `dist/tree/`,
 * as `resolveGrammarWasmPath` finds the grammar files. The bundle points this file's `import.meta.url`
 * at its own place under `dist/tree/`, mirroring `packages/mock-server/src/services/`, so `dist/tree/`
 * is four levels up; in a source checkout the same path is the repository root, which has no such
 * file, so Prism is resolved from its package instead. The lookup never leaves the repository.
 */
const shippedPrismBin = join(
  fileURLToPath(new URL('../../../../', import.meta.url)),
  shippedPrismEntry,
);

/**
 * Runs Prism, the open-source OpenAPI mock server, as a child process on `127.0.0.1` (F35, D11).
 *
 * @remarks
 * Prism is launched through the {@link IProcessLauncher} it is given, never spawned here, with
 * `process.execPath` and the entry point the CLI's bundle ships or stainlex's own installation holds,
 * never through a shell or `npx`, so Windows and Linux behave the same and nothing is downloaded
 * (P8). Its environment is stainlex's own, as the launcher builds it.
 *
 * A start is refused up front when something already accepts connections on the port. After the
 * spawn the server counts as started only when Prism has printed its own "listening" line, an HTTP
 * request to the port is answered, and Prism is still running, so a server that was already on the
 * port, or one that took it between the check and the spawn, is never mistaken for the mock: Prism
 * exits on the clash and never prints the line. Prism's output is kept in a bounded buffer, because
 * it logs every request.
 *
 * Stopping Prism is the launcher's tree kill, which is bounded. The launcher tracks every process it
 * starts until it exits, so an interrupted run's `stop` and `kill` reach a Prism still starting too
 * (G47-I6).
 */
export class PrismMockServer implements IMockServer {
  /**
   * @param processLauncher - starts Prism's process and stops it with its process tree.
   * @param resolveModulesDirectory - names a `node_modules` directory searched for Prism before
   *   stainlex's own installation (the action on a CI runner, M6 task 596), or `null` for none. Asked
   *   at each start, so a directory named after this server was made is still found.
   * @param shippedPrism - the bundled Prism the CLI's bundle ships, searched before both (task 1106);
   *   the bundle's own `dist/tree/prism/prism.cjs` by default.
   */
  constructor(
    private readonly processLauncher: IProcessLauncher,
    private readonly resolveModulesDirectory: () => string | null = () => null,
    private readonly shippedPrism: string = shippedPrismBin,
  ) {}

  /**
   * Starts Prism for a spec and waits until it answers.
   *
   * @param specPath - the spec file, YAML or JSON.
   * @param port - the port, on `127.0.0.1`.
   * @returns a handle that stops the process.
   * @throws MockServerStartException when the spec file is missing, the port already accepts
   *   connections, Prism cannot be found, or both starts fail: Prism exits during start-up or does
   *   not answer within 30 s.
   * @remarks
   * A start that fails is retried once, after the port is checked again, so one slow start on a
   * loaded machine does not fail the run. The error names the last start's reason and output.
   */
  async start(specPath: string, port: number): Promise<IMockServerHandle> {
    if (!existsSync(specPath)) {
      throw new MockServerStartException(port, `the spec file ${specPath} does not exist`, [
        specPath,
      ]);
    }
    const baseUrl = `http://${mockServerHost}:${port}`;
    let failure = '';
    for (let attempt = 1; attempt <= startAttempts; attempt += 1) {
      if (await this.isPortInUse(port)) {
        throw new MockServerStartException(port, 'something is already listening on that port');
      }
      const prism = this.launch(specPath, port);
      const reason = await this.waitUntilAnswering(baseUrl, prism);
      if (reason === null) {
        return { baseUrl, stop: (): Promise<void> => prism.launched.stop() };
      }
      await prism.launched.stop();
      failure = `${reason}\n${prism.readOutputTail()}`.trimEnd();
    }
    throw new MockServerStartException(
      port,
      `Prism did not start after ${String(startAttempts)} attempts. ${failure}`,
      [specPath],
    );
  }

  /**
   * Launches Prism and starts keeping the tail of its output.
   */
  private launch(specPath: string, port: number): IPrismProcess {
    const launched = this.processLauncher.launch({
      command: process.execPath,
      args: [
        this.resolvePrismBin(port),
        'mock',
        specPath,
        '--host',
        mockServerHost,
        '--port',
        String(port),
        multiprocessDisabledFlag,
      ],
      cwd: process.cwd(),
      environment: {},
    });
    let outputTail = '';
    let hasListened = false;
    launched.onOutput((chunk) => {
      outputTail = `${outputTail}${chunk}`.slice(-outputTailChars);
      hasListened = hasListened || outputTail.includes(listeningMessage);
    });
    return {
      launched,
      hasListened: () => hasListened,
      readOutputTail: () => outputTail.trim(),
    };
  }

  /**
   * Resolves Prism's entry point: the copy the CLI's bundle ships, else the toolchain directory's when
   * it holds Prism, else stainlex's own installation's.
   */
  private resolvePrismBin(port: number): string {
    if (existsSync(this.shippedPrism)) {
      return this.shippedPrism;
    }
    const modulesDirectory = this.resolveModulesDirectory();
    const toolchainPrism =
      modulesDirectory === null ? null : join(modulesDirectory, prismBinSpecifier);
    if (toolchainPrism !== null && existsSync(toolchainPrism)) {
      return toolchainPrism;
    }
    try {
      return createRequire(import.meta.url).resolve(prismBinSpecifier);
    } catch {
      const toolchainDirectoryNote = modulesDirectory === null ? '' : ` nor in ${modulesDirectory}`;
      throw new MockServerStartException(
        port,
        `Prism (${prismBinSpecifier}) is not installed with stainlex${toolchainDirectoryNote}`,
      );
    }
  }

  /**
   * Probes the server until it answers, Prism exits, or the start-up limit passes.
   *
   * @returns `null` once it answers, else the reason it did not.
   */
  private async waitUntilAnswering(baseUrl: string, prism: IPrismProcess): Promise<string | null> {
    const deadline = Date.now() + startLimitMs;
    while (Date.now() < deadline) {
      if (prism.launched.hasExited()) {
        return 'Prism exited during start-up.';
      }
      if (prism.hasListened() && (await this.isAnswering(baseUrl)) && !prism.launched.hasExited()) {
        return null;
      }
      await delay(probeIntervalMs);
    }
    return `Prism did not answer within ${startLimitMs / 1000} s.`;
  }

  /**
   * Tells whether anything accepts a TCP connection on the port, which is how a server that is
   * already running is told from a free port.
   */
  private isPortInUse(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const socket = connect({ host: mockServerHost, port });
      const settle = (inUse: boolean): void => {
        socket.destroy();
        resolve(inUse);
      };
      socket.setTimeout(probeTimeoutMs, () => {
        settle(false);
      });
      socket.once('connect', () => {
        settle(true);
      });
      socket.once('error', () => {
        settle(false);
      });
    });
  }

  /**
   * Sends one request, and reports whether anything answered. The status is irrelevant: Prism
   * answers `404` to a path the spec does not declare.
   */
  private async isAnswering(baseUrl: string): Promise<boolean> {
    try {
      await fetch(baseUrl, { signal: AbortSignal.timeout(probeTimeoutMs) });
      return true;
    } catch {
      return false;
    }
  }
}
