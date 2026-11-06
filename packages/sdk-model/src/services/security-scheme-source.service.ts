import type { ISecuritySchemeConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type {
  IOpenApiSecurityScheme,
  OpenApiSecurityRequirement,
  SpecPointerService,
} from '@stainlex/openapi';

import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { ISchemaFinding } from '../interfaces/i-schema-finding.js';
import type { ISecurityRequirementModel } from '../interfaces/i-security-requirement-model.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/** The security requirements as the config and the spec write them: scheme names mapped to scopes. */
type SecurityRequirements = ReadonlyArray<Readonly<Record<string, readonly string[]>>>;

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

/** The one key a config scheme entry may hold to overlay the spec scheme instead of replacing it. */
const overlayOnlyKey = 'x-stainless-auth';

/**
 * Decides which security schemes and which root security list the SDK model reads (F11 "Scheme
 * sources"): the spec's, with the config's `security_schemes` and `security` applied over them.
 *
 * @remarks
 * - A config `security_schemes.<name>` that sets `type` replaces the spec scheme of that name whole,
 *   and its own `x-stainless-auth` applies; a name the spec lacks adds a scheme. An entry holding
 *   only `x-stainless-auth` overlays the spec scheme's (F8). The ruling that the replacement is
 *   whole is UNCONFIRMED (D38): the reference says only that it replaces by name.
 * - A config `security` replaces the spec's root list. An operation's own `security` still wins.
 * - An invalid scheme is `Security/SchemeNotValid` (Warning) and is skipped, so no option binds to
 *   it silently.
 */
export class SecuritySchemeSourceService {
  /**
   * @param specPointerService - writes the pointers a finding about a spec scheme sits at.
   * @param keyPathService - writes the config key paths a finding names.
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly keyPathService: KeyPathService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
  ) {}

  /**
   * Resolves the valid security schemes by name: the spec's, each replaced by the config's entry of
   * its name that sets `type`, then the config's other whole schemes. A scheme written as a `$ref`
   * is not read, as before.
   *
   * @param context - the config, the spec and the collector.
   * @returns the valid schemes. An invalid one is reported, once per build, and left out. A scheme
   *   the config replaced carries no `x-stainless-auth` of the spec's.
   */
  resolveSchemes(context: IModelDeclarationContext): ReadonlyMap<string, IOpenApiSecurityScheme> {
    const configSchemes = context.config.security_schemes ?? {};
    const configNames = context.keyOrder
      .listChildNames(['security_schemes'])
      .filter((name) => configSchemes[name]?.type !== undefined);
    const specSchemes = Object.entries(context.spec.document.components?.securitySchemes ?? {});
    const entries = [
      ...specSchemes
        .filter(([name, scheme]) => scheme.$ref === undefined && !configNames.includes(name))
        .flatMap(([name, scheme]) => this.toValidEntry(name, scheme, false, context)),
      ...configNames.flatMap((name) => {
        const entry = configSchemes[name];
        return entry === undefined
          ? []
          : this.toValidEntry(name, this.toOpenApiScheme(entry), true, context);
      }),
    ];
    this.reportEntriesWithoutType(context);
    return new Map(entries);
  }

  /**
   * Resolves the root security list: the config's `security` when it sets one, else the spec's.
   *
   * @param context - the config and the spec.
   * @returns the alternatives, each the schemes it requires together with their scopes, or `null`
   *   when neither source writes a root list.
   */
  resolveRootSecurity(context: IModelDeclarationContext): ISecurityRequirementModel[][] | null {
    const requirements = context.config.security ?? context.spec.document.security;
    return requirements === undefined ? null : this.mapToRequirementModels(requirements);
  }

  /**
   * Resolves an operation's effective security: its own `security`, else the root list, and raises
   * `Security/SchemeNotFound` for each scheme name no valid scheme carries.
   *
   * @remarks
   * An undefined name stays in its alternative, which no client option can satisfy (an option that
   * names it raises the same finding), so it is never read as no authentication. The finding sits
   * at the name inside the list that holds it, in the spec or the config, so a root list that many
   * operations inherit is reported once.
   *
   * @param operationSecurity - the operation's own `security`, or `undefined` when it has none.
   * @param operationSegments - the pointer segments of the operation's `security` list.
   * @param context - the config, the spec and the collector.
   * @returns the alternatives; empty when no security applies.
   */
  resolveEffectiveSecurity(
    operationSecurity: readonly OpenApiSecurityRequirement[] | undefined,
    operationSegments: readonly string[],
    context: IModelDeclarationContext,
  ): ISecurityRequirementModel[][] {
    const alternatives =
      operationSecurity === undefined
        ? (this.resolveRootSecurity(context) ?? [])
        : this.mapToRequirementModels(operationSecurity);
    const listSegments = this.locateList(
      operationSecurity !== undefined,
      operationSegments,
      context,
    );
    const definedNames = [...this.resolveSchemes(context).keys()];
    alternatives.forEach((alternative, index) => {
      for (const { schemeName } of alternative) {
        if (!definedNames.includes(schemeName)) {
          this.reportUndefinedScheme(schemeName, index, listSegments, context);
        }
      }
    });
    return alternatives;
  }

  /**
   * Raises `Security/MissingConfiguration` (Note), once, at the document root, when the effective
   * root list is absent or empty although a scheme is defined: no operation then inherits any
   * authentication (F11). When Stainless raises it is UNCONFIRMED.
   *
   * @param context - the config, the spec and the collector.
   */
  reportMissingRootSecurity(context: IModelDeclarationContext): void {
    const rootSecurity = this.resolveRootSecurity(context);
    if ((rootSecurity?.length ?? 0) > 0 || this.resolveSchemes(context).size === 0) {
      return;
    }
    this.schemaDiagnosticService.report(context, {
      code: 'Security/MissingConfiguration',
      severity: DiagnosticSeverity.note,
      message:
        'The spec defines security schemes but no root security list, so no operation that has no security of its own sends any credential.',
      jsonPointer: '',
      fix: 'Add a root security list to the spec, or a security list to the config, that names the scheme to apply.',
    });
  }

  /** Maps requirements, scheme names each mapped to scopes, to the alternatives of the SDK model. */
  private mapToRequirementModels(
    requirements: SecurityRequirements,
  ): ISecurityRequirementModel[][] {
    return requirements.map((requirement) =>
      Object.entries(requirement).map(([schemeName, scopes]) => ({ schemeName, scopes })),
    );
  }

  /**
   * Says where the list that holds an operation's effective requirements is written: the
   * operation's own, the config's root list (`null`), or the spec's root list.
   */
  private locateList(
    isOwn: boolean,
    operationSegments: readonly string[],
    context: IModelDeclarationContext,
  ): readonly string[] | null {
    if (isOwn) {
      return operationSegments;
    }
    return context.config.security === undefined ? ['security'] : null;
  }

  /** Reads a config entry that sets `type` as a spec scheme, leaving its `x-stainless-auth` to the auth service. */
  private toOpenApiScheme(entry: ISecuritySchemeConfig): IOpenApiSecurityScheme {
    return { ...entry, [overlayOnlyKey]: undefined };
  }

  /**
   * Checks a scheme and reports it when it is not valid.
   *
   * @param name - the scheme's name.
   * @param scheme - the scheme.
   * @param isFromConfig - whether the scheme was written under `security_schemes` in the config.
   * @param context - the config, the spec and the collector.
   * @returns the scheme's entry when it is valid; none otherwise.
   */
  private toValidEntry(
    name: string,
    scheme: IOpenApiSecurityScheme,
    isFromConfig: boolean,
    context: IModelDeclarationContext,
  ): Array<[string, IOpenApiSecurityScheme]> {
    const reason = this.describeInvalidity(scheme);
    if (reason === null) {
      return [[name, scheme]];
    }
    if (isFromConfig) {
      this.reportInvalidConfigScheme(name, reason, context);
    } else {
      this.schemaDiagnosticService.report(context, {
        code: 'Security/SchemeNotValid',
        severity: DiagnosticSeverity.warning,
        message: `The security scheme ${name} is skipped: ${reason}.`,
        jsonPointer: this.specPointerService.format(['components', 'securitySchemes', name]),
        fix: 'Complete the scheme as OpenAPI defines it.',
      });
    }
    return [];
  }

  /**
   * Says why a scheme is not valid, or `null` when it is.
   *
   * @remarks
   * An `openIdConnect` or `mutualTLS` scheme is valid but no target writes it, as before.
   */
  private describeInvalidity(scheme: IOpenApiSecurityScheme): string | null {
    const { type } = scheme;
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

  /** Reports an invalid scheme of the config, at its key. */
  private reportInvalidConfigScheme(
    name: string,
    reason: string,
    context: IModelDeclarationContext,
  ): void {
    this.reportOnceAtConfigKey(
      ['security_schemes', name],
      {
        code: 'Security/SchemeNotValid',
        severity: DiagnosticSeverity.warning,
        message: `The security scheme ${name} is skipped: ${reason}.`,
        fix: 'Complete the scheme as OpenAPI defines it.',
      },
      context,
    );
  }

  /**
   * Reports each config entry that sets neither `type` nor only `x-stainless-auth`: it is skipped,
   * so the spec's scheme of its name stays as it is.
   */
  private reportEntriesWithoutType(context: IModelDeclarationContext): void {
    const configSchemes = context.config.security_schemes ?? {};
    for (const name of context.keyOrder.listChildNames(['security_schemes'])) {
      const keys = Object.keys(configSchemes[name] ?? {});
      const isOverlay = keys.length === 1 && keys[0] === overlayOnlyKey;
      if (configSchemes[name]?.type === undefined && !isOverlay) {
        this.reportInvalidConfigScheme(
          name,
          `an entry sets either type, to replace the scheme, or only ${overlayOnlyKey}, to overlay it`,
          context,
        );
      }
    }
  }

  /**
   * Reports a requirement that names a scheme no valid scheme carries, at the name in its list.
   *
   * @param schemeName - the undefined name.
   * @param index - the index of the alternative that holds it.
   * @param listSegments - the pointer segments of the spec list that holds it, or `null` when the
   *   list is the config's `security`.
   * @param context - the config, the spec and the collector.
   */
  private reportUndefinedScheme(
    schemeName: string,
    index: number,
    listSegments: readonly string[] | null,
    context: IModelDeclarationContext,
  ): void {
    const definedNames = [...this.resolveSchemes(context).keys()];
    const finding: Omit<ISchemaFinding, 'jsonPointer'> = {
      code: 'Security/SchemeNotFound',
      severity: DiagnosticSeverity.error,
      message: `The security requirement names ${schemeName}, which components.securitySchemes does not define, so no client option can satisfy it.`,
      fix:
        definedNames.length === 0
          ? 'Define the scheme under components.securitySchemes in the spec.'
          : `Name one of the schemes the spec defines: ${definedNames.join(', ')}.`,
    };
    if (listSegments === null) {
      this.reportOnceAtConfigKey(
        ['security', this.keyPathService.toToken(String(index), true), schemeName],
        finding,
        context,
      );
      return;
    }
    this.schemaDiagnosticService.report(context, {
      ...finding,
      jsonPointer: this.specPointerService.format([...listSegments, String(index), schemeName]),
    });
  }

  /** Raises one finding at a config key, unless the build has raised it there already. */
  private reportOnceAtConfigKey(
    tokens: readonly string[],
    finding: Omit<ISchemaFinding, 'jsonPointer'>,
    context: IModelDeclarationContext,
  ): void {
    const keyPath = this.keyPathService.format(tokens);
    const key = `${finding.code} config:${keyPath}`;
    if (context.reportedSchemaFindings.has(key)) {
      return;
    }
    context.reportedSchemaFindings.add(key);
    context.collector.add({
      ...finding,
      location: this.keyPathService.locateConfigKey(context.configDocument, tokens),
      target: null,
    });
  }
}
