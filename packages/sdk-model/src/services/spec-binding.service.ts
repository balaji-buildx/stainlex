import type {
  IJsonObject,
  IResourceConfig,
  ISecuritySchemeAuthConfig,
  JsonValue,
  KeyPathService,
} from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { SpecPointerService } from '@stainlex/openapi';

import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodDeclaration } from '../interfaces/i-method-declaration.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { ISecuritySchemeModel } from '../interfaces/i-security-scheme-model.js';
import type { MethodExtensionService } from './method-extension.service.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/** The reserved resource whose methods sit on the client (F6). */
const clientResourceName = '$client';

/** The first character of a reserved resource name. */
const reservedNamePrefix = '$';

/** An `x-stainless-method` path: two or more dot-separated names. */
const methodPathPattern = /^[^.\s]+(?:\.[^.\s]+)+$/;

/** The `x-stainless-auth` keys and the JSON kind each value must be (F11). */
const authKeyKinds: ReadonlyArray<[keyof ISecuritySchemeAuthConfig, string]> = [
  ['scheme_keyword', 'string'],
  ['disable_base64', 'boolean'],
];

/**
 * Resolves what the config and the spec's `x-stainless-*` extensions both configure, the config
 * winning (F8).
 *
 * @remarks
 * Methods, from `x-stainless-method` on each operation, in spec order:
 * - the path names a resource the config has (with its sub-resources) and a method name, or
 *   `$client.<method>`; a resource the config lacks, `$shared`, another reserved name, or a method
 *   named like a sub-resource beside it (a top-level resource, for `$client`) is
 *   `Method/XStainlessInvalid` (Error; UNCONFIRMED, D38, as `Model/XStainlessInvalid` is for a model);
 * - an operation the config already binds, or a method the config already declares, is
 *   `Method/XStainlessAlreadyConfigured` (Warning), once, and the config's binding is used;
 * - a path an earlier operation already declared is `Method/XStainlessDuplicate` (Warning) and
 *   skipped.
 *
 * Security schemes: a `security_schemes.<name>.x-stainless-auth` in the config wins over the spec
 * scheme's, which then raises `OAS/ExtensionOverriddenByConfig` (Note). The whole block wins, not
 * key by key (UNCONFIRMED, D38).
 */
export class SpecBindingService {
  /**
   * @param specPointerService - writes and locates the extensions' pointers.
   * @param keyPathService - writes the config key paths a finding names.
   * @param methodExtensionService - reads each `x-stainless-method` value.
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly keyPathService: KeyPathService,
    private readonly methodExtensionService: MethodExtensionService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
  ) {}

  /**
   * Lists the methods the spec declares with `x-stainless-method`, less those the config wins.
   *
   * @param context - the spec, the config and its key order, and the collector.
   * @param endpoints - every endpoint of the spec, in spec order.
   * @returns one declaration per bound operation, in spec order, its `endpoint` the operation's.
   */
  listSpecMethods(
    context: IModelDeclarationContext,
    endpoints: readonly IEndpoint[],
  ): IMethodDeclaration[] {
    const configEndpointKeys = this.collectConfigEndpointKeys(context.config.resources);
    const declaredPaths = new Set<string>();
    return endpoints.flatMap((endpoint) => {
      const extension = endpoint.operation['x-stainless-method'];
      if (extension === undefined) {
        return [];
      }
      const jsonPointer = this.specPointerService.format([
        'paths',
        endpoint.path,
        endpoint.httpMethod,
        'x-stainless-method',
      ]);
      const value = this.methodExtensionService.readExtension(extension, jsonPointer, context);
      const target = value === null ? null : this.resolveTarget(value.path, jsonPointer, context);
      if (value === null || target === null) {
        return [];
      }
      const isConfigured =
        configEndpointKeys.has(endpoint.key) || this.isConfigMethod(target, context);
      if (isConfigured || declaredPaths.has(value.path)) {
        this.reportSkipped(value.path, isConfigured, jsonPointer, context);
        return [];
      }
      declaredPaths.add(value.path);
      this.methodExtensionService.reportUnreadKeys(extension, jsonPointer, context);
      return [
        {
          ...target,
          declaration: { ...value.declaration, endpoint: endpoint.key },
          location: this.specPointerService.locateNode(context.spec.positions, jsonPointer),
          annotationPointer: jsonPointer,
        },
      ];
    });
  }

  /**
   * Resolves a security scheme's `x-stainless-auth`: the config's when it sets one, else the
   * spec's.
   *
   * @param name - the scheme's name in `components.securitySchemes`.
   * @param specAuth - the spec scheme's `x-stainless-auth`, untrusted, if it has one.
   * @param context - the config, the spec and the collector.
   * @returns the auth keyword and whether base64 is disabled.
   */
  resolveAuth(
    name: string,
    specAuth: JsonValue | undefined,
    context: IModelDeclarationContext,
  ): Pick<ISecuritySchemeModel, 'authKeyword' | 'isBase64Disabled'> {
    const schemes = context.config.security_schemes ?? {};
    const configAuth = Object.hasOwn(schemes, name)
      ? schemes[name]?.['x-stainless-auth']
      : undefined;
    const jsonPointer = this.specPointerService.format([
      'components',
      'securitySchemes',
      name,
      'x-stainless-auth',
    ]);
    if (configAuth !== undefined && specAuth !== undefined) {
      this.reportOverridden(name, jsonPointer, context);
    }
    const auth = configAuth ?? this.readSpecAuth(specAuth, jsonPointer, context);
    return {
      authKeyword: auth.scheme_keyword ?? null,
      isBase64Disabled: auth.disable_base64 === true,
    };
  }

  /**
   * Reports each config `security_schemes.<name>.x-stainless-auth` that applies to no scheme the
   * client describes, which would otherwise change nothing silently (P1):
   * `Security/SchemeNotFound` (Error) for a scheme the spec does not define, and
   * `Config/NotYetHonoured` (Note: no generated output depends on it) for one no client option
   * supplies.
   *
   * @param describedNames - the schemes the client describes: those its options supply.
   * @param context - the config, its key order and positions, the spec and the collector.
   */
  reportUnappliedConfigAuth(
    describedNames: readonly string[],
    context: IModelDeclarationContext,
  ): void {
    const specSchemes = context.spec.document.components?.securitySchemes ?? {};
    const configSchemes = context.config.security_schemes ?? {};
    for (const name of context.keyOrder.listChildNames(['security_schemes'])) {
      const hasAuth = configSchemes[name]?.['x-stainless-auth'] !== undefined;
      if (!hasAuth || describedNames.includes(name)) {
        continue;
      }
      this.reportUnappliedAuth(name, Object.hasOwn(specSchemes, name), context);
    }
  }

  /** Reports one config `x-stainless-auth` that applies to no scheme the client describes. */
  private reportUnappliedAuth(
    name: string,
    isInSpec: boolean,
    context: IModelDeclarationContext,
  ): void {
    const keyPath = this.keyPathService.format(['security_schemes', name, 'x-stainless-auth']);
    context.collector.add({
      code: isInSpec ? 'Config/NotYetHonoured' : 'Security/SchemeNotFound',
      severity: isInSpec ? DiagnosticSeverity.note : DiagnosticSeverity.error,
      message: isInSpec
        ? `${keyPath} is not honoured: no client option supplies ${name}, so no generated output depends on it.`
        : `${keyPath} names the security scheme ${name}, which the spec's components.securitySchemes does not define.`,
      location: { spec: null, config: context.configDocument.positions.positionOf(keyPath) },
      target: null,
      fix: null,
    });
  }

  /**
   * Resolves where an `x-stainless-method` path puts its method, reporting a path it cannot use.
   *
   * @returns the resource's key tokens and the method name, or `null`.
   */
  private resolveTarget(
    path: string,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): Pick<IMethodDeclaration, 'resourceKeyTokens' | 'name'> | null {
    if (!methodPathPattern.test(path)) {
      this.methodExtensionService.reportInvalidSyntax(
        jsonPointer,
        `x-stainless-method ${path} is not "<resource>.<method>"`,
        context,
      );
      return null;
    }
    const names = path.split('.');
    const name = names.pop() ?? '';
    const resourceKeyTokens = this.resolveResourceTokens(names, context);
    const problem =
      resourceKeyTokens === null
        ? `x-stainless-method ${path} names a resource the config does not have, or one that holds no methods`
        : this.findNameConflict(resourceKeyTokens, name, context);
    if (resourceKeyTokens === null || problem !== null) {
      this.methodExtensionService.reportInvalid(jsonPointer, problem ?? '', context);
      return null;
    }
    return { resourceKeyTokens, name };
  }

  /**
   * Resolves a resource path, `accounts` then each sub-resource, to the resource's config key
   * tokens.
   *
   * @returns the tokens, or `null` when the config has no such resource, or it is `$shared` or
   *   another reserved name (only `$client` holds methods, and has no sub-resources).
   */
  private resolveResourceTokens(
    resourceNames: readonly string[],
    context: IModelDeclarationContext,
  ): string[] | null {
    const [topName, ...nestedNames] = resourceNames;
    if (topName === clientResourceName) {
      return nestedNames.length === 0 ? ['resources', clientResourceName] : null;
    }
    if (topName === undefined || topName.startsWith(reservedNamePrefix)) {
      return null;
    }
    let tokens = ['resources', topName];
    if (!context.keyOrder.listChildNames(['resources']).includes(topName)) {
      return null;
    }
    for (const nestedName of nestedNames) {
      const subresourceTokens = [...tokens, 'subresources'];
      if (!context.keyOrder.listChildNames(subresourceTokens).includes(nestedName)) {
        return null;
      }
      tokens = [...subresourceTokens, nestedName];
    }
    return tokens;
  }

  /**
   * Finds a resource beside the method with the method's name, which would shadow it.
   *
   * @returns why the method cannot be declared, or `null` when nothing conflicts.
   */
  private findNameConflict(
    resourceKeyTokens: readonly string[],
    name: string,
    context: IModelDeclarationContext,
  ): string | null {
    const isClient = resourceKeyTokens[1] === clientResourceName;
    const resourceNames = context.keyOrder.listChildNames(
      isClient ? ['resources'] : [...resourceKeyTokens, 'subresources'],
    );
    return resourceNames.includes(name)
      ? `x-stainless-method names the method ${name}, which a resource beside it is already named`
      : null;
  }

  /** Whether the config already declares a method of this name in this resource. */
  private isConfigMethod(
    target: Pick<IMethodDeclaration, 'resourceKeyTokens' | 'name'>,
    context: IModelDeclarationContext,
  ): boolean {
    return context.keyOrder
      .listChildNames([...target.resourceKeyTokens, 'methods'])
      .includes(target.name);
  }

  /**
   * Collects the endpoint every configured method names, at any depth, `$client` included.
   *
   * @returns the `"<verb> <path>"` texts as written: a lookup only, never iterated (P3).
   */
  private collectConfigEndpointKeys(
    resources: Readonly<Record<string, IResourceConfig | undefined>> | undefined,
  ): Set<string> {
    const keys = new Set<string>();
    for (const resource of Object.values(resources ?? {})) {
      const resourceKeys = [
        ...this.listMethodEndpoints(resource),
        ...this.collectConfigEndpointKeys(resource?.subresources),
      ];
      resourceKeys.forEach((key) => keys.add(key));
    }
    return keys;
  }

  /** Lists the endpoint each of a resource's own methods names, the shorthand or `endpoint`. */
  private listMethodEndpoints(resource: IResourceConfig | undefined): string[] {
    return Object.values(resource?.methods ?? {}).flatMap((method) => {
      const endpoint = typeof method === 'string' ? method : method.endpoint;
      return endpoint === undefined ? [] : [endpoint];
    });
  }

  /** Reports an annotation the config wins, or a duplicate of an earlier one. */
  private reportSkipped(
    path: string,
    isConfigured: boolean,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): void {
    this.schemaDiagnosticService.report(
      context,
      isConfigured
        ? {
            code: 'Method/XStainlessAlreadyConfigured',
            severity: DiagnosticSeverity.warning,
            message: `x-stainless-method ${path} is ignored: the config already binds this operation or declares this method.`,
            jsonPointer,
            fix: 'Remove the annotation, or the method from the config.',
          }
        : {
            code: 'Method/XStainlessDuplicate',
            severity: DiagnosticSeverity.warning,
            message: `x-stainless-method ${path} is already on an earlier operation, so this one is skipped.`,
            jsonPointer,
            fix: 'Give each operation its own method path.',
          },
    );
  }

  /** Reports a spec `x-stainless-auth` the config's replaces. */
  private reportOverridden(
    name: string,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): void {
    const keyPath = this.keyPathService.format(['security_schemes', name, 'x-stainless-auth']);
    context.collector.add({
      code: 'OAS/ExtensionOverriddenByConfig',
      severity: DiagnosticSeverity.note,
      message: `The spec's x-stainless-auth on ${name} is ignored: ${keyPath} in the config wins.`,
      location: {
        spec: this.specPointerService.locateNode(context.spec.positions, jsonPointer).spec,
        config: context.configDocument.positions.positionOf(keyPath),
      },
      target: null,
      fix: null,
    });
  }

  /**
   * Reads a spec scheme's `x-stainless-auth`, reporting a key of the wrong kind, which is ignored.
   * A value that is not a mapping is reported by the extension scan.
   */
  private readSpecAuth(
    specAuth: JsonValue | undefined,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): ISecuritySchemeAuthConfig {
    if (specAuth === undefined || !this.isJsonObject(specAuth)) {
      return {};
    }
    for (const [key, kind] of authKeyKinds) {
      const value = specAuth[key];
      if (value !== undefined && typeof value !== kind) {
        this.schemaDiagnosticService.report(context, {
          code: 'OAS/ExtensionShapeInvalid',
          severity: DiagnosticSeverity.warning,
          message: `x-stainless-auth.${key} must be a ${kind}, so it is ignored.`,
          jsonPointer: `${jsonPointer}/${key}`,
          fix: null,
        });
      }
    }
    const { scheme_keyword: schemeKeyword, disable_base64: disableBase64 } = specAuth;
    return {
      scheme_keyword: typeof schemeKeyword === 'string' ? schemeKeyword : undefined,
      disable_base64: typeof disableBase64 === 'boolean' ? disableBase64 : undefined,
    };
  }

  private isJsonObject(value: JsonValue): value is IJsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
