import type { IMethodConfig } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodDeclaration } from '../interfaces/i-method-declaration.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceMappingParts } from '../interfaces/i-resource-mapping-parts.js';
import type { IResourceScope } from '../interfaces/i-resource-scope.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';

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
 * - An `alias` method (`to`) is resolved after every other method, by `AliasMethodMappingService`.
 * - `to` on an `http` method can never apply: `Config/KeyNotApplicable` (Error, D49).
 * - Each method's own `skip`, `only`, `deprecated` and `document` are read here; its excluded targets
 *   include its resource's.
 * - The methods operations declare with `x-stainless-method` (F8) follow the configured ones, in
 *   spec order, bound as an `http` method is; their findings are located at the annotation.
 */
export class ResourceMappingService {
  /**
   * @param parts - the key-path, binding, endpoint, method-config and alias services.
   */
  constructor(private readonly parts: IResourceMappingParts) {}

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
        boundMethods.get(method.name) ??
        this.parts.aliasMethodMappingService.mapAliasMethod(scope, method, boundMethods, context);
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
    const resourcePath = this.parts.keyPathService.format(scope.keyTokens);
    const configMethods = context.keyOrder
      .listChildNames([...scope.keyTokens, 'methods'])
      .filter((methodName) => !scope.droppedMethodNames.includes(methodName))
      .map((name) => ({
        resourceKeyTokens: scope.keyTokens,
        name,
        declaration: this.parts.methodConfigReadService.readDeclaration(scope, name),
        location: this.parts.keyPathService.locateConfigKey(context.configDocument, [
          ...scope.keyTokens,
          'methods',
          name,
        ]),
        annotationPointer: null,
      }));
    const specMethods = context.specMethodDeclarations.filter(
      ({ resourceKeyTokens }) =>
        this.parts.keyPathService.format(resourceKeyTokens) === resourcePath,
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
    this.parts.methodConfigReadService.reportIgnoredKey(
      [...methodTokens, 'to'],
      declaration.to === undefined ? null : 'Config/KeyNotApplicable',
      'an http method is not an alias, so to does not apply',
      context,
    );
    const endpoint = this.resolveEndpoint(declaration, location, context);
    if (endpoint === null) {
      return null;
    }
    const boundMethod = this.parts.methodBindingService.bindMethod(
      {
        typePrefix: scope.typePrefix,
        methodTokens,
        declaration,
        annotationPointer: method.annotationPointer,
      },
      endpoint,
      context,
    );
    const attributes = this.parts.methodConfigReadService.readAttributes(
      scope,
      declaration,
      location,
      context,
    );
    return {
      ...boundMethod,
      ...attributes,
      deprecation: attributes.deprecation ?? boundMethod.deprecation,
    };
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
      return this.parts.endpointAccountingService.resolveEndpoint(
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
}
