import type { IOpenApiSchema, SpecPointerService } from '@stainlex/openapi';

import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { SchemaDirection } from '../enums/schema-direction.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IEndpointBody } from '../interfaces/i-endpoint-body.js';
import type { IMethodParameters } from '../interfaces/i-method-parameters.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { PropertyExtensionService } from './property-extension.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The name of a body that is not an object when `body_param_name` does not name it (F6). */
export const fallbackBodyParameterName = 'body';

/**
 * Builds a method's request-body parameters (F6), for `MethodParameterService`.
 *
 * @remarks
 * - A JSON object request body becomes one `body` parameter per property, so a target writer can
 *   build the params type, and tests with only the required parameters, from parameters alone.
 * - A JSON body that is not an object (an array, a union, a scalar) becomes one parameter holding
 *   the whole body, named by `body_param_name`, else `body`.
 * - A JSON object body that composes declared models through `allOf` yields its own properties as
 *   parameters and the models as `composedModels`, which the params type inherits (F7). One that
 *   has a part no object can merge, has `additionalProperties`, or is an `x-stainless-empty-object`
 *   body yields no body parameter: its fields cannot all be named (F7, F19, D41). A body
 *   property's Terraform extensions have no parameter field to land in: `Config/NotYetHonoured`
 *   (ruling M52).
 * - A body is typed as a request, so a `readOnly` property is left out at every depth (F19).
 */
export class BodyParameterService {
  /**
   * @param typeReferenceService - types the body and each of its properties.
   * @param propertyExtensionService - reports a body property's uncarried Terraform extensions.
   * @param specPointerService - writes the body schema's pointer.
   */
  constructor(
    private readonly typeReferenceService: TypeReferenceService,
    private readonly propertyExtensionService: PropertyExtensionService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Builds the body's parameters: one per property of an object body, or one holding a JSON body
   * that is not an object, named by `body_param_name` or the fallback.
   *
   * @param endpoint - the endpoint.
   * @param context - the schema context.
   * @param configuredName - the method's `body_param_name`, if it sets one.
   * @returns the body's parameters, and the body parameter's name when the body is not an object.
   */
  buildBodyParameters(
    endpoint: IEndpoint,
    context: ISchemaContext,
    configuredName: string | undefined,
  ): IMethodParameters {
    const requestContext = { ...context, direction: SchemaDirection.request };
    const { requestBody } = endpoint;
    const bodySchema = requestBody?.jsonSchema ?? null;
    if (requestBody === null || bodySchema === null) {
      return { parameters: [], bodyParameterName: null, composedModels: [] };
    }
    const schema = this.typeReferenceService.resolveSchema(bodySchema, context);
    if (schema === null) {
      return { parameters: [], bodyParameterName: null, composedModels: [] };
    }
    if (this.typeReferenceService.isObjectSchema(schema)) {
      return this.buildBodyFields(requestBody, schema, bodySchema, requestContext);
    }
    const bodyParameterName = configuredName ?? fallbackBodyParameterName;
    return {
      parameters: [
        this.buildWholeBodyParameter(requestBody, bodySchema, bodyParameterName, requestContext),
      ],
      bodyParameterName,
      composedModels: [],
    };
  }

  /** Builds the one parameter that holds a JSON body that is not an object. */
  private buildWholeBodyParameter(
    requestBody: IEndpointBody,
    bodySchema: IOpenApiSchema,
    bodyParameterName: string,
    context: ISchemaContext,
  ): IParameterModel {
    const schemaLocation = requestBody.schemaLocation;
    return {
      wireName: bodyParameterName,
      specPointer: this.specPointerService.format(schemaLocation),
      location: ParameterLocation.body,
      type: this.typeReferenceService.buildTypeReference(bodySchema, context, schemaLocation),
      contentMediaType: null,
      isRequired: requestBody.isRequired,
      isPositional: false,
      isSoftRequired: false,
      defaultValue: null,
      isDefaultSent: false,
      paginationPurpose: null,
      deprecation: null,
      excludedTargets: [],
    };
  }

  /**
   * Builds one body parameter per property of an object body, and records the declared models it
   * composes, whose fields the params type inherits. A body with a part no object can merge, with
   * `additionalProperties`, or that is an empty object yields no parameter, because its fields
   * cannot all be named.
   */
  private buildBodyFields(
    requestBody: IEndpointBody,
    schema: IOpenApiSchema,
    written: IOpenApiSchema,
    context: ISchemaContext,
  ): IMethodParameters {
    const body = this.typeReferenceService.buildObject(
      schema,
      context,
      requestBody.schemaLocation,
      written,
    );
    const hasUnnamedParts = body.unmergedTypes.length > 0;
    if (hasUnnamedParts || body.additionalProperties !== null || body.isEmptyObject) {
      return { parameters: [], bodyParameterName: null, composedModels: [] };
    }
    this.propertyExtensionService.reportUncarriedTerraform(
      body.properties,
      this.specPointerService.format(requestBody.schemaLocation),
      context,
    );
    const parameters = body.properties.map((property) => ({
      wireName: property.wireName,
      specPointer: property.specPointer,
      location: ParameterLocation.body,
      type: property.type,
      contentMediaType: null,
      isRequired: property.isRequired,
      isPositional: false,
      isSoftRequired: false,
      defaultValue: null,
      isDefaultSent: false,
      paginationPurpose: property.paginationPurpose,
      deprecation: property.deprecation,
      excludedTargets: property.excludedTargets,
    }));
    return { parameters, bodyParameterName: null, composedModels: body.composedModels };
  }
}
