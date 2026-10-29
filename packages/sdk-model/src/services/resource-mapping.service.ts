import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { HttpMethod } from '../enums/http-method.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { MethodParameterService } from './method-parameter.service.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The method shorthand: a lowercase HTTP verb, one space, and a path beginning `/` (F6). */
const methodShorthandPattern = new RegExp(`^(?:${Object.values(HttpMethod).join('|')}) /\\S*$`);

/** A success status: `200`–`299`, or the `2XX` range. */
const successStatusPattern = /^2(?:\d\d|XX)$/;

/** The one response media type M0 reads. */
const jsonMediaType = 'application/json';

/**
 * Maps the config's resources and methods onto the spec's endpoints (F6).
 *
 * @remarks
 * M0 honours the method shorthand `"<verb> <path>"` alone. An object-form method is skipped,
 * because its keys are already reported as not yet honoured, so its endpoint stays not configured.
 * `subresources` is not honoured either, so every resource's `subresources` is empty.
 */
export class ResourceMappingService {
  /**
   * @param keyPathService - writes the key path of a method, for its findings' position.
   * @param modelNamingService - names each method's params type.
   * @param typeReferenceService - types each method's response.
   * @param methodParameterService - builds each method's parameters.
   */
  constructor(
    private readonly keyPathService: KeyPathService,
    private readonly modelNamingService: ModelNamingService,
    private readonly typeReferenceService: TypeReferenceService,
    private readonly methodParameterService: MethodParameterService,
  ) {}

  /**
   * Maps every resource of the config.
   *
   * @param context - the build context.
   * @returns the resources, and in each the methods, in the config's source order. A method whose
   *   endpoint is not in the spec is left out and reported as `Endpoint/NotFound`.
   */
  mapResources(context: ISdkModelBuildContext): IResourceModel[] {
    return context.keyOrder.listChildNames(['resources']).map((resourceName) => ({
      name: resourceName,
      methods: this.mapMethods(resourceName, context),
      subresources: [],
    }));
  }

  private mapMethods(resourceName: string, context: ISdkModelBuildContext): IMethodModel[] {
    const methods = context.config.resources?.[resourceName]?.methods ?? {};
    const parentTokens = ['resources', resourceName, 'methods'];
    return context.keyOrder.listChildNames(parentTokens).flatMap((methodName) => {
      const shorthand = methods[methodName];
      if (typeof shorthand !== 'string') {
        return [];
      }
      const endpoint = this.findEndpoint(shorthand, [...parentTokens, methodName], context);
      return endpoint === null
        ? []
        : [this.buildMethod(resourceName, methodName, endpoint, context)];
    });
  }

  /**
   * Looks a method's shorthand up among the spec's endpoints, reporting one that is not there.
   */
  private findEndpoint(
    shorthand: string,
    keyTokens: readonly string[],
    context: ISdkModelBuildContext,
  ): IEndpoint | null {
    const isWellFormed = methodShorthandPattern.test(shorthand);
    const endpoint = isWellFormed ? context.endpointsByKey.get(shorthand) : undefined;
    if (endpoint !== undefined) {
      return endpoint;
    }
    context.collector.add({
      code: 'Endpoint/NotFound',
      severity: DiagnosticSeverity.error,
      message: isWellFormed
        ? `${shorthand} is not an endpoint in the spec.`
        : `${shorthand} is not an endpoint: a method is written '<verb> <path>', with a lowercase verb and a path beginning '/'.`,
      location: {
        spec: null,
        config: context.configDocument.positions.positionOf(this.keyPathService.format(keyTokens)),
      },
      target: null,
      fix: null,
    });
    return null;
  }

  private buildMethod(
    resourceName: string,
    methodName: string,
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): IMethodModel {
    const parameters = this.methodParameterService.buildParameters(endpoint, context);
    const hasParamsObject = parameters.some((parameter) => !parameter.isPositional);
    return {
      name: methodName,
      httpMethod: endpoint.httpMethod,
      path: endpoint.path,
      parameters,
      paramsTypeName: hasParamsObject
        ? this.modelNamingService.resolveParamsTypeName(resourceName, methodName)
        : null,
      responseType: this.buildResponseType(endpoint, context),
    };
  }

  /**
   * Types the JSON body of the endpoint's success response: the lowest `2xx` status it declares.
   */
  private buildResponseType(
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): TypeReference | null {
    const responses = endpoint.operation.responses ?? {};
    const successStatus = Object.keys(responses)
      .filter((status) => successStatusPattern.test(status))
      .sort()
      .at(0);
    const schema =
      successStatus === undefined
        ? undefined
        : responses[successStatus]?.content?.[jsonMediaType]?.schema;
    return schema === undefined
      ? null
      : this.typeReferenceService.buildTypeReference(schema, context);
  }
}
