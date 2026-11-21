import {
  type IClientModel,
  type ISecuritySchemeModel,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { goShapeOwner } from '../constants/go-written-scope.constant.js';

/**
 * Lists the security schemes the Go writer cannot send a credential for (F11, M5c task 458), for
 * `GoShapeFinderService`.
 *
 * @remarks
 * The writer sends every supplied credential on every request, so per-endpoint security is refused
 * by the shape finder and two schemes that write one header or query parameter would lose a
 * credential silently. What the writer sends is the schemes of `GoCredentialOptionService`: a bearer
 * token, an API key in a header or the query, basic credentials and OAuth2 client credentials. A
 * digest scheme and an API key in a cookie are refused: no
 * pinned Go SDK shows one (UNCONFIRMED).
 */
export class GoSecuritySchemeShapeService {
  /**
   * Lists the refused schemes, in the order the client names them.
   *
   * @param client - the client model.
   * @returns one shape per refused scheme, naming the reason.
   */
  listSchemeShapes(client: IClientModel): IUnwritableShape[] {
    const written = new Map<string, string>();
    return client.securitySchemes.flatMap((scheme) => {
      const reason = this.findRefusalReason(scheme, written);
      if (reason !== null) {
        return [this.toShape(scheme, reason)];
      }
      written.set(this.toPlacement(scheme), scheme.name);
      return [];
    });
  }

  /**
   * Why a scheme is not written, or `null` when it is. `written` holds the placement of every scheme
   * written before it, by the scheme's name.
   */
  private findRefusalReason(
    scheme: ISecuritySchemeModel,
    written: ReadonlyMap<string, string>,
  ): string | null {
    const isCookieKey =
      scheme.kind === SecuritySchemeKind.apiKey &&
      scheme.apiKeyLocation === ParameterLocation.cookie;
    const sharedWith = written.get(this.toPlacement(scheme));
    if (scheme.kind === SecuritySchemeKind.digest) {
      return 'a digest scheme';
    }
    if (isCookieKey) {
      return 'an API key in a cookie';
    }
    if (this.isAuthKeyMisplaced(scheme)) {
      return 'x-stainless-auth applies to http schemes only (scheme_keyword) and to basic only (disable_base64)';
    }
    return sharedWith === undefined
      ? null
      : `it writes the ${this.toPlacement(scheme)} that scheme ${sharedWith} also writes`;
  }

  /**
   * Whether an `x-stainless-auth` key applies to a kind of scheme it does not, which the writer would
   * drop: `scheme_keyword` on an API key, or `disable_base64` beside anything but basic. Refusing is
   * the P1-safe reading, and UNCONFIRMED: no pin says what Stainless does with either.
   */
  private isAuthKeyMisplaced(scheme: ISecuritySchemeModel): boolean {
    return (
      (scheme.kind === SecuritySchemeKind.apiKey && scheme.authKeyword !== null) ||
      (scheme.kind !== SecuritySchemeKind.basic && scheme.isBase64Disabled)
    );
  }

  /**
   * Where a scheme writes its credential: a bearer token, basic credentials and an OAuth2 token all
   * write the `authorization` header, and an API key the header (compared case-insensitively, as
   * HTTP does) or query parameter it names.
   */
  private toPlacement(scheme: ISecuritySchemeModel): string {
    if (scheme.kind !== SecuritySchemeKind.apiKey) {
      return 'authorization header';
    }
    const name = scheme.apiKeyName ?? '';
    return scheme.apiKeyLocation === ParameterLocation.query
      ? `${name} query parameter`
      : `${name.toLowerCase()} header`;
  }

  /** One refusal, at the scheme's spec node. */
  private toShape(scheme: ISecuritySchemeModel, reason: string): IUnwritableShape {
    return {
      kind: UnwritableShapeKind.outsideSkeleton,
      specPointer: scheme.specPointer,
      configKeyPath: null,
      owner: goShapeOwner,
      description: `security scheme ${scheme.name}: ${reason}`,
    };
  }
}
