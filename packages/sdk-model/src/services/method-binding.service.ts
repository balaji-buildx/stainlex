import { isParameterFilledBySdk } from '../constants/parameter-presence.constant.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import { UnmodelledShapeKind } from '../enums/unmodelled-shape-kind.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodBindingSource } from '../interfaces/i-method-binding-source.js';
import type { IMethodMappingParts } from '../interfaces/i-method-mapping-parts.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { IModelTypeReference } from '../interfaces/i-model-type-reference.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnmodelledShape } from '../interfaces/i-unmodelled-shape.js';

/**
 * Binds one SDK method to the spec endpoint it calls (F6): everything about a method that comes
 * from its endpoint, as the method's positional, envelope and body-name keys shape it.
 *
 * @remarks
 * Each method records the media types of its request body and success response, the pointer of its
 * operation, and every part of the endpoint the SDK model cannot describe, so a target writer's
 * unwritable-shape finder reports what it cannot write instead of dropping it (P1). Its params and
 * response types are named from the resource's type prefix (F7). The operation's snippets, examples,
 * request media types and naming overrides are carried for the features that act on them (F8, D31).
 */
export class MethodBindingService {
  /**
   * @param methodParts - builds each method's parameters and response type, and names its params
   *   and response types.
   */
  constructor(private readonly methodParts: IMethodMappingParts) {}

  /**
   * Binds a method to its endpoint: builds its parameters, types and media types, names its params
   * and response types, and records what the SDK model cannot describe. The endpoint's dropped and
   * untyped parts are reported first, once per build (P12).
   *
   * @param source - its resource's type prefix (F7), its config key tokens and its declaration,
   *   whose positional, envelope and body-name keys the parameters and response read (F6).
   * @param endpoint - the endpoint it calls.
   * @param context - the build context, whose claimed type names its type names join.
   * @returns the method, with the attributes the config gives it at their neutral values: no alias,
   *   no excluded target, documented. The caller sets them from the method's config. Its
   *   deprecation is the operation's own (`deprecated` and `x-stainless-deprecation-message`); the
   *   method's `deprecated` config wins over it. It is not paginated: which methods page is
   *   decided once the declared models exist (F13).
   */
  bindMethod(
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): IMethodModel {
    const { methodParameterService, methodTypeNamingService, responseEnvelopeService } =
      this.methodParts;
    const { methodTokens } = source;
    this.methodParts.endpointShapeReportService.reportSpecShapes(endpoint, context);
    const methodParameters = methodParameterService.buildParameters(source, endpoint, context);
    const { parameters, bodyParameterName, composedModels } = methodParameters;
    const hasParamsObject =
      composedModels.length > 0 ||
      parameters.some((parameter) => !parameter.isPositional && !isParameterFilledBySdk(parameter));
    const { responseType, responseEnvelopeProperty, isResponseEnvelopePropertyRequired } =
      responseEnvelopeService.buildResponseType(source, endpoint, context);
    const paramsTypeName = hasParamsObject
      ? methodTypeNamingService.claimParamsTypeName(source, endpoint, context)
      : this.reportUnusedParamsName(endpoint, context);
    const responseTypeName = this.nameResponseType(responseType, source, context);
    return {
      name: methodTokens.at(-1) ?? '',
      specPointer: endpoint.specPointer,
      aliasOf: null,
      httpMethod: endpoint.httpMethod,
      path: endpoint.path,
      parameters: methodTypeNamingService.nameNestedParams(
        parameters,
        paramsTypeName,
        source,
        context,
      ),
      paramsTypeName,
      paramsComposedModels: composedModels,
      bodyParameterName,
      requestMediaType: endpoint.requestBody?.mediaType ?? null,
      responseType: methodTypeNamingService.nameNestedResponse(
        responseType,
        responseTypeName,
        source,
        context,
      ),
      responseEnvelopeProperty,
      isResponseEnvelopePropertyRequired,
      responseTypeName,
      responseMediaType: endpoint.successResponse?.mediaType ?? null,
      unmodelledShapes: this.listUnmodelledShapes(endpoint, parameters, composedModels),
      excludedTargets: [],
      deprecation: this.methodParts.schemaExtensionService.readDeprecation(
        endpoint.operation,
        endpoint.specPointer,
        context,
      ),
      isDocumented: true,
      pagination: null,
      ...this.methodParts.carriedExtensionService.readOperationExtensions(endpoint, context),
    };
  }

  /**
   * Reports an `x-stainless-param` name on the request body's schema when no params type takes it:
   * the body is sent whole and nothing else is a params field (P1).
   *
   * @returns `null`, the params type name of a method with no params object.
   */
  private reportUnusedParamsName(endpoint: IEndpoint, context: ISdkModelBuildContext): null {
    const pointer = this.methodParts.methodTypeNamingService.locateParamsExtension(
      endpoint,
      context,
    );
    if (pointer !== null) {
      this.methodParts.endpointShapeReportService.reportUnusedParamsName(pointer, context);
    }
    return null;
  }

  /**
   * Names a response type that is not a model, which is named already; `null` for no response.
   */
  private nameResponseType(
    responseType: TypeReference | null,
    source: IMethodBindingSource,
    context: ISdkModelBuildContext,
  ): string | null {
    if (responseType === null || responseType.kind === TypeReferenceKind.model) {
      return null;
    }
    return this.methodParts.methodTypeNamingService.claimResponseTypeName(source, context);
  }

  /**
   * Lists the parts of an endpoint the SDK model cannot describe yet.
   *
   * @param endpoint - the endpoint.
   * @param parameters - the parameters built for it.
   * @param composedModels - the declared models its object body composes.
   * @returns each `$ref` the SDK model could not follow, then a JSON body that yields no body
   *   parameter (no schema; properties or composed models beside `additionalProperties`, ruling
   *   R34; an object with no property, or an empty object): a writer must refuse each rather than
   *   drop it. A body sent whole is one parameter, so it is not listed. A `$ref` into its
   *   `components` section is followed (ruling S6).
   */
  private listUnmodelledShapes(
    endpoint: IEndpoint,
    parameters: readonly IParameterModel[],
    composedModels: readonly IModelTypeReference[],
  ): IUnmodelledShape[] {
    const { requestBody } = endpoint;
    const hasBodyFields =
      composedModels.length > 0 ||
      parameters.some((parameter) => parameter.location === ParameterLocation.body);
    return [
      ...endpoint.unresolvedReferences.map((specPointer) => ({
        kind: UnmodelledShapeKind.unresolvedReference,
        specPointer,
      })),
      ...(requestBody?.isJson === true && !hasBodyFields
        ? [
            {
              kind: UnmodelledShapeKind.jsonBodyWithoutFields,
              specPointer: requestBody.specPointer,
            },
          ]
        : []),
    ];
  }
}
