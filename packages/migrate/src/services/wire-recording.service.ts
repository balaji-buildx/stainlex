import type { IMockServer } from '@stainlex/mock-server';
import type { IBaselineCheckLimits } from '@stainlex/surface';
import type { IChildProcessOutcome, IProcessRunner, IToolchain } from '@stainlex/writer-kit';

import { wireBaseUrlVariable } from '../constants/wire-recording.constant.js';
import { WireRecordingUnavailableException } from '../exceptions/wire-recording-unavailable.exception.js';
import type { IWireRecording } from '../interfaces/i-wire-recording.js';
import type { IWireRecordingRequest } from '../interfaces/i-wire-recording-request.js';
import type { IWireRecordingTree } from '../interfaces/i-wire-recording-tree.js';
import { reserveEphemeralPort } from './ephemeral-port.js';
import { RecordingProxy } from './recording-proxy.js';

/**
 * Check 3's recorder (output parity §5, M7 design §3.4): starts the mock server on a spec and the
 * recording proxy in front of it, then runs a baseline's test suite through the proxy once per SDK
 * tree, recording every request: method, path, query, headers and body.
 *
 * @remarks
 * - Every command runs through `IProcessRunner` on a toolchain `IToolchain` resolves (Python or Go),
 *   with `TEST_API_BASE_URL` set to the proxy, which is where a Stainless-generated SDK's tests send
 *   their requests.
 * - The trees are only read. The mock server and the proxy are stopped on every path.
 * - The mock and the proxy take free ephemeral ports, so recordings run side by side never collide;
 *   the tests learn the proxy's real origin from `TEST_API_BASE_URL`.
 * - A suite whose tests fail is still recorded: what it sent is the evidence, and failing tests are
 *   check 1's finding. Each command's outcome comes back with the recording, so the caller can tell
 *   a suite that failed at start-up (and so sent nothing) from one that ran and sent nothing.
 */
export class WireRecordingService {
  /**
   * @param runner - runs each suite command.
   * @param toolchain - finds each command's executable.
   * @param mockServer - serves the spec the suite's requests are answered from.
   * @param limits - the time and output bounds of one command.
   */
  constructor(
    private readonly runner: IProcessRunner,
    private readonly toolchain: IToolchain,
    private readonly mockServer: IMockServer,
    private readonly limits: IBaselineCheckLimits,
  ) {}

  /**
   * Records a suite once per tree.
   *
   * @param request - the spec, the trees and their variables, the commands and their environment.
   * @returns one recording per tree, in the request's order: its requests in arrival order and the
   *   outcome of each command.
   * @throws WireRecordingUnavailableException when a command cannot start or runs past its limit.
   * @throws ToolchainNotFoundException when a command's toolchain is not on the machine.
   * @throws MockServerStartException when the mock server does not answer.
   */
  async record(request: IWireRecordingRequest): Promise<IWireRecording[]> {
    const mock = await this.mockServer.start(request.specPath, await reserveEphemeralPort());
    const proxy = new RecordingProxy(new URL(mock.baseUrl));
    try {
      const proxyBaseUrl = await proxy.listen(0);
      const recordings: IWireRecording[] = [];
      for (const tree of request.trees) {
        proxy.beginCall([]);
        const outcomes = await this.runSuite(request, tree, proxyBaseUrl);
        recordings.push({ requests: proxy.takeRecording(), outcomes });
      }
      return recordings;
    } finally {
      await proxy.close();
      await mock.stop();
    }
  }

  /**
   * Runs the suite's commands in one tree, in order.
   *
   * @param request - the commands and their environment.
   * @param tree - the tree and its own variables.
   * @param proxyBaseUrl - the proxy's origin, which the tests send their requests to.
   * @returns one outcome per command, in order.
   * @throws WireRecordingUnavailableException when a command cannot start or runs past its limit.
   */
  private async runSuite(
    request: IWireRecordingRequest,
    tree: IWireRecordingTree,
    proxyBaseUrl: string,
  ): Promise<IChildProcessOutcome[]> {
    const outcomes: IChildProcessOutcome[] = [];
    for (const command of request.commands) {
      const outcome = await this.runner.run({
        command: this.toolchain.resolve(command.toolchain),
        args: command.args,
        cwd: tree.directory,
        environment: {
          ...request.environment,
          ...tree.environment,
          [wireBaseUrlVariable]: proxyBaseUrl,
        },
        timeoutMs: this.limits.timeoutMs,
        outputLimitChars: this.limits.outputLimitChars,
        isEnvironmentIsolated: false,
      });
      if (outcome.spawnError !== null || outcome.timedOut) {
        throw new WireRecordingUnavailableException(
          command.command,
          outcome.spawnError ?? 'it ran past its time limit',
        );
      }
      outcomes.push(outcome);
    }
    return outcomes;
  }
}
