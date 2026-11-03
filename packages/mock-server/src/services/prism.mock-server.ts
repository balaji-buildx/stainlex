import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

import { mockServerHost } from '@stainlex/sdk-model';

import { MockServerStartException } from '../exceptions/mock-server-start.exception.js';
import type { IMockServerHandle } from '../interfaces/i-mock-server-handle.js';
import type { IPrismProcess } from '../interfaces/i-prism-process.js';
import type { IMockServer } from '../ports/mock-server.port.js';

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

/** How long Prism has to exit after `SIGTERM` before it is killed outright. */
const stopGraceMs = 3_000;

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
 * Runs Prism, the open-source OpenAPI mock server, as a child process on `127.0.0.1` (F35, D11).
 *
 * @remarks
 * Prism is launched with `process.execPath` and the entry point resolved from stainlex's own
 * installation, never through a shell or `npx`, so Windows and Linux behave the same and nothing is
 * downloaded (P8).
 *
 * A start is refused up front when something already accepts connections on the port. After the
 * spawn the server counts as started only when Prism has printed its own "listening" line, an HTTP
 * request to the port is answered, and Prism is still running, so a server that was already on the
 * port, or one that took it between the check and the spawn, is never mistaken for the mock: Prism
 * exits on the clash and never prints the line. Prism's output is drained into a bounded buffer
 * from the first byte, because it logs every request and a full pipe would block it.
 *
 * Every Prism process is tracked from its spawn until it exits, so {@link killAll} reaches one that is
 * still starting, and stopping one is bounded: `SIGTERM`, then `SIGKILL` after a grace period.
 */
export class PrismMockServer implements IMockServer {
  private readonly liveProcesses = new Set<IPrismProcess>();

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
        return { baseUrl, stop: (): Promise<void> => this.terminate(prism) };
      }
      await this.terminate(prism);
      failure = `${reason}\n${prism.readOutputTail()}`.trimEnd();
    }
    throw new MockServerStartException(
      port,
      `Prism did not start after ${String(startAttempts)} attempts. ${failure}`,
      [specPath],
    );
  }

  /**
   * Kills every Prism process that is still running, synchronously.
   */
  killAll(): void {
    for (const prism of this.liveProcesses) {
      prism.child.kill('SIGKILL');
    }
  }

  /**
   * Spawns Prism and starts draining its output.
   */
  private launch(specPath: string, port: number): IPrismProcess {
    const child = spawn(
      process.execPath,
      [
        this.resolvePrismBin(port),
        'mock',
        specPath,
        '--host',
        mockServerHost,
        '--port',
        String(port),
        multiprocessDisabledFlag,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
    );
    let outputTail = '';
    let hasExited = false;
    let hasListened = false;
    const keepTail = (chunk: Buffer): void => {
      outputTail = `${outputTail}${chunk.toString('utf8')}`.slice(-outputTailChars);
      hasListened = hasListened || outputTail.includes(listeningMessage);
    };
    child.stdout.on('data', keepTail);
    child.stderr.on('data', keepTail);
    const prism: IPrismProcess = {
      child,
      hasExited: () => hasExited,
      hasListened: () => hasListened,
      exited: new Promise<void>((resolve) => {
        const markExited = (): void => {
          hasExited = true;
          this.liveProcesses.delete(prism);
          resolve();
        };
        child.once('exit', markExited);
        child.once('error', (error: Error) => {
          keepTail(Buffer.from(error.message));
          markExited();
        });
      }),
      readOutputTail: () => outputTail.trim(),
    };
    this.liveProcesses.add(prism);
    return prism;
  }

  /**
   * Resolves Prism's entry point from stainlex's own installation.
   */
  private resolvePrismBin(port: number): string {
    try {
      return createRequire(import.meta.url).resolve(prismBinSpecifier);
    } catch {
      throw new MockServerStartException(
        port,
        `Prism (${prismBinSpecifier}) is not installed with stainlex`,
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
      if (prism.hasExited()) {
        return 'Prism exited during start-up.';
      }
      if (prism.hasListened() && (await this.isAnswering(baseUrl)) && !prism.hasExited()) {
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

  /**
   * Ends the process and waits for it to exit, so the port is free afterwards.
   *
   * @remarks
   * Bounded, so the caller's `finally` can never hang: `SIGTERM` first, and `SIGKILL` once the grace
   * period has passed without an exit.
   */
  private async terminate(prism: IPrismProcess): Promise<void> {
    if (prism.hasExited()) {
      return;
    }
    prism.child.kill('SIGTERM');
    const grace = new AbortController();
    await Promise.race([
      prism.exited,
      delay(stopGraceMs, undefined, { signal: grace.signal }).catch(() => undefined),
    ]);
    grace.abort();
    if (!prism.hasExited()) {
      prism.child.kill('SIGKILL');
    }
    await prism.exited;
  }
}
