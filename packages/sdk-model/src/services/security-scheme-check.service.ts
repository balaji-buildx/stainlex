import type {
  IOpenApiSecurityScheme,
  ISpecDocument,
  ReferenceResolverService,
} from '@stainlex/openapi';

/** The `type` values OpenAPI defines; a scheme of any other type is not valid. */
const knownSchemeTypes: readonly string[] = [
  'apiKey',
  'http',
  'oauth2',
  'openIdConnect',
  'mutualTLS',
];

/** The places an API key can be sent. */
const apiKeyLocations: readonly string[] = ['header', 'query', 'cookie'];

/**
 * Follows a security scheme written as a `$ref` and checks that a scheme has what its type needs
 * (F11), for the service that decides which schemes the SDK model reads.
 */
export class SecuritySchemeCheckService {
  /**
   * @param referenceResolverService - looks a `$ref` scheme up in the spec.
   */
  constructor(private readonly referenceResolverService: ReferenceResolverService) {}

  /**
   * Follows a scheme written as an internal `$ref` to the scheme it names, through any chain.
   *
   * @param scheme - the scheme as written.
   * @param spec - the spec the `$ref` points into.
   * @returns the scheme; when the chain loops or ends at nothing, the last `$ref` entry, which
   *   `describeInvalidity` reports.
   */
  followReferences(scheme: IOpenApiSecurityScheme, spec: ISpecDocument): IOpenApiSecurityScheme {
    const visited = new Set<string>();
    let current = scheme;
    while (current.$ref !== undefined && !visited.has(current.$ref)) {
      visited.add(current.$ref);
      const target = this.referenceResolverService.lookUpSecurityScheme(spec, current.$ref);
      if (target === null) {
        break;
      }
      current = target;
    }
    return current;
  }

  /**
   * Says why a scheme is not valid, or `null` when it is.
   *
   * @remarks
   * An `openIdConnect` or `mutualTLS` scheme is valid but gets no client-model entry and no
   * finding, as before: an option that names one sends nothing, silently (P1). The catalogue has no
   * code for an unsupported scheme kind, so none is raised; open for the F11 owner (UNCONFIRMED).
   */
  describeInvalidity(scheme: IOpenApiSecurityScheme): string | null {
    const { type } = scheme;
    if (scheme.$ref !== undefined) {
      return 'its $ref does not resolve to a security scheme';
    }
    if (type === undefined || !knownSchemeTypes.includes(type)) {
      return `its type ${type ?? '(none)'} is not one of ${knownSchemeTypes.join(', ')}`;
    }
    return this.describeTypedInvalidity(type, scheme);
  }

  /** Says why a scheme of a known type lacks what that type needs, or `null` when it has it. */
  private describeTypedInvalidity(type: string, scheme: IOpenApiSecurityScheme): string | null {
    if (type === 'apiKey') {
      return this.describeApiKeyInvalidity(scheme);
    }
    if (type === 'http') {
      return scheme.scheme === undefined ? 'an http scheme needs a scheme' : null;
    }
    return type === 'oauth2' ? this.describeOAuth2Invalidity(scheme) : null;
  }

  /** Says why an `apiKey` scheme is not valid: no name, or an `in` that is not a location. */
  private describeApiKeyInvalidity(scheme: IOpenApiSecurityScheme): string | null {
    const isComplete = scheme.name !== undefined && apiKeyLocations.includes(scheme.in ?? '');
    return isComplete
      ? null
      : `an apiKey scheme needs a name and an in of ${apiKeyLocations.join(', ')}`;
  }

  /** Says why an `oauth2` scheme is not valid: no flows, or a client-credentials flow with no token URL. */
  private describeOAuth2Invalidity(scheme: IOpenApiSecurityScheme): string | null {
    if (scheme.flows === undefined) {
      return 'an oauth2 scheme needs flows';
    }
    const flow = scheme.flows.clientCredentials;
    return flow !== undefined && flow.tokenUrl === undefined
      ? 'a clientCredentials flow needs a tokenUrl'
      : null;
  }
}
