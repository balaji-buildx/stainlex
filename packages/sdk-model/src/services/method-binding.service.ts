import type { IOpenApiMediaType, IOpenApiResponse } from '@stainlex/openapi';

import { jsonMediaType } from '../constants/openapi.constant.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import { UnmodelledShapeKind } from '../enums/unmodelled-shape-kind.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodMappingParts } from '../interfaces/i-method-mapping-parts.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnmodelledShape } from '../interfaces/i-unmodelled-shape.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** A success status: `200`–`299`, or the `2XX` range. */
const successStatusPattern = /^2(?:\d\d|XX)$/;

/**
 * Binds one SDK method to the spec endpoint it calls (F6): everything about a method that comes
 * from its endpoint rather than from its config.
 *
 * @remarks
 * Each method records the media types of its request body and success response, and every part of
 * the endpoint the SDK model cannot describe, so a target writer refuses what it cannot write
 * instead of dropping it (P1). Its params and response types are named from the resource's type
 * prefix (F7).
 */
export class MethodBindingService {
  /**
   * @param typeReferenceService - types each method's response.
   * @param methodParts - builds each method's parameters, and names its params and response types.
   */
  constructor(
    private readonly typeReferenceService: TypeReferenceService,
    private readonly methodParts: IMethodMappingParts,
  ) {}

  /**
   * Binds a method to its endpoint: builds its parameters, types and media types, names its params
   * and response types, and records what the SDK model cannot describe.
   *
   * @param typePrefix - its resource's type prefix (F7).
   * @param methodTokens - its config key tokens, ending with its name.
   * @param endpoint - the endpoint it calls.
   * @param context - the build context, whose claimed type names its type names join.
   * @returns the method, with the attributes the config gives it at their neutral values: no alias,
   *   no excluded target, no deprecation, documented. The caller sets them from the method's config.
   */
  bindMethod(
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
      aliasOf: null,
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
      excludedTargets: [],
      deprecation: null,
      isDocumented: true,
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
