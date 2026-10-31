import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiMediaType, IOpenApiResponse } from '@stainlex/openapi';

import { jsonMediaType } from '../constants/openapi.constant.js';
import { HttpMethod } from '../enums/http-method.enum.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { UnmodelledShapeKind } from '../enums/unmodelled-shape-kind.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodMappingParts } from '../interfaces/i-method-mapping-parts.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnmodelledShape } from '../interfaces/i-unmodelled-shape.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The method shorthand: a lowercase HTTP verb, one space, and a path beginning `/` (F6). */
const methodShorthandPattern = new RegExp(`^(?:${Object.values(HttpMethod).join('|')}) /\\S*$`);

/** The reserved resource that holds models shared across resources, and no methods of its own. */
const sharedResourceName = '$shared';

/** A success status: `200`–`299`, or the `2XX` range. */
const successStatusPattern = /^2(?:\d\d|XX)$/;

/**
 * Maps the config's resources and methods onto the spec's endpoints (F6).
 *
 * @remarks
 * M0 honours the method shorthand `"<verb> <path>"` alone. An object-form method is skipped,
 * because its keys are already reported as not yet honoured, so its endpoint stays not configured.
 * `subresources` is not honoured either, so every resource's `subresources` is empty.
 *
 * Each method records the media types of its request body and success response, and every part of
 * the endpoint the SDK model cannot describe, so a target writer refuses what it cannot write
 * instead of dropping it (P1). Its params and response types are named from the resource's type
 * prefix (F7). `$shared` is a resource only when it has methods; otherwise it holds models alone.
 */
export class ResourceMappingService {
  /**
   * @param keyPathService - writes the key path of a method, for its findings' position.
   * @param modelNamingService - names each resource's type prefix.
   * @param typeReferenceService - types each method's response.
   * @param methodParts - builds each method's parameters, and names its params and response types.
   */
  constructor(
    private readonly keyPathService: KeyPathService,
    private readonly modelNamingService: ModelNamingService,
    private readonly typeReferenceService: TypeReferenceService,
    private readonly methodParts: IMethodMappingParts,
  ) {}

  /**
   * Maps every resource of the config.
   *
   * @param context - the build context.
   * @returns the resources, and in each the methods, in the config's source order. A method whose
   *   endpoint is not in the spec is left out and reported as `Endpoint/NotFound`.
   */
  mapResources(context: ISdkModelBuildContext): IResourceModel[] {
    return context.keyOrder
      .listChildNames(['resources'])
      .filter(
        (resourceName) =>
          resourceName !== sharedResourceName ||
          context.keyOrder.listChildNames(['resources', resourceName, 'methods']).length > 0,
      )
      .map((resourceName) => ({
        name: resourceName,
        methods: this.mapMethods(resourceName, context),
        subresources: [],
      }));
  }

  private mapMethods(resourceName: string, context: ISdkModelBuildContext): IMethodModel[] {
    const resourceConfig = context.config.resources?.[resourceName];
    const methods = resourceConfig?.methods ?? {};
    const parentTokens = ['resources', resourceName, 'methods'];
    const typePrefix = this.modelNamingService.resolveTypePrefix(
      [resourceName],
      resourceConfig?.standalone_api === true,
      resourceConfig?.use_namespace_in_type_names === true,
      context.casing,
    );
    return context.keyOrder.listChildNames(parentTokens).flatMap((methodName) => {
      const shorthand = methods[methodName];
      if (typeof shorthand !== 'string') {
        return [];
      }
      const endpoint = this.findEndpoint(shorthand, [...parentTokens, methodName], context);
      return endpoint === null
        ? []
        : [this.buildMethod(typePrefix, [...parentTokens, methodName], endpoint, context)];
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
    typePrefix: string,
    methodTokens: readonly string[],
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): IMethodModel {
    const { methodParameterService, methodTypeNamingService } = this.methodParts;
    const parameters = methodParameterService.buildParameters(endpoint, context);
    const hasParamsObject = parameters.some((parameter) => !parameter.isPositional);
    const successStatus = this.findSuccessStatus(endpoint);
    const successResponse =
      successStatus === undefined ? undefined : endpoint.operation.responses?.[successStatus];
    const successContent = successResponse?.content;
    const requestMediaType = this.resolveMediaType(endpoint.operation.requestBody?.content);
    const responseType = this.buildResponseType(endpoint, successStatus, context);
    const paramsTypeName = hasParamsObject
      ? methodTypeNamingService.claimParamsTypeName(typePrefix, methodTokens, endpoint, context)
      : null;
    const responseTypeName = this.nameResponseType(responseType, typePrefix, methodTokens, context);
    return {
      name: methodTokens.at(-1) ?? '',
      httpMethod: endpoint.httpMethod,
      path: endpoint.path,
      parameters: methodTypeNamingService.nameNestedParams(
        parameters,
        paramsTypeName,
        methodTokens,
        context,
      ),
      paramsTypeName,
      requestMediaType,
      responseType: methodTypeNamingService.nameNestedResponse(
        responseType,
        responseTypeName,
        methodTokens,
        context,
      ),
      responseTypeName,
      responseMediaType: this.resolveMediaType(successContent),
      unmodelledShapes: this.listUnmodelledShapes(
        endpoint,
        parameters,
        requestMediaType,
        successResponse,
      ),
    };
  }

  /**
   * Names a response type that is not a model, which is named already; `null` for no response.
   */
  private nameResponseType(
    responseType: TypeReference | null,
    typePrefix: string,
    methodTokens: readonly string[],
    context: ISdkModelBuildContext,
  ): string | null {
    if (responseType === null || responseType.kind === TypeReferenceKind.model) {
      return null;
    }
    return this.methodParts.methodTypeNamingService.claimResponseTypeName(
      typePrefix,
      methodTokens,
      context,
    );
  }

  /**
   * Types the JSON schema of the success response.
   *
   * @returns the type, or `null` when there is no success response or it has no JSON schema.
   */
  private buildResponseType(
    endpoint: IEndpoint,
    successStatus: string | undefined,
    context: ISdkModelBuildContext,
  ): TypeReference | null {
    if (successStatus === undefined) {
      return null;
    }
    const schema = endpoint.operation.responses?.[successStatus]?.content?.[jsonMediaType]?.schema;
    return schema === undefined
      ? null
      : this.typeReferenceService.buildTypeReference(schema, context, [
          'paths',
          endpoint.path,
          endpoint.httpMethod,
          'responses',
          successStatus,
          'content',
          jsonMediaType,
          'schema',
        ]);
  }

  /**
   * Lists the endpoint's parameters written as a `$ref`, path-item level first. They are read from
   * the spec directly, because a `$ref` parameter has no name or location to merge by.
   */
  private listParameterReferences(endpoint: IEndpoint): IUnmodelledShape[] {
    const { pathItem, operation } = endpoint;
    return [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])].flatMap((parameter) =>
      parameter.$ref === undefined
        ? []
        : [{ kind: UnmodelledShapeKind.parameterReference, reference: parameter.$ref }],
    );
  }

  /**
   * Lists the parts of an endpoint the SDK model cannot describe yet, in spec order.
   *
   * @param endpoint - the endpoint.
   * @param parameters - the parameters built for it.
   * @param requestMediaType - its request body's media type, or `null`.
   * @param successResponse - its success response, if it declares one.
   * @returns the parts, each of which a writer must refuse rather than drop.
   * @remarks
   * The spec subset types no `components.parameters`, `requestBodies` or `responses`, so a `$ref`
   * into them is recorded, not followed. A JSON body that yields no body parameter (an array, a
   * union, a free-form object, no schema) is recorded too, because M0 sends a body only as named
   * fields.
   */
  private listUnmodelledShapes(
    endpoint: IEndpoint,
    parameters: readonly IParameterModel[],
    requestMediaType: string | null,
    successResponse: IOpenApiResponse | undefined,
  ): IUnmodelledShape[] {
    const requestBodyReference = endpoint.operation.requestBody?.$ref;
    const responseReference = successResponse?.$ref;
    const hasBodyFields = parameters.some(
      (parameter) => parameter.location === ParameterLocation.body,
    );
    return [
      ...this.listParameterReferences(endpoint),
      ...(requestBodyReference === undefined
        ? []
        : [{ kind: UnmodelledShapeKind.requestBodyReference, reference: requestBodyReference }]),
      ...(requestMediaType === jsonMediaType && !hasBodyFields
        ? [{ kind: UnmodelledShapeKind.jsonBodyWithoutFields, reference: null }]
        : []),
      ...(responseReference === undefined
        ? []
        : [{ kind: UnmodelledShapeKind.responseReference, reference: responseReference }]),
    ];
  }

  /**
   * Finds the endpoint's success status: the lowest `2xx` status it declares.
   */
  private findSuccessStatus(endpoint: IEndpoint): string | undefined {
    return Object.keys(endpoint.operation.responses ?? {})
      .filter((status) => successStatusPattern.test(status))
      .sort()
      .at(0);
  }

  /**
   * Picks the media type a body travels as: JSON when offered, otherwise the first in code-unit
   * order, so the choice never depends on the order of keys in the spec (P3).
   *
   * @returns the media type, or `null` when there is no body.
   */
  private resolveMediaType(content: Record<string, IOpenApiMediaType> | undefined): string | null {
    const mediaTypes = Object.keys(content ?? {});
    if (mediaTypes.includes(jsonMediaType)) {
      return jsonMediaType;
    }
    return mediaTypes.sort().at(0) ?? null;
  }
}
