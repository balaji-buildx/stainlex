import Anthropic from '@anthropic-ai/sdk';
import { expect, vi } from 'vitest';

import type { IGeneratedClient } from './interfaces/i-generated-client.js';
import type { IGeneratedClientOptions } from './interfaces/i-generated-client-options.js';
import type { IGeneratedSdkModule } from './interfaces/i-generated-sdk-module.js';
import type { IInjectedResponse } from './interfaces/i-injected-response.js';
import type { ISdkErrorOutcome } from './interfaces/i-sdk-error-outcome.js';
import type { ISdkRunOutcome } from './interfaces/i-sdk-run-outcome.js';
import type { IWireCase } from './interfaces/i-wire-case.js';
import type { IWireClientSetup } from './interfaces/i-wire-client-setup.js';
import type { IWireRunContext } from './interfaces/i-wire-run-context.js';
import { compareWireOutcomes } from './wire-comparison.js';

/**
 * The API key both clients use. It is never a real credential: every request goes to the local
 * recording proxy or a closed local port.
 */
export const parityApiKey = 'sk-parity-not-a-real-key';

/**
 * The environment variables either SDK reads. The parity run clears them for its whole length, so a
 * developer's real credentials or base URL never reach a client, and sets them only for the case
 * that reads its configuration from the environment.
 */
export const sdkEnvironmentVariables: readonly string[] = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_BASE_URL',
];

/**
 * Reduces a thrown value to what is compared.
 *
 * @param error - what the call threw.
 * @returns its class name and HTTP status.
 */
function toErrorOutcome(error: unknown): ISdkErrorOutcome {
  if (!(error instanceof Error)) {
    return { className: typeof error, status: null };
  }
  const status = 'status' in error && typeof error.status === 'number' ? error.status : null;
  return { className: error.constructor.name, status };
}

/**
 * Runs a wire case through the real SDK, then the generated SDK, and compares what the proxy recorded
 * (parity gate plan §2, step 4).
 */
export class WireRunner {
  /**
   * @param context - the proxy and the generated SDK.
   */
  constructor(private readonly context: IWireRunContext) {}

  /**
   * Runs one wire case.
   *
   * @param wireCase - the case.
   * @throws an assertion error naming the first aspect that differs, or an error when the adapted
   *   build wrote no SDK to run.
   */
  async run(wireCase: IWireCase): Promise<void> {
    const generatedSdk = this.requireGeneratedSdk();
    const { clientSetup, injectedResponses } = wireCase;
    const real = await this.runCall(injectedResponses, () =>
      wireCase.callReal(this.buildClient(clientSetup, (options) => new Anthropic(options))),
    );
    const generated = await this.runCall(injectedResponses, () =>
      wireCase.callGenerated(
        this.buildClient<IGeneratedClient>(
          clientSetup,
          (options) => new generatedSdk.default(options),
        ),
      ),
    );
    // Every planned response must have been asked for by both SDKs, so an error, attempt or result
    // comparison can never pass on fewer requests than the case was written for. A case that injects
    // nothing (the connection error) legitimately records no request at all.
    expect(real.unusedInjectedResponses, 'injected responses the real SDK never asked for').toBe(0);
    expect(
      generated.unusedInjectedResponses,
      'injected responses the generated SDK never asked for',
    ).toBe(0);
    compareWireOutcomes(wireCase.aspects, real, generated);
  }

  private requireGeneratedSdk(): IGeneratedSdkModule {
    const { generatedSdk } = this.context;
    if (generatedSdk === null) {
      throw new Error(
        'The adapted build wrote no SDK, so no wire case can run. See the build case.',
      );
    }
    return generatedSdk;
  }

  /**
   * Builds one SDK's client the way the case says, the same for both SDKs.
   *
   * @param setup - the case's client set-up.
   * @param construct - calls the SDK's constructor with options, or with none.
   * @returns the client.
   */
  private buildClient<TClient>(
    setup: IWireClientSetup,
    construct: (options?: IGeneratedClientOptions) => TClient,
  ): TClient {
    if (!setup.isFromEnvironment) {
      return construct({
        apiKey: parityApiKey,
        baseURL: setup.isBaseUrlUnreachable
          ? this.context.unreachableBaseUrl
          : this.context.proxyBaseUrl,
        ...(setup.maxRetries === null ? {} : { maxRetries: setup.maxRetries }),
      });
    }
    vi.stubEnv('ANTHROPIC_API_KEY', parityApiKey);
    vi.stubEnv('ANTHROPIC_BASE_URL', this.context.proxyBaseUrl);
    try {
      return construct();
    } finally {
      vi.stubEnv('ANTHROPIC_API_KEY', undefined);
      vi.stubEnv('ANTHROPIC_BASE_URL', undefined);
    }
  }

  /**
   * Makes one SDK's call and collects what it did. Building the client happens inside the call, so a
   * constructor that throws is an outcome too.
   *
   * @param injectedResponses - the responses the proxy injects for this call.
   * @param call - builds the client and makes the call.
   * @returns the result or error, and the recorded requests.
   */
  private async runCall(
    injectedResponses: readonly IInjectedResponse[],
    call: () => Promise<unknown>,
  ): Promise<ISdkRunOutcome> {
    const { proxy } = this.context;
    proxy.beginCall(injectedResponses);
    try {
      const value = await call();
      // Through JSON, so a class instance (a real SDK's page object) compares by its data alone.
      const result: unknown = value === undefined ? null : JSON.parse(JSON.stringify(value));
      return {
        result,
        error: null,
        requests: proxy.takeRecording(),
        unusedInjectedResponses: proxy.countUnusedInjectedResponses(),
      };
    } catch (error) {
      return {
        result: null,
        error: toErrorOutcome(error),
        requests: proxy.takeRecording(),
        unusedInjectedResponses: proxy.countUnusedInjectedResponses(),
      };
    }
  }
}
