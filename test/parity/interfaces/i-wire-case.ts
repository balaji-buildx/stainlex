import type Anthropic from '@anthropic-ai/sdk';

import type { ParityCaseKind } from '../enums/parity-case-kind.enum.js';
import type { WireAspect } from '../enums/wire-aspect.enum.js';
import type { IGeneratedClient } from './i-generated-client.js';
import type { IInjectedResponse } from './i-injected-response.js';
import type { IParityCaseBase } from './i-parity-case-base.js';
import type { IWireClientSetup } from './i-wire-client-setup.js';

/**
 * A call made through both SDKs and the recording proxy, compared aspect by aspect.
 *
 * @remarks
 * The two calls are written separately because the SDKs' signatures differ where the generated SDK
 * is not yet at parity: the real `models.retrieve(id, params, options)` takes a params object for
 * its header parameters, which the M0 build does not have.
 */
export interface IWireCase extends IParityCaseBase {
  /** The discriminant. */
  kind: ParityCaseKind.wire;
  /** What is compared. Anything not listed may differ. */
  aspects: readonly WireAspect[];
  /** Responses the proxy sends, in order, before it forwards to Prism again. */
  injectedResponses: readonly IInjectedResponse[];
  /** How both clients are built. */
  clientSetup: IWireClientSetup;
  /**
   * Makes the call through the real SDK.
   *
   * @param client - the real client.
   * @returns what the call resolves to.
   */
  callReal(client: Anthropic): Promise<unknown>;
  /**
   * Makes the same call through the generated SDK.
   *
   * @param client - the generated client.
   * @returns what the call resolves to.
   */
  callGenerated(client: IGeneratedClient): Promise<unknown>;
}
