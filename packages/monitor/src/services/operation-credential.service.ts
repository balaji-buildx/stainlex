import {
  CredentialRole,
  ParameterLocation,
  SecuritySchemeKind,
  type IMethodModel,
  type ISdkModel,
  type ISecuritySchemeModel,
} from '@stainlex/sdk-model';

import { CallStepInvalidException } from '../exceptions/call-step-invalid.exception.js';
import type { ICallCredentials } from '../interfaces/i-call-credentials.js';
import type { ICredentialRead } from '../interfaces/i-credential-read.js';
import type { IVariableScope } from '../interfaces/i-variable-scope.js';
import { TemplateResolverService } from './template-resolver.service.js';

/**
 * Chooses and applies the credentials of a `call` step (F11 target contract 1 to 5).
 *
 * @remarks
 * Each credential is the client option's environment variable written as `{{env.NAME}}` and resolved against the
 * run's environment, so no value is ever held here beyond the request being built.
 */
export class OperationCredentialService {
  constructor(
    private readonly templates: TemplateResolverService = new TemplateResolverService(),
  ) {}

  /**
   * Applies the first security alternative whose environment variables are all set.
   *
   * @param call - the operation as written, for messages.
   * @param method - the method; its `securityAlternatives` are tried in order.
   * @param model - the SDK model, which holds the client's options and schemes.
   * @param scope - the run's variables and environment.
   * @returns the headers, query and cookies to add; when no alternative is satisfiable, nothing and the
   * `env.NAME` of each variable the first alternative that needs any is missing.
   * @throws CallStepInvalidException when a scheme is undefined, digest, or an OAuth2 client-credentials flow.
   */
  apply(
    call: string,
    method: IMethodModel,
    model: ISdkModel,
    scope: IVariableScope,
  ): ICallCredentials {
    let firstMissing: readonly string[] = [];
    for (const alternative of method.securityAlternatives) {
      const credentials: ICallCredentials = {
        headers: {},
        query: {},
        cookies: {},
        unresolvedNames: [],
      };
      const read: ICredentialRead = { options: model.client.options, scope, missing: [] };
      for (const requirement of alternative) {
        const scheme = model.client.securitySchemes.find(
          ({ name }) => name === requirement.schemeName,
        );
        if (scheme === undefined) {
          throw new CallStepInvalidException(
            call,
            `no client option supplies ${requirement.schemeName}`,
          );
        }
        this.applyScheme(call, scheme, read, credentials);
      }
      if (read.missing.length === 0) {
        return credentials;
      }
      if (firstMissing.length === 0) {
        firstMissing = read.missing;
      }
    }
    return { headers: {}, query: {}, cookies: {}, unresolvedNames: firstMissing };
  }

  /** Adds the scheme's credential to `credentials`, read from the environment. */
  private applyScheme(
    call: string,
    scheme: ISecuritySchemeModel,
    read: ICredentialRead,
    credentials: ICallCredentials,
  ): void {
    if (scheme.kind === SecuritySchemeKind.basic) {
      this.applyBasic(scheme, read, credentials);
    } else if (scheme.kind === SecuritySchemeKind.digest || scheme.tokenUrl !== null) {
      throw new CallStepInvalidException(
        call,
        `${scheme.name} needs a credential flow the monitor does not run`,
      );
    } else {
      this.applyValue(call, scheme, read, credentials);
    }
  }

  /** HTTP Basic: `Authorization: Basic base64(username:password)`, or unencoded under `disable_base64`. */
  private applyBasic(
    scheme: ISecuritySchemeModel,
    read: ICredentialRead,
    credentials: ICallCredentials,
  ): void {
    const username = this.readOption(scheme, CredentialRole.username, read);
    const password = this.readOption(scheme, CredentialRole.password, read);
    if (username !== null && password !== null) {
      const pair = `${username}:${password}`;
      const encoded = scheme.isBase64Disabled ? pair : this.encodeBase64(pair);
      credentials.headers.authorization = `${scheme.authKeyword ?? 'Basic'} ${encoded}`;
    }
  }

  /** The base64 of the text's UTF-8 bytes, through `TextEncoder` and `btoa` because Workers have no `Buffer`. */
  private encodeBase64(text: string): string {
    return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
  }

  /** A bearer token (also an OAuth2 token without a client-credentials flow) or an API key. */
  private applyValue(
    call: string,
    scheme: ISecuritySchemeModel,
    read: ICredentialRead,
    credentials: ICallCredentials,
  ): void {
    const value = this.readOption(scheme, CredentialRole.value, read);
    if (value === null) {
      return;
    }
    if (scheme.kind === SecuritySchemeKind.apiKey) {
      this.placeApiKey(call, scheme, value, credentials);
    } else {
      credentials.headers.authorization = `${scheme.authKeyword ?? 'Bearer'} ${value}`;
    }
  }

  /** Puts an API key where its scheme says. */
  private placeApiKey(
    call: string,
    scheme: ISecuritySchemeModel,
    value: string,
    credentials: ICallCredentials,
  ): void {
    const name = scheme.apiKeyName ?? '';
    if (scheme.apiKeyLocation === ParameterLocation.header) {
      credentials.headers[name.toLowerCase()] = value;
    } else if (scheme.apiKeyLocation === ParameterLocation.query) {
      credentials.query[name] = value;
    } else if (scheme.apiKeyLocation === ParameterLocation.cookie) {
      credentials.cookies[name] = value;
    } else {
      throw new CallStepInvalidException(call, `${scheme.name} has no place to send its key`);
    }
  }

  /** The value of the option that supplies `role` of the scheme; `null`, with what is missing recorded, when unset. */
  private readOption(
    scheme: ISecuritySchemeModel,
    role: CredentialRole,
    read: ICredentialRead,
  ): string | null {
    const option = read.options.find(
      (candidate) =>
        candidate.securitySchemeName === scheme.name && candidate.credentialRole === role,
    );
    if (option?.environmentVariable === undefined || option.environmentVariable === null) {
      read.missing.push(
        `a client option reading an environment variable for the ${role} of ${scheme.name}`,
      );
      return null;
    }
    const resolved = this.templates.resolve(`{{env.${option.environmentVariable}}}`, read.scope);
    read.missing.push(...resolved.unresolvedNames);
    return resolved.unresolvedNames.length === 0 ? resolved.text : null;
  }
}
