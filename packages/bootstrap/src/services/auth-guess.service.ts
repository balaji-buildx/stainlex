import {
  type EditionService,
  type IClientOptionAuthConfig,
  type IClientOptionConfig,
  type IResolvedEditions,
  topLevelEditionScope,
} from '@stainlex/config';
import type { IOpenApiDocument, IOpenApiSecurityScheme, IOpenApiServer } from '@stainlex/openapi';
import { toPropertySnakeName } from '@stainlex/sdk-model';

import { TopLevelEditionMissingException } from '../exceptions/top-level-edition-missing.exception.js';
import type { IAuthGuess } from '../interfaces/i-auth-guess.js';
import type { IAuthGuessInput } from '../interfaces/i-auth-guess-input.js';

/** One of the roles `client_settings.opts.<name>.auth.role` accepts. */
type CredentialRole = NonNullable<IClientOptionAuthConfig['role']>;

/** The `<ORG>` and option-name word separator in an environment variable name. */
const envSeparator = '_';

/** What an environment name is when a server has no usable `description` (F9). */
const undescribedEnvironmentPrefix = 'environment_';

/**
 * Guesses the client options, environments and editions of a first config (F9 "Auth and client
 * options", "Environments", "Editions").
 *
 * @remarks
 * Deterministic and offline (P3). Several details are stainlex's own choices, not Stainless
 * behaviour, and each is labelled "stainlex-own" where it is made.
 */
export class AuthGuessService {
  /**
   * @param editionService - names the newest edition of each scope, so no edition list is copied.
   */
  constructor(private readonly editionService: EditionService) {}

  /**
   * Proposes the auth options, the environments and the editions for a spec.
   *
   * @param document - the loaded spec.
   * @param input - the `--org` value and the enabled targets.
   * @returns the guess. Two runs over the same spec and input give the same result.
   */
  public guess(document: IOpenApiDocument, input: IAuthGuessInput): IAuthGuess {
    return {
      clientOptions: this.guessClientOptions(document, input.org),
      environments: this.guessEnvironments(document.servers ?? []),
      editions: this.guessEditions(input.targets),
    };
  }

  /**
   * One option per credential of each security scheme, with `auth.security_scheme` and `read_env`.
   *
   * @remarks
   * F9 fixes the roles: Basic gets `username` and `password`, OAuth2 client credentials gets
   * `client_id` and `client_secret`, and `read_env` is `<ORG>_<NAME>`. Stainlex-own: every other
   * scheme (bearer, API key, the other OAuth2 flows, OpenID Connect, a `$ref` entry) gets one
   * `value` option, because F11 has the user pass a token for the flows that generate nothing; the
   * option is named after its scheme, with `_<role>` appended for a credential pair; schemes go in
   * ordinal order of their names; and an option name taken by an earlier scheme gets `_2`, `_3`.
   */
  private guessClientOptions(
    document: IOpenApiDocument,
    org: string | null,
  ): Record<string, IClientOptionConfig> {
    const orgPrefix = this.toUpperSnake(org ?? document.info.title);
    const schemes = Object.entries(document.components?.securitySchemes ?? {}).sort(
      ([left], [right]) => this.compareOrdinally(left, right),
    );
    const options: Record<string, IClientOptionConfig> = {};
    for (const [schemeName, scheme] of schemes) {
      for (const role of this.listRoles(scheme)) {
        const optionName = this.claimOptionName(options, schemeName, role);
        options[optionName] = {
          type: 'string',
          read_env: [orgPrefix, optionName.toUpperCase()]
            .filter((word) => word !== '')
            .join(envSeparator),
          auth: { security_scheme: schemeName, role },
        };
      }
    }
    return options;
  }

  /** Orders two names by code point, never by locale (P3). */
  private compareOrdinally(left: string, right: string): number {
    if (left === right) {
      return 0;
    }
    return left < right ? -1 : 1;
  }

  /** The credential roles a scheme needs, in the order F11 lists them. */
  private listRoles(scheme: IOpenApiSecurityScheme): CredentialRole[] {
    if (scheme.type === 'http' && scheme.scheme?.toLowerCase() === 'basic') {
      return ['username', 'password'];
    }
    if (scheme.type === 'oauth2' && scheme.flows?.clientCredentials !== undefined) {
      return ['client_id', 'client_secret'];
    }
    return ['value'];
  }

  /** Picks the first free option name for a scheme's role. */
  private claimOptionName(
    options: Record<string, IClientOptionConfig>,
    schemeName: string,
    role: CredentialRole,
  ): string {
    const schemeWords = toPropertySnakeName(schemeName);
    const baseName = role === 'value' ? schemeWords : `${schemeWords}_${role}`;
    let candidate = baseName;
    for (let number = 2; candidate in options; number += 1) {
      candidate = `${baseName}_${number}`;
    }
    return candidate;
  }

  /**
   * One environment per server, the first being the default because F10 takes the first entry.
   *
   * @remarks
   * Stainlex-own: the name is the `description` written as snake_case words, `environment_<n>` (the
   * server's 1-based position) when it has none, and a name an earlier server took gets `_<n>`
   * appended. A URL is kept as written, `{variable}` templates included.
   */
  private guessEnvironments(servers: readonly IOpenApiServer[]): Record<string, string> {
    const environments: Record<string, string> = {};
    servers.forEach((server, index) => {
      const position = index + 1;
      const described = toPropertySnakeName(server.description ?? '');
      const name = described === '' ? `${undescribedEnvironmentPrefix}${position}` : described;
      environments[name in environments ? `${name}_${position}` : name] = server.url;
    });
    return environments;
  }

  /**
   * The newest top-level edition and the newest edition of each enabled target (F9).
   *
   * @remarks
   * A target the edition registry has no row for is left out, as `EditionService.resolve` does.
   */
  private guessEditions(targets: readonly string[]): IResolvedEditions {
    const topLevel = this.editionService.newestEdition(topLevelEditionScope);
    if (topLevel === null) {
      throw new TopLevelEditionMissingException();
    }
    return {
      topLevel,
      byTarget: targets.flatMap((target) => {
        const edition = this.editionService.newestEdition(target);
        return edition === null ? [] : [{ target, edition }];
      }),
    };
  }

  /** Upper-cases a name as snake words: non-alphanumeric runs become one `_`. */
  private toUpperSnake(name: string): string {
    return toPropertySnakeName(name).toUpperCase();
  }
}
