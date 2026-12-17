import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import {
  CredentialRole,
  ParameterLocation,
  SecuritySchemeKind,
  type IMethodModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  type ModelNamingService,
} from '@stainlex/sdk-model';

import type { IPostmanAuth } from '../interfaces/i-postman-auth.js';
import type { IPostmanAuthVariable } from '../interfaces/i-postman-auth-variable.js';
import type { IPostmanMethodEntry } from '../interfaces/i-postman-method-entry.js';
import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanRequest } from '../interfaces/i-postman-request.js';
import type { IPostmanRequestItem } from '../interfaces/i-postman-request-item.js';
import type { TPostmanItem } from '../interfaces/i-postman-folder.js';
import type { IPostmanVariable } from '../interfaces/i-postman-variable.js';

/** A `{{name}}` placeholder in an auth parameter's value. */
const placeholderPattern = /\{\{([^{}]+)\}\}/gu;

/** The OAuth2 grant the SDK runs when a scheme has a client-credentials `tokenUrl` (F11). */
const clientCredentialsGrant = 'client_credentials';

/**
 * Sets a collection's auth from the SDK's security schemes (F49, design 2 §4.1–§4.2, PC-8, PC-9).
 *
 * @remarks
 * The collection carries the auth of the client's first credential scheme, and a request inherits it unless its
 * method's first security alternative names another scheme (that scheme's auth) or none (`noauth`). A scheme a client
 * option supplies is written with the option's variable, which is how the converter's placeholders (`{{apiKey}}`,
 * `{{bearerToken}}`, `{{basicAuthUsername}}`, `{{basicAuthPassword}}`) become the SDK's names. A scheme no option
 * supplies keeps the converter's auth and placeholder, with one `Postman/AuthVariableUnbound` Note per variable.
 * Only names are written: no option value is read, and the process environment never is.
 */
export class PostmanAuthService {
  /**
   * @param modelNamingService - cases an option's name as the SDK does.
   */
  constructor(private readonly modelNamingService: ModelNamingService) {}

  /**
   * Lists one variable per client option that supplies a credential, in option order (PC-8).
   *
   * @param model - the SDK model.
   * @returns each option's variable, named by the option camelCased; two that camelCase alike each take the scheme's
   *   name as a suffix.
   */
  listAuthVariables(model: ISdkModel): IPostmanAuthVariable[] {
    const credentialOptions = model.client.options.flatMap<IPostmanAuthVariable>((option) =>
      option.securitySchemeName === null
        ? []
        : [
            {
              key: this.modelNamingService.toCamelCase(option.name, model.casing),
              optionName: option.name,
              schemeName: option.securitySchemeName,
              role: option.credentialRole,
            },
          ],
    );
    return credentialOptions.map((variable) => {
      const isShared = credentialOptions.filter(({ key }) => key === variable.key).length > 1;
      if (!isShared) {
        return variable;
      }
      const suffix = this.modelNamingService.toPascalCase(variable.schemeName, model.casing);
      return { ...variable, key: `${variable.key}${suffix}` };
    });
  }

  /**
   * Sets the collection's auth and each request's own auth where it differs (PC-9), in place.
   *
   * @param collection - the assembled collection, each request named by its method's dotted path; changed in place.
   * @param methods - the kept methods, which give each request its security.
   * @param model - the SDK model, whose client names the schemes and the options that supply them.
   * @returns one `Postman/AuthVariableUnbound` Note per converter placeholder left with no client option.
   */
  applyAuth(
    collection: IPostmanCollection,
    methods: readonly IPostmanMethodEntry[],
    model: ISdkModel,
  ): IDiagnostic[] {
    const variables = this.listAuthVariables(model);
    const [collectionScheme] = model.client.securitySchemes;
    const keptConverterAuths: IPostmanAuth[] = [];
    if (collectionScheme === undefined) {
      keptConverterAuths.push(...this.listPresentAuths(collection.auth));
    } else {
      collection.auth = this.toSchemeAuth(collectionScheme, collectionScheme.rootScopes, variables);
    }
    const methodsByPath = new Map(methods.map(({ methodPath, method }) => [methodPath, method]));
    for (const { name = '', request } of this.listRequestItems(collection.item)) {
      const method = methodsByPath.get(name);
      if (method !== undefined && typeof request !== 'string') {
        keptConverterAuths.push(
          ...this.listPresentAuths(this.applyRequestAuth(request, method, model, variables)),
        );
      }
    }
    return this.toUnboundNotes(keptConverterAuths);
  }

  /**
   * Sets one request's auth from its method's first security alternative.
   *
   * @returns the converter's auth when it is kept because no option supplies its scheme, else `null`.
   */
  private applyRequestAuth(
    request: IPostmanRequest,
    method: IMethodModel,
    model: ISdkModel,
    variables: readonly IPostmanAuthVariable[],
  ): IPostmanAuth | null {
    const [requirement] = method.securityAlternatives[0] ?? [];
    const schemes = model.client.securitySchemes;
    if (requirement === undefined) {
      request.auth = { type: 'noauth' };
      return null;
    }
    if (requirement.schemeName === schemes[0]?.name) {
      delete request.auth;
      return null;
    }
    const scheme = schemes.find(({ name }) => name === requirement.schemeName);
    if (scheme === undefined) {
      return request.auth ?? null;
    }
    request.auth = this.toSchemeAuth(scheme, requirement.scopes, variables);
    return null;
  }

  /** Every request item under the items, depth first. */
  private listRequestItems(items: readonly TPostmanItem[]): IPostmanRequestItem[] {
    return items.flatMap((item) => ('item' in item ? this.listRequestItems(item.item) : [item]));
  }

  /** The auth, as a list of none or one, when it is set. */
  private listPresentAuths(auth: IPostmanAuth | null | undefined): IPostmanAuth[] {
    return auth === null || auth === undefined ? [] : [auth];
  }

  /** The auth of one scheme a client option supplies, with the options' variables as its values. */
  private toSchemeAuth(
    scheme: ISecuritySchemeModel,
    scopes: readonly string[],
    variables: readonly IPostmanAuthVariable[],
  ): IPostmanAuth {
    const placeholderOf = (role: CredentialRole): string | null => {
      const variable = variables.find(
        (candidate) => candidate.schemeName === scheme.name && candidate.role === role,
      );
      return variable === undefined ? null : `{{${variable.key}}}`;
    };
    switch (scheme.kind) {
      case SecuritySchemeKind.bearer:
        return this.toBearerAuth(scheme, placeholderOf(CredentialRole.value));
      case SecuritySchemeKind.apiKey:
        return this.toApiKeyAuth(scheme, placeholderOf(CredentialRole.value));
      case SecuritySchemeKind.basic:
      case SecuritySchemeKind.digest:
        return {
          type: scheme.kind,
          [scheme.kind]: [
            ...this.toParameter('username', placeholderOf(CredentialRole.username)),
            ...this.toParameter('password', placeholderOf(CredentialRole.password)),
          ],
        };
      case SecuritySchemeKind.oauth2:
        return this.toOAuth2Auth(scheme, scopes, placeholderOf);
    }
  }

  /**
   * `bearer` auth; with a custom `Authorization` keyword, an `apikey` header whose value is `<keyword> {{var}}`, since
   * Postman's `bearer` writes only `Bearer` (UNCONFIRMED R-6).
   */
  private toBearerAuth(scheme: ISecuritySchemeModel, token: string | null): IPostmanAuth {
    if (scheme.authKeyword === null) {
      return { type: 'bearer', bearer: this.toParameter('token', token) };
    }
    return this.toApiKeyParameters(
      'Authorization',
      `${scheme.authKeyword} ${token ?? ''}`,
      'header',
    );
  }

  /**
   * `apikey` auth in the scheme's header or query parameter. Postman's `apikey` has no cookie location, so a cookie
   * key is sent as the `Cookie` header `<name>={{var}}`.
   */
  private toApiKeyAuth(scheme: ISecuritySchemeModel, key: string | null): IPostmanAuth {
    const name = scheme.apiKeyName ?? '';
    if (scheme.apiKeyLocation === ParameterLocation.cookie) {
      return this.toApiKeyParameters('Cookie', `${name}=${key ?? ''}`, 'header');
    }
    const location = scheme.apiKeyLocation === ParameterLocation.query ? 'query' : 'header';
    return this.toApiKeyParameters(name, key ?? '', location);
  }

  /** `apikey` auth with its three parameters, in the converter's order. */
  private toApiKeyParameters(name: string, value: string, location: string): IPostmanAuth {
    return {
      type: 'apikey',
      apikey: [
        ...this.toParameter('key', name),
        ...this.toParameter('value', value),
        ...this.toParameter('in', location),
      ],
    };
  }

  /**
   * `oauth2` auth: the scopes and the client-credentials `tokenUrl` as written, the client id and secret, and the
   * access token, each a variable, each left out when the scheme or the options have none.
   */
  private toOAuth2Auth(
    scheme: ISecuritySchemeModel,
    scopes: readonly string[],
    placeholderOf: (role: CredentialRole) => string | null,
  ): IPostmanAuth {
    const hasTokenUrl = scheme.tokenUrl !== null;
    return {
      type: 'oauth2',
      oauth2: [
        ...this.toParameter('scope', scopes.length > 0 ? scopes.join(' ') : null),
        ...this.toParameter('accessTokenUrl', scheme.tokenUrl),
        ...this.toParameter('grant_type', hasTokenUrl ? clientCredentialsGrant : null),
        ...this.toParameter('clientId', placeholderOf(CredentialRole.clientId)),
        ...this.toParameter('clientSecret', placeholderOf(CredentialRole.clientSecret)),
        ...this.toParameter('accessToken', placeholderOf(CredentialRole.value)),
      ],
    };
  }

  /** One auth parameter, or none when there is no value. */
  private toParameter(key: string, value: string | null): IPostmanVariable[] {
    return value === null ? [] : [{ key, value, type: 'string' }];
  }

  /** One Note per distinct placeholder the kept converter auths hold, in the order found. */
  private toUnboundNotes(auths: readonly IPostmanAuth[]): IDiagnostic[] {
    const names = new Set(
      auths.flatMap((auth) =>
        (auth[auth.type] ?? []).flatMap(({ value }) =>
          typeof value === 'string'
            ? [...value.matchAll(placeholderPattern)].map(([, name]) => name ?? '')
            : [],
        ),
      ),
    );
    return [...names].map((name) => ({
      code: 'Postman/AuthVariableUnbound',
      severity: DiagnosticSeverity.note,
      message: `The Postman variable {{${name}}} belongs to a security scheme no client option supplies, so it keeps the converter's name and no environment file holds it.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: 'Bind the scheme to a client option with `auth: { security_scheme: <name> }` in `client_settings.opts`, or set the variable in Postman.',
    }));
  }
}
