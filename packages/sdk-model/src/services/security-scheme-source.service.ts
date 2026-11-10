import type { ISecuritySchemeConfig, IStainlessConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type {
  IOpenApiSecurityScheme,
  OpenApiSecurityRequirement,
  SpecPointerService,
} from '@stainlex/openapi';

import type { IClientAuthHeader } from '../interfaces/i-client-auth-header.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IMissingSchemeDescription } from '../interfaces/i-missing-scheme-description.js';
import type { ISchemaFinding } from '../interfaces/i-schema-finding.js';
import type { ISecurityRequirementModel } from '../interfaces/i-security-requirement-model.js';
import type { ISecuritySchemeResolution } from '../interfaces/i-security-scheme-resolution.js';
import type { IWrittenSecurityScheme } from '../interfaces/i-written-security-scheme.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { SecuritySchemeCheckService } from './security-scheme-check.service.js';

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
 * - A scheme written as an internal `$ref` is resolved to the scheme it names, through any chain.
 * - The schemes are resolved once per build, memoised on the build's `reportedSchemaFindings` set,
 *   which is created per build.
 */
export class SecuritySchemeSourceService {
  private readonly resolutionsByBuild = new WeakMap<Set<string>, ISecuritySchemeResolution>();

  /**
   * @param specPointerService - writes the pointers a finding about a spec scheme sits at.
   * @param keyPathService - writes the config key paths a finding names.
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   * @param securitySchemeCheckService - follows a `$ref` scheme and checks a scheme is valid.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly keyPathService: KeyPathService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly securitySchemeCheckService: SecuritySchemeCheckService,
  ) {}

  /**
   * Resolves the valid security schemes by name: the spec's, each replaced by the config's entry of
   * its name that sets `type`, then the config's other whole schemes.
   *
   * @param context - the config, the spec and the collector.
   * @returns the valid schemes. An invalid one is reported, once per build, and left out. A scheme
   *   the config replaced carries no `x-stainless-auth` of the spec's.
   */
  resolveSchemes(context: IModelDeclarationContext): ReadonlyMap<string, IOpenApiSecurityScheme> {
    return this.resolveOncePerBuild(context).schemes;
  }

  /**
   * Maps each endpoint to the headers the client sends on its requests through an auth scheme: the
   * `name` of each valid `apiKey` scheme sent in a header that a client option binds by
   * `auth.security_scheme` (F11). A header parameter of such a name is client-managed, as a
   * `default_headers` key is (OD-59 follow-up).
   *
   * @remarks
   * - A scheme no option binds is never sent by the client, so its header stays the caller's.
   * - Only an `apiKey` header counts, as the OD-59 follow-up names it. An `http` scheme's
   *   `Authorization` is not listed, so a spec `Authorization` header stays a params field (open,
   *   UNCONFIRMED against Stainless; owner F11, phase 2).
   * - Under per-endpoint security the client sends a scheme only on an operation whose effective
   *   security (its own, else the root list) names it in some alternative, so only there is its
   *   header listed (ruling OM-9). Without it every supplied credential is sent on every request
   *   (F11 target contract 4), so every endpoint lists every bound header.
   * - Nothing is reported here: `resolveEffectiveSecurity` reports an undefined name for the
   *   endpoints that are written.
   *
   * @param endpoints - every spec endpoint.
   * @param isPerEndpointSecurity - whether per-endpoint security is on (F11 target contract 5).
   * @param context - the config, the spec and the collector.
   * @returns the header names by endpoint key, in the config's option order. A lookup only.
   */
  mapClientAuthHeaderNames(
    endpoints: readonly IEndpoint[],
    isPerEndpointSecurity: boolean,
    context: IModelDeclarationContext,
  ): ReadonlyMap<string, readonly string[]> {
    const boundHeaders = this.listBoundAuthHeaders(context);
    const rootSecurity = this.resolveRootSecurity(context) ?? [];
    return new Map(
      endpoints.map(({ key, operation }) => {
        const alternatives =
          operation.security === undefined
            ? rootSecurity
            : this.mapToRequirementModels(operation.security);
        const listedNames = new Set(alternatives.flat().map(({ schemeName }) => schemeName));
        const sentHeaders = boundHeaders.filter(
          ({ schemeName }) => !isPerEndpointSecurity || listedNames.has(schemeName),
        );
        return [key, sentHeaders.map(({ headerName }) => headerName)];
      }),
    );
  }

  /**
   * Describes why a name that no valid scheme carries is unusable: written but not valid, so
   * skipped, or defined by neither the spec nor the config.
   *
   * @param name - the name a requirement, option or config entry uses.
   * @param context - the config, the spec and the collector.
   * @returns the clause that follows the name in a `Security/SchemeNotFound` message, and the fix.
   */
  describeMissingScheme(
    name: string,
    context: IModelDeclarationContext,
  ): IMissingSchemeDescription {
    const { schemes, skippedNames } = this.resolveOncePerBuild(context);
    if (skippedNames.has(name)) {
      return {
        reason: 'which is not valid and was skipped (see Security/SchemeNotValid)',
        fix: 'Correct the scheme as the Security/SchemeNotValid finding says.',
      };
    }
    const definedNames = [...schemes.keys()];
    return {
      reason:
        "which neither the spec's components.securitySchemes nor the config's security_schemes defines",
      fix:
        definedNames.length === 0
          ? 'Define the scheme under components.securitySchemes in the spec, or under security_schemes in the config.'
          : `Name one of the schemes the spec or the config defines: ${definedNames.join(', ')}.`,
    };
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
    const { schemes } = this.resolveOncePerBuild(context);
    alternatives.forEach((alternative, index) => {
      for (const { schemeName } of alternative) {
        if (!schemes.has(schemeName)) {
          this.reportUndefinedScheme(schemeName, index, listSegments, context);
        }
      }
    });
    return alternatives;
  }

  /**
   * Raises `Security/MissingConfiguration` (Note), once, at the document root, when the effective
   * root list is absent or empty although a scheme is defined: no operation then inherits any
   * authentication (F11). When Stainless raises it is UNCONFIRMED; a scheme counts as defined when
   * it is written, valid or not (the brief's reading, also UNCONFIRMED).
   *
   * @param context - the config, the spec and the collector.
   */
  reportMissingRootSecurity(context: IModelDeclarationContext): void {
    const rootSecurity = this.resolveRootSecurity(context);
    const { schemes, skippedNames } = this.resolveOncePerBuild(context);
    if ((rootSecurity?.length ?? 0) > 0 || schemes.size + skippedNames.size === 0) {
      return;
    }
    this.schemaDiagnosticService.report(context, {
      code: 'Security/MissingConfiguration',
      severity: DiagnosticSeverity.note,
      message:
        'Security schemes are defined but there is no usable root security list in the spec or the config, so no operation that has no security of its own sends any credential.',
      jsonPointer: '',
      fix: 'Add a root security list to the spec, or a security list to the config, that names the scheme to apply.',
    });
  }

  /**
   * Lists the valid `apiKey` schemes sent in a header that a client option binds, with their
   * header names, in the config's option order.
   */
  private listBoundAuthHeaders(context: IModelDeclarationContext): IClientAuthHeader[] {
    const { schemes } = this.resolveOncePerBuild(context);
    return Object.values(context.config.client_settings?.opts ?? {}).flatMap(({ auth }) => {
      const schemeName = auth?.security_scheme;
      if (schemeName === undefined) {
        return [];
      }
      const scheme = schemes.get(schemeName);
      return scheme?.type === 'apiKey' && scheme.in === 'header' && scheme.name !== undefined
        ? [{ schemeName, headerName: scheme.name }]
        : [];
    });
  }

  /** Maps requirements, scheme names each mapped to scopes, to the alternatives of the SDK model. */
  private mapToRequirementModels(
    requirements: NonNullable<IStainlessConfig['security']>,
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

  /**
   * Reads a config entry that sets `type` as a spec scheme, leaving its `x-stainless-auth` to the
   * auth service.
   *
   * @remarks
   * A config `apiKey` entry without `in` is sent in a header: the config reference documents `in`
   * as optional with that default [S] (config-reference-client-and-runtime.md). A spec scheme stays
   * strict, because OpenAPI requires `in` there.
   */
  private toOpenApiScheme(entry: ISecuritySchemeConfig): IOpenApiSecurityScheme {
    const location = entry.type === 'apiKey' ? (entry.in ?? 'header') : entry.in;
    return { ...entry, in: location, [overlayOnlyKey]: undefined };
  }

  /**
   * Resolves the schemes once per build and keeps the result, because every operation and the
   * client ask for them and the answer is the same.
   */
  private resolveOncePerBuild(context: IModelDeclarationContext): ISecuritySchemeResolution {
    const known = this.resolutionsByBuild.get(context.reportedSchemaFindings);
    if (known !== undefined) {
      return known;
    }
    const resolution = this.resolveFromSources(context);
    this.resolutionsByBuild.set(context.reportedSchemaFindings, resolution);
    return resolution;
  }

  /** Reads the spec's schemes and the config's, checks each and reports the invalid ones. */
  private resolveFromSources(context: IModelDeclarationContext): ISecuritySchemeResolution {
    const written = this.listWrittenSchemes(context);
    const valid = written.filter((entry) => this.validateScheme(entry, context));
    this.reportEntriesWithoutType(context);
    const validNames = new Set(valid.map(({ name }) => name));
    return {
      schemes: new Map(valid.map(({ name, scheme }) => [name, scheme])),
      skippedNames: new Set(
        written.map(({ name }) => name).filter((name) => !validNames.has(name)),
      ),
    };
  }

  /**
   * Lists the schemes the build reads, before any is checked: the spec's (an internal `$ref`
   * followed) except those the config replaces, then the config's entries that set `type`.
   */
  private listWrittenSchemes(context: IModelDeclarationContext): IWrittenSecurityScheme[] {
    const configSchemes = context.config.security_schemes ?? {};
    const configNames = context.keyOrder
      .listChildNames(['security_schemes'])
      .filter((name) => configSchemes[name]?.type !== undefined);
    const fromSpec = Object.entries(context.spec.document.components?.securitySchemes ?? {})
      .filter(([name]) => !configNames.includes(name))
      .map(([name, scheme]) => ({
        name,
        scheme: this.securitySchemeCheckService.followReferences(scheme, context.spec),
        isFromConfig: false,
      }));
    const fromConfig = configNames.flatMap((name) => {
      const entry = configSchemes[name];
      return entry === undefined
        ? []
        : [{ name, scheme: this.toOpenApiScheme(entry), isFromConfig: true }];
    });
    return [...fromSpec, ...fromConfig];
  }

  /**
   * Checks a scheme and reports it when it is not valid.
   *
   * @param written - the scheme and where it was written.
   * @param context - the config, the spec and the collector.
   * @returns whether the scheme is valid.
   */
  private validateScheme(
    { name, scheme, isFromConfig }: IWrittenSecurityScheme,
    context: IModelDeclarationContext,
  ): boolean {
    const reason = this.securitySchemeCheckService.describeInvalidity(scheme);
    if (reason === null) {
      return true;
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
    return false;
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
   * Reports each config entry that sets neither `type` nor only `x-stainless-auth`: its other keys
   * are ignored, its `x-stainless-auth` still applies, and the spec's scheme of its name stays as
   * it is.
   */
  private reportEntriesWithoutType(context: IModelDeclarationContext): void {
    const configSchemes = context.config.security_schemes ?? {};
    for (const name of context.keyOrder.listChildNames(['security_schemes'])) {
      const keys = Object.keys(configSchemes[name] ?? {});
      const isOverlay = keys.length === 1 && keys[0] === overlayOnlyKey;
      if (configSchemes[name]?.type === undefined && !isOverlay) {
        this.reportOnceAtConfigKey(
          ['security_schemes', name],
          {
            code: 'Security/SchemeNotValid',
            severity: DiagnosticSeverity.warning,
            message: `security_schemes.${name} sets neither type, to replace the scheme, nor only ${overlayOnlyKey}, to overlay it, so its keys other than ${overlayOnlyKey} are ignored.`,
            fix: `Set type to replace the scheme, or keep only ${overlayOnlyKey} to overlay it.`,
          },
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
    const { reason, fix } = this.describeMissingScheme(schemeName, context);
    const finding: Omit<ISchemaFinding, 'jsonPointer'> = {
      code: 'Security/SchemeNotFound',
      severity: DiagnosticSeverity.error,
      message: `The security requirement names ${schemeName}, ${reason}, so no client option can satisfy it.`,
      fix,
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
