import type {
  ICasingModel,
  IClientModel,
  IMethodModel,
  ISecurityRequirementModel,
} from '@stainlex/sdk-model';

import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Writes each method's `__security`, the request option the client reads to send only the
 * credentials the operation's own security lists (F11 contract 5, ruling M2-Q16).
 *
 * @remarks
 * Split out of `ClientAuthHeaderService` (protocol task 43, as its brief directs once that writer
 * would pass 300 counted lines), which still writes the client side. Both name a scheme's key with
 * `TypeScriptNamingService.toSecurityRequirementKey`, so the key a method writes is always one the
 * client's `#selectHelpers` table holds.
 */
export class SecurityRequirementService {
  /**
   * @param typeScriptNamingService - names each scheme's `__security` key.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Writes a method's `__security`, written after `...options` so a caller cannot replace it: one
   * alternative as an object (`{ bearerAuth: true }`), several as an array (`[{}, { apiKeyAuth:
   * true }]`), and `{}` for an operation with no effective security. A scheme that asks for scopes
   * carries them (`{ oAuth: ['read'] }`). A scheme the client does not have keeps its key, so its
   * alternative is never read as `{}` and the client refuses it before sending.
   *
   * @param method - the method, with its effective security alternatives: an HTTP method's, or a
   *   websocket method's root alternatives (`IWebSocketMethodModel.securityAlternatives`).
   * @param client - the client model, which says whether per-endpoint security is on.
   * @param casing - the SDK model's casing, for the keys.
   * @returns the literal, or `null` without per-endpoint security, when nothing is written and the
   *   output does not move (Review Focus 4).
   */
  renderRequirement(
    method: Pick<IMethodModel, 'securityAlternatives'>,
    client: IClientModel,
    casing: ICasingModel,
  ): string | null {
    if (!client.isPerEndpointSecurity) {
      return null;
    }
    const alternatives = method.securityAlternatives.map((alternative) =>
      this.renderAlternative(alternative, casing),
    );
    const [only] = alternatives;
    if (alternatives.length === 1 && only !== undefined) {
      return only;
    }
    return alternatives.length === 0 ? '{}' : `[${alternatives.join(', ')}]`;
  }

  /** Writes one alternative: each scheme's key with `true`, or the scopes it asks for. */
  private renderAlternative(
    alternative: readonly ISecurityRequirementModel[],
    casing: ICasingModel,
  ): string {
    const entries = alternative.map(({ schemeName, scopes }) => {
      const value =
        scopes.length === 0
          ? 'true'
          : `[${scopes.map((scope) => JSON.stringify(scope)).join(', ')}]`;
      return `${this.typeScriptNamingService.toSecurityRequirementKey(schemeName, casing)}: ${value}`;
    });
    return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
  }
}
