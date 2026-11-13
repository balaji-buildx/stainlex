import {
  headerNamePattern,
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
import type { CredentialReferenceService } from './credential-reference.service.js';

/** The start of every header placement `toCredentialPlacement` names. */
const headerPlacementPrefix = 'header, ';

/**
 * `headerNamePattern` as a regular expression: the HTTP token a cookie key's name must be, because
 * the SDK sends it as a header name and the runtime's `buildHeaders` throws on any other
 * (`openai-node-7.0.0 src/internal/headers.ts:15,78-80`).
 */
const headerNameRegExp = new RegExp(headerNamePattern);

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
   * @param credentialReferenceService - names the header an API-key scheme writes its credential to.
   */
  constructor(private readonly credentialReferenceService: CredentialReferenceService) {}

  /**
   * Lists what about the client's security schemes cannot be written: an option bound to a scheme
   * whose `send_*` transport sends it elsewhere (`authBoundTransport`); two schemes that write one
   * header or query parameter, unless per-endpoint security writes them (`duplicateAuthHeader`); an
   * API key in a cookie whose name is not an HTTP token (`unsupportedSecurityScheme`); and a
   * misplaced `x-stainless-auth` key (`misplacedAuthKey`).
   *
   * @param client - the client model.
   * @param securityAlternatives - the security alternatives of every written method and websocket
   *   handshake, each the scheme names it requires together.
   * @returns the shapes, in that order.
   */
  listSecuritySchemeShapes(
    client: IClientModel,
    securityAlternatives: ReadonlyArray<readonly string[]>,
  ): IUnwritableShape[] {
    return [
      ...this.listAuthBoundTransportShapes(client),
      ...this.listHeaderCollisionShapes(client, securityAlternatives),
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
   * Lists what about one security scheme the writer cannot send: an API key in a cookie whose name is
   * not an HTTP token (`unsupportedSecurityScheme`), and an `x-stainless-auth` key that applies to a
   * kind of scheme it does not (`misplacedAuthKey`), which would be dropped. A cookie key is sent as a
   * header named as its cookie (`CredentialReferenceService.toApiKeyHeaderName`, M5c task 509), and the runtime's `buildHeaders`
   * throws on a name that is not a token (`openai-node-7.0.0 src/internal/headers.ts:78-80`), so
   * such a name is refused here rather than failing every request. An API key in the query is
   * written by `authQuery`, which the reference SDK has no counterpart of (UNCONFIRMED, D38); an
   * OAuth2 scheme with a token URL fetches its own token (protocol task 45), and one without is sent
   * its token as a bearer token. A digest scheme is skipped, with `Security/DigestAuthNotSupported`,
   * so it is not listed.
   */
  private listSchemeShapes(scheme: ISecuritySchemeModel): IUnwritableShape[] {
    if (scheme.kind === SecuritySchemeKind.digest) {
      return [];
    }
    const isCookieKey =
      scheme.kind === SecuritySchemeKind.apiKey &&
      scheme.apiKeyLocation === ParameterLocation.cookie;
    const cookieName = isCookieKey ? (scheme.apiKeyName ?? '') : null;
    return [
      ...(cookieName !== null && !headerNameRegExp.test(cookieName)
        ? [
            toUnwritableShape(
              UnwritableShapeKind.unsupportedSecurityScheme,
              scheme.specPointer,
              `security scheme ${scheme.name}: its cookie name ${JSON.stringify(cookieName)} is sent as a header name, and it is not an HTTP token`,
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
   * parameter: bearer, basic and an OAuth2 token all write `Authorization`, and an API key may name
   * any header or query parameter. One entry would replace the other, or the object literal would
   * repeat a key, so a credential would be lost silently (F11 contract 4: every supplied credential
   * is sent).
   *
   * @remarks
   * Under per-endpoint security two schemes on one header are written (F11, ON-5, M5c task 508): a
   * method's `__security` picks the scheme it sends, and a request without one sends every scheme's
   * helper in declaration order, through `buildHeaders`, so the later replaces the earlier on the
   * shared header. Four independent Stainless SDKs write that: Finch `client.ts:325-330,802@12469f5`,
   * keycard `client.ts:272-277,765@85b7fd2`, chunkify `client.ts:302-307,773@79c40f3` and grid
   * `client.ts:471-477,957@417cbde` (identical across independent SDKs; who authored the default line
   * is UNCONFIRMED, F11 note dated 2026-11-13). Still refused there: an alternative that requires two such
   * schemes together, which no source writes and which would lose one credential, and a shared query
   * parameter, for which no source exists either.
   *
   * @param client - the client model.
   * @param securityAlternatives - the security alternatives of every written method and websocket
   *   handshake.
   * @returns one shape per shared placement, or under per-endpoint security per alternative that
   *   requires two schemes on a shared header together.
   */
  private listHeaderCollisionShapes(
    client: IClientModel,
    securityAlternatives: ReadonlyArray<readonly string[]>,
  ): IUnwritableShape[] {
    const placements = client.securitySchemes.flatMap((scheme) =>
      this.toCredentialPlacement(scheme),
    );
    const repeated = [
      ...new Set(placements.filter((placement, index) => placements.indexOf(placement) !== index)),
    ];
    return repeated.flatMap((placement) => {
      if (client.isPerEndpointSecurity && placement.startsWith(headerPlacementPrefix)) {
        return this.listSharedHeaderAlternativeShapes(client, placement, securityAlternatives);
      }
      return [
        toUnwritableShape(
          UnwritableShapeKind.duplicateAuthHeader,
          null,
          `client ${client.className}: more than one security scheme writes the same ${placement}`,
        ),
      ];
    });
  }

  /**
   * Lists, under per-endpoint security, each distinct alternative that requires two or more schemes
   * writing one header together: the request would carry one of their values, so the other
   * credential would be lost silently. No pinned Stainless method passes two schemes together.
   *
   * @param client - the client model, whose schemes are matched against the placement.
   * @param placement - the shared header, as `toCredentialPlacement` names it.
   * @param securityAlternatives - the security alternatives of every written method and websocket
   *   handshake, each the scheme names it requires together.
   * @returns one shape per distinct such alternative, naming its schemes as `A + B`, in first-seen
   *   order; none when no alternative requires them together.
   */
  private listSharedHeaderAlternativeShapes(
    client: IClientModel,
    placement: string,
    securityAlternatives: ReadonlyArray<readonly string[]>,
  ): IUnwritableShape[] {
    const sharingNames = new Set(
      client.securitySchemes
        .filter((scheme) => this.toCredentialPlacement(scheme).includes(placement))
        .map(({ name }) => name),
    );
    const together = securityAlternatives
      .map((alternative) => [...new Set(alternative.filter((name) => sharingNames.has(name)))])
      .filter((names) => names.length > 1)
      .map((names) => names.join(' + '));
    return [...new Set(together)].map((names) =>
      toUnwritableShape(
        UnwritableShapeKind.duplicateAuthHeader,
        null,
        `client ${client.className}: the security alternative ${names} requires more than one scheme that writes the same ${placement}`,
      ),
    );
  }

  /**
   * Names where one scheme writes its credential: `header <lower-case name>` (an API key in a cookie
   * writes the header named as its cookie, `CredentialReferenceService.toApiKeyHeaderName`) or `query <name>`, or nothing for a
   * scheme that writes neither.
   */
  private toCredentialPlacement(scheme: ISecuritySchemeModel): string[] {
    const { kind, apiKeyName, apiKeyLocation } = scheme;
    if (
      kind === SecuritySchemeKind.bearer ||
      kind === SecuritySchemeKind.basic ||
      kind === SecuritySchemeKind.oauth2
    ) {
      return [`${headerPlacementPrefix}authorization`];
    }
    const apiKeyHeaderName = this.credentialReferenceService.toApiKeyHeaderName(scheme);
    if (apiKeyHeaderName !== null) {
      return [`${headerPlacementPrefix}${apiKeyHeaderName.toLowerCase()}`];
    }
    return kind === SecuritySchemeKind.apiKey &&
      apiKeyName !== null &&
      apiKeyLocation === ParameterLocation.query
      ? [`query parameter, ${apiKeyName}`]
      : [];
  }
}
