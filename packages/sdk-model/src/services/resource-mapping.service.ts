import type { IMethodConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodDeclaration } from '../interfaces/i-method-declaration.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceScope } from '../interfaces/i-resource-scope.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { EndpointAccountingService } from './endpoint-accounting.service.js';
import type { MethodBindingService } from './method-binding.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';

/** The method type that binds an endpoint; the default when `type` is absent (F6). */
const httpMethodType = 'http';

/** The method type that renames another method of the same resource (F6). */
const aliasMethodType = 'alias';

/**
 * Maps one resource's configured methods onto the spec's endpoints (F6).
 *
 * @remarks
 * - A method is the shorthand `"<verb> <path>"` or an object. An object's `type` defaults to `http`,
 *   which binds its `endpoint`; an `http` object without one is `Endpoint/NotHttp` (UNCONFIRMED, D38:
 *   F6 says only that `endpoint` is needed).
 * - `websocket` (F14) and `webhook_unwrap` (F17) methods are `Config/NotYetHonoured` (Error) and left
 *   out, so no target writes a method it cannot.
 * - An `alias` method (`to`) is resolved after every other method, because it may come before its
 *   target in source order. It takes its target's endpoint, parameters, unwrapped response and type
 *   names unchanged and claims no type name of its own. Its own `endpoint` can never apply
 *   (`Config/KeyNotApplicable`, Error, D49); its `positional_params`, `unwrap_response`,
 *   `body_param_name` and `default_request_options` are `Config/NotYetHonoured` (Error). A `to` that names
 *   no method of the same resource, or a method that is not `http`, is `Method/AliasTargetInvalid`
 *   (Error). An alias of an `http` method whose endpoint did not bind is left out without a second
 *   finding.
 * - `to` on an `http` method can never apply: `Config/KeyNotApplicable` (Error, D49).
 * - Each method's own `skip`, `only`, `deprecated` and `document` are read here; its excluded targets
 *   include its resource's.
 * - The methods operations declare with `x-stainless-method` (F8) follow the configured ones, in
 *   spec order, bound as an `http` method is; their findings are located at the annotation.
 */
export class ResourceMappingService {
  /**
   * @param keyPathService - writes the key path of a method, for its findings' position.
   * @param methodBindingService - binds each method to its endpoint.
   * @param endpointAccountingService - resolves each method's endpoint.
   * @param targetAttributeService - reads each method's excluded targets and deprecation.
   */
  constructor(
    private readonly keyPathService: KeyPathService,
    private readonly methodBindingService: MethodBindingService,
    private readonly endpointAccountingService: EndpointAccountingService,
    private readonly targetAttributeService: TargetAttributeService,
  ) {}

  /**
   * Maps every method of one resource.
   *
   * @param scope - the resource: its key tokens, config, type prefix and excluded targets.
   * @param context - the build context.
   * @returns the methods that could be bound, in the config's source order.
   */
  mapMethods(scope: IResourceScope, context: ISdkModelBuildContext): IMethodModel[] {
    const methods = this.listDeclarations(scope, context);
    const boundMethods = new Map<string, IMethodModel>();
    for (const method of methods) {
      const boundMethod = this.mapNonAliasMethod(scope, method, context);
      if (boundMethod !== null) {
        boundMethods.set(method.name, boundMethod);
      }
    }
    return methods.flatMap((method) => {
      const boundMethod =
        boundMethods.get(method.name) ?? this.mapAliasMethod(scope, method, boundMethods, context);
      return boundMethod === null ? [] : [boundMethod];
    });
  }

  /**
   * Lists a resource's method declarations: the config's in source order, less the dropped ones,
   * then those its operations declare with `x-stainless-method`, in spec order.
   */
  private listDeclarations(
    scope: IResourceScope,
    context: ISdkModelBuildContext,
  ): IMethodDeclaration[] {
    const resourcePath = this.keyPathService.format(scope.keyTokens);
    const configMethods = context.keyOrder
      .listChildNames([...scope.keyTokens, 'methods'])
      .filter((methodName) => !scope.droppedMethodNames.includes(methodName))
      .map((name) => ({
        resourceKeyTokens: scope.keyTokens,
        name,
        declaration: this.readDeclaration(scope, name),
        location: this.keyPathService.locateConfigKey(context.configDocument, [
          ...scope.keyTokens,
          'methods',
          name,
        ]),
        annotationPointer: null,
      }));
    const specMethods = context.specMethodDeclarations.filter(
      ({ resourceKeyTokens }) => this.keyPathService.format(resourceKeyTokens) === resourcePath,
    );
    return [...configMethods, ...specMethods];
  }

  /**
   * Maps one method that is not an alias: binds an `http` method, refuses a `websocket` or
   * `webhook_unwrap` one, and returns `null` for an alias, which is mapped second.
   */
  private mapNonAliasMethod(
    scope: IResourceScope,
    method: IMethodDeclaration,
    context: ISdkModelBuildContext,
  ): IMethodModel | null {
    const { declaration, location } = method;
    const methodTokens = [...scope.keyTokens, 'methods', method.name];
    const type = declaration.type ?? httpMethodType;
    if (type === aliasMethodType) {
      return null;
    }
    if (type !== httpMethodType) {
      this.reportUnhonouredType(type, location, context);
      return null;
    }
    this.reportIgnoredKey(
      [...methodTokens, 'to'],
      declaration.to === undefined ? null : 'Config/KeyNotApplicable',
      'an http method is not an alias, so to does not apply',
      context,
    );
    const endpoint = this.resolveEndpoint(declaration, location, context);
    if (endpoint === null) {
      return null;
    }
    const boundMethod = this.methodBindingService.bindMethod(
      {
        typePrefix: scope.typePrefix,
        methodTokens,
        declaration,
        annotationPointer: method.annotationPointer,
      },
      endpoint,
      context,
    );
    const attributes = this.readAttributes(scope, declaration, location, context);
    return {
      ...boundMethod,
      ...attributes,
      deprecation: attributes.deprecation ?? boundMethod.deprecation,
    };
  }

  /**
   * Maps one alias method onto the method it names, or reports a target it cannot name.
   */
  private mapAliasMethod(
    scope: IResourceScope,
    method: IMethodDeclaration,
    boundMethods: ReadonlyMap<string, IMethodModel>,
    context: ISdkModelBuildContext,
  ): IMethodModel | null {
    const { declaration, location } = method;
    if (declaration.type !== aliasMethodType) {
      return null;
    }
    const methodTokens = [...scope.keyTokens, 'methods', method.name];
    this.reportIgnoredAliasKeys(methodTokens, declaration, context);
    const target = declaration.to ?? null;
    const targetMethod = target === null ? undefined : boundMethods.get(target);
    if (targetMethod !== undefined) {
      return {
        ...targetMethod,
        name: method.name,
        aliasOf: targetMethod.name,
        ...this.readAttributes(scope, declaration, location, context),
      };
    }
    if (!this.isHttpMethod(scope, target)) {
      this.reportInvalidAliasTarget(scope, target, location, context);
    }
    return null;
  }

  /**
   * Reports the keys an alias does not apply. Its `endpoint` can never apply, because an alias
   * binds through `to` (`Config/KeyNotApplicable`, D49, ruling T36-b). Its `positional_params`,
   * `unwrap_response`, `body_param_name` and `default_request_options` (M2a task 28) are not honoured
   * on an alias yet (`Config/NotYetHonoured`): the alias calls its target with the target's own, and
   * whether Stainless lets an alias override them is UNCONFIRMED.
   */
  private reportIgnoredAliasKeys(
    methodTokens: readonly string[],
    declaration: IMethodConfig,
    context: ISdkModelBuildContext,
  ): void {
    this.reportIgnoredKey(
      [...methodTokens, 'endpoint'],
      declaration.endpoint === undefined ? null : 'Config/KeyNotApplicable',
      'an alias binds the endpoint of the method it points to, so endpoint does not apply',
      context,
    );
    const overrideKeys: ReadonlyArray<[string, boolean]> = [
      ['positional_params', declaration.positional_params !== undefined],
      ['unwrap_response', declaration.unwrap_response !== undefined],
      ['body_param_name', declaration.body_param_name !== undefined],
      ['default_request_options', declaration.default_request_options !== undefined],
    ];
    for (const [key, isSet] of overrideKeys) {
      this.reportIgnoredKey(
        [...methodTokens, key],
        isSet ? 'Config/NotYetHonoured' : null,
        `${key} is not honoured on an alias yet, so the alias calls the method it points to with that method's own`,
        context,
      );
    }
  }

  /**
   * Reports an alias whose `to` is missing or names no `http` method of the same resource. An
   * alias of another alias names a method that exists, so its message says why it is refused.
   */
  private reportInvalidAliasTarget(
    scope: IResourceScope,
    target: string | null,
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): void {
    const alias = location.config?.keyPath ?? 'method';
    context.collector.add({
      code: 'Method/AliasTargetInvalid',
      severity: DiagnosticSeverity.error,
      message: this.isAliasMethod(scope, target)
        ? `The alias ${alias} points to '${target}', which is itself an alias; an alias must point to an http method of the same resource.`
        : `The alias ${alias} must point to an http method of the same resource, but its to is ${target === null ? 'missing' : `'${target}'`}.`,
      location,
      target: null,
      fix: 'Set to to the name of an http method in this resource.',
    });
  }

  /** Whether a resource declares an `alias` method of this name. */
  private isAliasMethod(scope: IResourceScope, methodName: string | null): boolean {
    if (methodName === null || !Object.hasOwn(scope.config?.methods ?? {}, methodName)) {
      return false;
    }
    return this.readDeclaration(scope, methodName).type === aliasMethodType;
  }

  /**
   * Whether a resource declares an `http` method of this name, bound or not.
   */
  private isHttpMethod(scope: IResourceScope, methodName: string | null): boolean {
    if (methodName === null || !Object.hasOwn(scope.config?.methods ?? {}, methodName)) {
      return false;
    }
    return (this.readDeclaration(scope, methodName).type ?? httpMethodType) === httpMethodType;
  }

  /**
   * Resolves an `http` method's endpoint, reporting a missing or unbindable one.
   *
   * @returns the endpoint, or `null` with one finding.
   */
  private resolveEndpoint(
    declaration: IMethodConfig,
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): IEndpoint | null {
    if (declaration.endpoint !== undefined) {
      return this.endpointAccountingService.resolveEndpoint(
        declaration.endpoint,
        location,
        context.endpointsByKey,
        context.collector,
      );
    }
    context.collector.add({
      code: 'Endpoint/NotHttp',
      severity: DiagnosticSeverity.error,
      message: `${location.config?.keyPath ?? 'The method'} is an http method with no endpoint, so it is not generated.`,
      location,
      target: null,
      fix: "Add endpoint: '<verb> <path>'.",
    });
    return null;
  }

  /**
   * Reports a key a method's variant cannot apply, which is ignored rather than dropped silently.
   *
   * @param keyTokens - the key's tokens.
   * @param code - `Config/KeyNotApplicable` for a key that can never apply (D49),
   *   `Config/NotYetHonoured` for one not honoured yet, or `null` when the method does not set it,
   *   so nothing is reported.
   * @param reason - why it does not apply, as a clause.
   * @param context - the build context.
   */
  private reportIgnoredKey(
    keyTokens: readonly string[],
    code: string | null,
    reason: string,
    context: ISdkModelBuildContext,
  ): void {
    if (code === null) {
      return;
    }
    const location = this.keyPathService.locateConfigKey(context.configDocument, keyTokens);
    context.collector.add({
      code,
      severity: DiagnosticSeverity.error,
      message: `${location.config?.keyPath ?? keyTokens.join('.')} is ignored: ${reason}.`,
      location,
      target: null,
      fix: `Remove ${keyTokens.at(-1) ?? 'the key'}.`,
    });
  }

  /**
   * Reports a `websocket` (F14) or `webhook_unwrap` (F17) method, which is not generated yet.
   */
  private reportUnhonouredType(
    type: string,
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): void {
    const feature = type === 'websocket' ? 'F14' : 'F17';
    context.collector.add({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message: `${location.config?.keyPath ?? 'The method'} is a ${type} method, which is not honoured yet (${feature}), so it is not generated.`,
      location,
      target: null,
      fix: null,
    });
  }

  /**
   * Reads the attributes a method's own config gives it.
   */
  private readAttributes(
    scope: IResourceScope,
    declaration: IMethodConfig,
    location: IDiagnosticLocation,
    context: ISdkModelBuildContext,
  ): Pick<IMethodModel, 'excludedTargets' | 'deprecation' | 'isDocumented'> {
    return {
      excludedTargets: this.targetAttributeService.resolveExcludedTargets(
        declaration,
        scope.excludedTargets,
        () => {
          this.targetAttributeService.reportSkipAndOnly(location, context.collector);
        },
      ),
      deprecation: this.targetAttributeService.resolveDeprecation(declaration.deprecated),
      isDocumented: declaration.document !== false,
    };
  }

  /**
   * Reads a method's declaration, the shorthand read as an `http` object with that endpoint.
   */
  private readDeclaration(scope: IResourceScope, methodName: string): IMethodConfig {
    const methods = scope.config?.methods ?? {};
    const entry = Object.hasOwn(methods, methodName) ? methods[methodName] : undefined;
    return typeof entry === 'string' ? { endpoint: entry } : (entry ?? {});
  }
}
