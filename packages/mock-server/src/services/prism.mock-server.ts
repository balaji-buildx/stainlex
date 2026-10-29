import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';

import { MockServerStartException } from '../exceptions/mock-server-start.exception.js';
import type { IMockServerHandle } from '../interfaces/i-mock-server-handle.js';
import type { IPrismProcess } from '../interfaces/i-prism-process.js';
import type { IMockServer } from '../ports/mock-server.port.js';

/** The only address the mock listens on: a test server is never exposed beyond this machine. */
const mockHost = '127.0.0.1';

/** How long Prism has to answer a request before the start is given up. */
const startLimitMs = 10_000;

/** The pause between two readiness probes. */
const probeIntervalMs = 100;

/** How long one readiness probe may wait, so a listener that never answers cannot stall the poll. */
const probeTimeoutMs = 500;

/** How much of Prism's output is kept for an error message. */
const outputTailChars = 2000;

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
 * The server counts as started only when an HTTP request to it is answered while Prism is still
 * running. If the port is already taken, Prism exits, and that exit is what fails the start:
 * whatever else answers on the port is never mistaken for the mock. Prism's output is drained into a
 * bounded buffer from the first byte, because it logs every request and a full pipe would block it.
 */
export class PrismMockServer implements IMockServer {
  /**
   * Starts Prism for a spec and waits until it answers.
   *
   * @param specPath - the spec file, YAML or JSON.
   * @param port - the port, on `127.0.0.1`.
   * @returns a handle that stops the process.
   * @throws MockServerStartException when the spec file is missing, Prism cannot be found, Prism
   *   exits during start-up (for example because the port is taken) or does not answer within 10 s.
   */
  async start(specPath: string, port: number): Promise<IMockServerHandle> {
    if (!existsSync(specPath)) {
      throw new MockServerStartException(port, `the spec file ${specPath} does not exist`);
    }
    const prism = this.launch(specPath, port);
    const baseUrl = `http://${mockHost}:${port}`;
    const failure = await this.waitUntilAnswering(baseUrl, prism);
    if (failure !== null) {
      await this.terminate(prism);
      throw new MockServerStartException(port, `${failure}\n${prism.readOutputTail()}`.trimEnd());
    }
    return {
      baseUrl,
      stop: async (): Promise<void> => {
        await this.terminate(prism);
      },
    };
  }

  /**
   * Spawns Prism and starts draining its output.
   */
  private launch(specPath: string, port: number): IPrismProcess {
    const child = spawn(
      process.execPath,
      [this.resolvePrismBin(port), 'mock', specPath, '--host', mockHost, '--port', String(port)],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
    );
    let outputTail = '';
    let hasExited = false;
    const keepTail = (chunk: Buffer): void => {
      outputTail = `${outputTail}${chunk.toString('utf8')}`.slice(-outputTailChars);
    };
    child.stdout.on('data', keepTail);
    child.stderr.on('data', keepTail);
    const prism: IPrismProcess = {
      child,
      hasExited: () => hasExited,
      exited: new Promise<void>((resolve) => {
        const markExited = (): void => {
          hasExited = true;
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
      if ((await this.isAnswering(baseUrl)) && !prism.hasExited()) {
        return null;
      }
      await delay(probeIntervalMs);
    }
    return `Prism did not answer within ${startLimitMs / 1000} s.`;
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
   */
  private async terminate(prism: IPrismProcess): Promise<void> {
    if (!prism.hasExited()) {
      prism.child.kill();
    }
    await prism.exited;
  }
}
