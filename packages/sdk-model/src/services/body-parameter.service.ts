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
 * - A JSON body whose fields cannot be named one by one becomes one positional parameter holding
 *   the whole body, typed by its schema and named by `body_param_name`, else `body` (F6, F19): a
 *   body that is not an object (an array, a union, a scalar), a free-form object (a map: only
 *   `additionalProperties`), and an object with a part no object can merge (`unmergedTypes`, such as
 *   a `oneOf` beside its properties). How Stainless writes a whole body is UNCONFIRMED (D38, ruling
 *   M48: none was observed).
 * - A JSON object body that composes declared models through `allOf` yields its own properties as
 *   parameters and the models as `composedModels`, which the params type inherits (F7). One with
 *   properties or composed models beside `additionalProperties` (ruling R34), one with no property
 *   at all, and an `x-stainless-empty-object` body yield no body parameter: no params object can
 *   carry them yet (F19, D41). A body property's Terraform extensions have no parameter field to
 *   land in: `Config/NotYetHonoured` (ruling M52).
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
   * Builds the body's parameters: one per property of an object body, or one positional parameter
   * holding a JSON body whose fields cannot be named, named by `body_param_name` or the fallback.
   *
   * @param endpoint - the endpoint.
   * @param context - the schema context.
   * @param configuredName - the method's `body_param_name`, if it sets one.
   * @returns the body's parameters, and the body parameter's name when the body is sent whole.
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
    const fields = this.typeReferenceService.isObjectSchema(schema)
      ? this.buildBodyFields(requestBody, schema, bodySchema, requestContext)
      : null;
    return fields ?? this.buildWholeBody(requestBody, bodySchema, configuredName, requestContext);
  }

  /**
   * Builds the one positional parameter that holds a JSON body sent whole, named by
   * `body_param_name` or the fallback.
   */
  private buildWholeBody(
    requestBody: IEndpointBody,
    bodySchema: IOpenApiSchema,
    configuredName: string | undefined,
    context: ISchemaContext,
  ): IMethodParameters {
    const bodyParameterName = configuredName ?? fallbackBodyParameterName;
    const schemaLocation = requestBody.schemaLocation;
    const parameter: IParameterModel = {
      wireName: bodyParameterName,
      name: bodyParameterName,
      specPointer: this.specPointerService.format(schemaLocation),
      location: ParameterLocation.body,
      type: this.typeReferenceService.buildTypeReference(bodySchema, context, schemaLocation),
      contentMediaType: null,
      isRequired: requestBody.isRequired,
      isPositional: true,
      isSoftRequired: false,
      defaultValue: null,
      isDefaultSent: false,
      paginationPurpose: null,
      deprecation: null,
      excludedTargets: [],
    };
    return { parameters: [parameter], bodyParameterName, composedModels: [] };
  }

  /**
   * Builds one body parameter per property of an object body, and records the declared models it
   * composes, whose fields the params type inherits.
   *
   * @returns the fields; `null` for a body sent whole (a part no object can merge, or a map); no
   *   parameter for a body no params object can carry yet (properties or composed models beside
   *   `additionalProperties`, no property at all, an empty object).
   */
  private buildBodyFields(
    requestBody: IEndpointBody,
    schema: IOpenApiSchema,
    written: IOpenApiSchema,
    context: ISchemaContext,
  ): IMethodParameters | null {
    const body = this.typeReferenceService.buildObject(
      schema,
      context,
      requestBody.schemaLocation,
      written,
    );
    const hasNamedParts = body.properties.length > 0 || body.composedModels.length > 0;
    const isMap = body.additionalProperties !== null && !hasNamedParts;
    if (body.unmergedTypes.length > 0 || isMap) {
      return null;
    }
    if (body.additionalProperties !== null || body.isEmptyObject) {
      return { parameters: [], bodyParameterName: null, composedModels: [] };
    }
    this.propertyExtensionService.reportUncarriedTerraform(
      body.properties,
      this.specPointerService.format(requestBody.schemaLocation),
      context,
    );
    const parameters = body.properties.map((property) => ({
      wireName: property.wireName,
      name: property.wireName,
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
