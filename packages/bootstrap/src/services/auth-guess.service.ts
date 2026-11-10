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
import type { SpecWalkService } from './spec-walk.service.js';

/** One of the roles `client_settings.opts.<name>.auth.role` accepts. */
type CredentialRole = NonNullable<IClientOptionAuthConfig['role']>;

/** The `<ORG>` and option-name word separator in an environment variable name. */
const envSeparator = '_';

/** What an environment name is when a server has no usable `description` (F9). */
const undescribedEnvironmentPrefix = 'environment_';

/**
 * A scheme name whose last word is `auth`. The client writes a helper named `<scheme>Auth`, or the
 * scheme's own name when it already ends in `Auth`, so an option named the same would declare one
 * member twice and the TypeScript writer refuses it.
 */
const authSuffixPattern = /(^|_)auth$/;

/** A `{var}` of a server URL template, its name captured (the pattern F10's URL check uses). */
const serverVariablePattern = /\{([^{}]+)\}/g;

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
   * @param editionService - names the newest verified edition of each scope, so no edition list is
   *   copied.
   * @param specWalkService - orders names by code point.
   */
  constructor(
    private readonly editionService: EditionService,
    private readonly specWalkService: SpecWalkService,
  ) {}

  /**
   * Proposes the auth options, the environments and the editions for a spec.
   *
   * @param document - the loaded spec.
   * @param input - the `--org` value and the enabled targets.
   * @returns the guess. Two runs over the same spec and input give the same result.
   */
  public guess(document: IOpenApiDocument, input: IAuthGuessInput): IAuthGuess {
    const servers = document.servers ?? [];
    const orgPrefix = this.toUpperSnake(input.org ?? document.info.title);
    const clientOptions = this.guessCredentialOptions(document, orgPrefix);
    this.addServerVariableOptions(clientOptions, servers, orgPrefix);
    return {
      clientOptions,
      environments: this.guessEnvironments(servers),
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
   * option is named after its scheme, with `_<role>` appended for a credential pair and for a
   * scheme whose name ends in `auth` (`petstore_auth` gives `petstore_auth_value`, because the client
   * already has a `petstoreAuth` helper); schemes go in
   * code-point order of their names; and an option name taken by an earlier scheme gets `_2`, `_3`.
   * `<ORG>` may start with a digit when the title does (`3D API` gives `3D_API_KEY`), and an empty
   * `--org` leaves the prefix off.
   */
  private guessCredentialOptions(
    document: IOpenApiDocument,
    orgPrefix: string,
  ): Record<string, IClientOptionConfig> {
    const schemes = Object.entries(document.components?.securitySchemes ?? {}).sort(
      ([left], [right]) => this.specWalkService.compareByCodePoint(left, right),
    );
    const options: Record<string, IClientOptionConfig> = {};
    for (const [schemeName, scheme] of schemes) {
      for (const role of this.listRoles(scheme)) {
        const baseName = this.toCredentialBaseName(schemeName, role);
        const optionName = this.claimOptionName(options, baseName);
        options[optionName] = {
          type: 'string',
          read_env: this.toReadEnv(orgPrefix, optionName),
          auth: { security_scheme: schemeName, role },
        };
      }
    }
    return options;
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

  /** The option name a scheme's role starts from, before any `_2` is added. */
  private toCredentialBaseName(schemeName: string, role: CredentialRole): string {
    const schemeWords = toPropertySnakeName(schemeName);
    return role === 'value' && !authSuffixPattern.test(schemeWords)
      ? schemeWords
      : `${schemeWords}_${role}`;
  }

  /** Picks the first option name from `baseName` that no option has taken. */
  private claimOptionName(options: Record<string, IClientOptionConfig>, baseName: string): string {
    let candidate = baseName;
    for (let number = 2; Object.hasOwn(options, candidate); number += 1) {
      candidate = `${baseName}_${number}`;
    }
    return candidate;
  }

  /**
   * Adds one `server_variable` option for each `{var}` of the servers' URLs, so a templated URL has
   * every placeholder filled and the fresh config has no `Environment/InvalidURL` (F10).
   *
   * @remarks
   * Stainlex-own: variables are met in server order and the first server's definition of a variable
   * wins; the option is named after the variable; its `default` and `description` come from the
   * server's `variables` entry, so a variable without an entry gives a required option; the entry's
   * `enum` is not written, because F10 has no key for it.
   */
  private addServerVariableOptions(
    options: Record<string, IClientOptionConfig>,
    servers: readonly IOpenApiServer[],
    orgPrefix: string,
  ): void {
    const seenVariables = new Set<string>();
    for (const server of servers) {
      for (const [, variableName] of server.url.matchAll(serverVariablePattern)) {
        if (variableName === undefined || seenVariables.has(variableName)) {
          continue;
        }
        seenVariables.add(variableName);
        const definition = server.variables?.[variableName];
        const optionName = this.claimOptionName(options, toPropertySnakeName(variableName));
        options[optionName] = {
          type: 'string',
          read_env: this.toReadEnv(orgPrefix, optionName),
          server_variable: variableName,
          ...(definition === undefined
            ? {}
            : { default: definition.default, description: definition.description }),
        };
      }
    }
  }

  /**
   * One environment per server, the first being the default because F10 takes the first entry.
   *
   * @remarks
   * Stainlex-own: the name is the `description` written as snake_case words, `environment_<n>` (the
   * server's 1-based position) when it has none, and a name an earlier server took gets `_<n>`
   * appended. A URL is kept as written, `{variable}` templates included, which
   * `addServerVariableOptions` fills.
   */
  private guessEnvironments(servers: readonly IOpenApiServer[]): Record<string, string> {
    const environments: Record<string, string> = {};
    servers.forEach((server, index) => {
      const position = index + 1;
      const described = toPropertySnakeName(server.description ?? '');
      const name = described === '' ? `${undescribedEnvironmentPrefix}${position}` : described;
      environments[Object.hasOwn(environments, name) ? `${name}_${position}` : name] = server.url;
    });
    return environments;
  }

  /**
   * The newest verified top-level edition and the newest verified edition of each enabled target
   * (F9).
   *
   * @remarks
   * A target the edition registry has no verified row for is left out, as `EditionService.resolve`
   * leaves out a target it has no row for.
   */
  private guessEditions(targets: readonly string[]): IResolvedEditions {
    const topLevel = this.editionService.newestVerifiedEdition(topLevelEditionScope);
    if (topLevel === null) {
      throw new TopLevelEditionMissingException();
    }
    return {
      topLevel,
      byTarget: targets.flatMap((target) => {
        const edition = this.editionService.newestVerifiedEdition(target);
        return edition === null ? [] : [{ target, edition }];
      }),
    };
  }

  /** `<ORG>_<NAME>`, with `<ORG>` left off when it is empty. */
  private toReadEnv(orgPrefix: string, optionName: string): string {
    return [orgPrefix, optionName.toUpperCase()].filter((word) => word !== '').join(envSeparator);
  }

  /** Upper-cases a name as snake words: non-alphanumeric runs become one `_`. */
  private toUpperSnake(name: string): string {
    return toPropertySnakeName(name).toUpperCase();
  }
}
