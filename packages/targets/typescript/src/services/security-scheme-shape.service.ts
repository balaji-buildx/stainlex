import {
  type IClientModel,
  type IOptionTransportModel,
  type ISecuritySchemeModel,
  OptionTransportLocation,
  optionTransportLocationByKey,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';

/**
 * Lists what about the client's security schemes the TypeScript writer cannot write (F11), for
 * `ClientShapeService`.
 *
 * @remarks
 * Split out of `ClientShapeService` (protocol task 43), which lists the rest of what the client
 * cannot hold, as `ClientMemberShapeService` was. It reads the schemes the way
 * `ClientAuthHeaderService` writes them: where each scheme sends its credential, and which kinds it
 * writes at all.
 */
export class SecuritySchemeShapeService {
  /**
   * Lists what about the client's security schemes cannot be written: an option bound to a scheme
   * whose `send_*` transport sends it elsewhere (`authBoundTransport`); two schemes that write one
   * header or query parameter (`duplicateAuthHeader`); an API key in a cookie
   * (`unsupportedSecurityScheme`); OAuth2 client credentials (`oauth2ClientCredentials`); and a
   * misplaced `x-stainless-auth` key (`misplacedAuthKey`).
   *
   * @param client - the client model.
   * @returns the shapes, in that order.
   */
  listSecuritySchemeShapes(client: IClientModel): IUnwritableShape[] {
    return [
      ...this.listAuthBoundTransportShapes(client),
      ...this.listHeaderCollisionShapes(client),
      ...client.securitySchemes.flatMap((scheme) => this.listSchemeShapes(scheme)),
    ];
  }

  /**
   * Lists each option bound to a security scheme (`auth.security_scheme`) whose `send_*` transport
   * sends it anywhere but where the scheme sends it (task 26 concern 7, decision OD-32).
   *
   * @remarks
   * A bound option is sent by its scheme alone, so per-endpoint security can leave it out of a
   * request: `OptionTransportService` therefore writes no transport for it. That is lossless only
   * when the transport repeats the scheme: an API key in the same header (compared
   * case-insensitively) or the same query parameter, as a config that names its key both ways
   * writes it. Sending it once is UNCONFIRMED (D38): no reference SDK output was found. Any other
   * transport would be dropped silently, so it is refused under every edition (OD-32: the reference
   * documents `send_in_header` and `send_as_query_param` as sending on every request). OD-32's
   * option (b), sending the transport beside the scheme under a non-per-endpoint edition, is the
   * additive reversal.
   *
   * @param client - the client model.
   * @returns one shape per such option, at its `send_*` key, in option order.
   */
  private listAuthBoundTransportShapes(client: IClientModel): IUnwritableShape[] {
    return client.options.flatMap(({ name, securitySchemeName, transport }) => {
      const scheme = client.securitySchemes.find(
        (candidate) => candidate.name === securitySchemeName,
      );
      if (
        securitySchemeName === null ||
        transport === null ||
        this.isSchemePlacement(scheme, transport)
      ) {
        return [];
      }
      const [transportKey] = Object.entries(optionTransportLocationByKey).find(
        ([, location]) => location === transport.location,
      ) ?? [transport.location];
      return [
        toUnwritableShape(
          UnwritableShapeKind.authBoundTransport,
          null,
          `option ${name}: it is bound to security scheme ${securitySchemeName}, which alone sends it, and ${transportKey} would also send it as the ${transport.location} ${transport.name} (UNCONFIRMED)`,
          `client_settings.opts.${name}.${transportKey}`,
        ),
      ];
    });
  }

  /** Whether a transport sends an option exactly where its scheme, an API key, already sends it. */
  private isSchemePlacement(
    scheme: ISecuritySchemeModel | undefined,
    transport: IOptionTransportModel,
  ): boolean {
    if (scheme?.kind !== SecuritySchemeKind.apiKey || scheme.apiKeyName === null) {
      return false;
    }
    if (transport.location === OptionTransportLocation.header) {
      return (
        scheme.apiKeyLocation === ParameterLocation.header &&
        scheme.apiKeyName.toLowerCase() === transport.name.toLowerCase()
      );
    }
    return (
      transport.location === OptionTransportLocation.query &&
      scheme.apiKeyLocation === ParameterLocation.query &&
      scheme.apiKeyName === transport.name
    );
  }

  /**
   * Lists what about one security scheme the writer cannot send: an API key in a cookie
   * (`unsupportedSecurityScheme`, phase 2), OAuth2 client credentials (`oauth2ClientCredentials`,
   * protocol task 45), and an `x-stainless-auth` key that applies to
   * a kind of scheme it does not (`misplacedAuthKey`), which would be dropped. An API key in the
   * query is written by `authQuery`, which the reference SDK has no counterpart of (UNCONFIRMED,
   * D38); an OAuth2 scheme without a token URL is sent its token as a bearer token. A digest scheme
   * is skipped, with `Security/DigestAuthNotSupported`, so it is not listed.
   */
  private listSchemeShapes(scheme: ISecuritySchemeModel): IUnwritableShape[] {
    if (scheme.kind === SecuritySchemeKind.digest) {
      return [];
    }
    const isCookieKey =
      scheme.kind === SecuritySchemeKind.apiKey &&
      scheme.apiKeyLocation === ParameterLocation.cookie;
    const isClientCredentials =
      scheme.kind === SecuritySchemeKind.oauth2 && scheme.tokenUrl !== null;
    const describe = (credentials: string): string =>
      `security scheme ${scheme.name}: ${credentials} are not written yet`;
    return [
      ...(isCookieKey
        ? [
            toUnwritableShape(
              UnwritableShapeKind.unsupportedSecurityScheme,
              scheme.specPointer,
              describe('apiKey credentials in a cookie'),
            ),
          ]
        : []),
      ...(isClientCredentials
        ? [
            toUnwritableShape(
              UnwritableShapeKind.oauth2ClientCredentials,
              scheme.specPointer,
              describe('OAuth2 client credentials'),
            ),
          ]
        : []),
      ...this.listMisplacedAuthKeys(scheme),
    ];
  }

  /**
   * Names an `x-stainless-auth` key that applies to a kind of scheme it does not, which would be
   * dropped: `scheme_keyword` on an API key, or `disable_base64` beside anything but basic.
   *
   * @remarks
   * Refusing `disable_base64` beside a bearer token or an API key is UNCONFIRMED (D38): no cited
   * source says what Stainless does with it there. Refusing is the P1-safe reading, since writing
   * the SDK would drop the key silently.
   */
  private listMisplacedAuthKeys(scheme: ISecuritySchemeModel): IUnwritableShape[] {
    const isKeywordMisplaced =
      scheme.kind === SecuritySchemeKind.apiKey && scheme.authKeyword !== null;
    const isBase64Misplaced = scheme.kind !== SecuritySchemeKind.basic && scheme.isBase64Disabled;
    return isKeywordMisplaced || isBase64Misplaced
      ? [
          toUnwritableShape(
            UnwritableShapeKind.misplacedAuthKey,
            scheme.specPointer,
            `security scheme ${scheme.name}: x-stainless-auth applies to http schemes only (scheme_keyword) and to basic only (disable_base64)`,
          ),
        ]
      : [];
  }

  /**
   * Lists two schemes that write the same header, compared case-insensitively, or the same query
   * parameter, whatever the edition: bearer, basic and an OAuth2 token all write `Authorization`,
   * and an API key may name any header or query parameter. One entry would replace the other, or
   * the object literal would repeat a key, so a credential would be lost silently (F11 contract 4:
   * every supplied credential is sent).
   */
  private listHeaderCollisionShapes(client: IClientModel): IUnwritableShape[] {
    const placements = client.securitySchemes.flatMap((scheme) =>
      this.toCredentialPlacement(scheme),
    );
    const repeated = [
      ...new Set(placements.filter((placement, index) => placements.indexOf(placement) !== index)),
    ];
    return repeated.map((placement) =>
      toUnwritableShape(
        UnwritableShapeKind.duplicateAuthHeader,
        null,
        `client ${client.className}: more than one security scheme writes the same ${placement}`,
      ),
    );
  }

  /**
   * Names where one scheme writes its credential: `header <lower-case name>` or `query <name>`, or
   * nothing for a scheme that writes neither.
   */
  private toCredentialPlacement(scheme: ISecuritySchemeModel): string[] {
    const { kind, apiKeyName, apiKeyLocation } = scheme;
    if (
      kind === SecuritySchemeKind.bearer ||
      kind === SecuritySchemeKind.basic ||
      kind === SecuritySchemeKind.oauth2
    ) {
      return ['header, authorization'];
    }
    if (kind !== SecuritySchemeKind.apiKey || apiKeyName === null) {
      return [];
    }
    if (apiKeyLocation === ParameterLocation.header) {
      return [`header, ${apiKeyName.toLowerCase()}`];
    }
    return apiKeyLocation === ParameterLocation.query ? [`query parameter, ${apiKeyName}`] : [];
  }
}
