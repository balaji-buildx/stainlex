import type { IOpenApiParameter } from '@stainlex/openapi';

import { ParameterLocation } from '../enums/parameter-location.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The location each OpenAPI `in` value names. */
const parameterLocationByIn: ReadonlyMap<string, ParameterLocation> = new Map([
  ['path', ParameterLocation.path],
  ['query', ParameterLocation.query],
  ['header', ParameterLocation.header],
  ['cookie', ParameterLocation.cookie],
]);

/** The one request-body media type M0 reads. */
const jsonMediaType = 'application/json';

/** A `{name}` placeholder in a path template. */
const pathTemplatePlaceholderPattern = /\{([^{}]+)\}/g;

/**
 * Builds the parameters of a method from its endpoint (F6).
 *
 * @remarks
 * - The last placeholder of the path template is positional; every other parameter goes in the
 *   params object. That is F6's default; `positional_params` and `settings.positional_params` are
 *   not honoured in M0.
 * - A JSON object request body becomes one `body` parameter per property, so a target writer can
 *   build the params type, and tests with only the required parameters, from parameters alone.
 * - Not modelled in M0: a parameter, request body or response written as a `$ref` into
 *   `components.parameters` or `components.requestBodies`, which the spec subset does not type, and
 *   a body that is not an object (F6's `body_param_name`).
 */
export class MethodParameterService {
  /**
   * @param typeReferenceService - types each parameter and body property.
   */
  constructor(private readonly typeReferenceService: TypeReferenceService) {}

  /**
   * Builds every parameter of one endpoint.
   *
   * @param endpoint - the endpoint a method is bound to.
   * @param context - the schema context for the parameters' types.
   * @returns the path, query, header and cookie parameters in spec order, then the body properties.
   */
  buildParameters(endpoint: IEndpoint, context: ISchemaContext): IParameterModel[] {
    const positionalName = [...endpoint.path.matchAll(pathTemplatePlaceholderPattern)].at(-1)?.[1];
    return [
      ...this.mergeSpecParameters(endpoint).flatMap((parameter) =>
        this.toParameterModel(parameter, positionalName, context),
      ),
      ...this.buildBodyParameters(endpoint, context),
    ];
  }

  /**
   * Merges path-item and operation parameters. An operation parameter replaces the path-item one
   * with the same name and location, in place, as OpenAPI specifies.
   */
  private mergeSpecParameters(endpoint: IEndpoint): IOpenApiParameter[] {
    const merged = [...(endpoint.pathItem.parameters ?? [])];
    for (const parameter of endpoint.operation.parameters ?? []) {
      const index = merged.findIndex(
        (candidate) => candidate.name === parameter.name && candidate.in === parameter.in,
      );
      if (index === -1) {
        merged.push(parameter);
      } else {
        merged[index] = parameter;
      }
    }
    return merged;
  }

  private toParameterModel(
    parameter: IOpenApiParameter,
    positionalName: string | undefined,
    context: ISchemaContext,
  ): IParameterModel[] {
    const location = parameterLocationByIn.get(parameter.in ?? '');
    if (location === undefined || parameter.name === undefined) {
      return [];
    }
    const isPath = location === ParameterLocation.path;
    return [
      {
        wireName: parameter.name,
        location,
        type: this.typeReferenceService.buildTypeReference(parameter.schema, context),
        isRequired: isPath || parameter.required === true,
        isPositional: isPath && parameter.name === positionalName,
      },
    ];
  }

  private buildBodyParameters(endpoint: IEndpoint, context: ISchemaContext): IParameterModel[] {
    const bodySchema = endpoint.operation.requestBody?.content?.[jsonMediaType]?.schema;
    const schema =
      bodySchema === undefined
        ? null
        : this.typeReferenceService.resolveSchema(bodySchema, context);
    if (schema === null || (schema.type !== 'object' && schema.properties === undefined)) {
      return [];
    }
    return this.typeReferenceService.buildProperties(schema, context).map((property) => ({
      wireName: property.wireName,
      location: ParameterLocation.body,
      type: property.type,
      isRequired: property.isRequired,
      isPositional: false,
    }));
  }
}
