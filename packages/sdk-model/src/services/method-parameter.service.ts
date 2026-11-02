import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiParameter, IOpenApiSchema, SpecPointerService } from '@stainlex/openapi';

import { parameterLocationByIn } from '../constants/openapi.constant.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IEndpointBody } from '../interfaces/i-endpoint-body.js';
import type { IMethodBindingSource } from '../interfaces/i-method-binding-source.js';
import type { IMethodParameters } from '../interfaces/i-method-parameters.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { IResolvedSpecNode } from '../interfaces/i-resolved-spec-node.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { PropertyExtensionService } from './property-extension.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** A `{name}` placeholder in a path template. */
const pathTemplatePlaceholderPattern = /\{([^{}]+)\}/g;

/** The type of a parameter with no schema, which `Parameter/MissingSchema` reports (P12). */
const missingParameterSchema: IOpenApiSchema = { type: 'string' };

/** The name of a body that is not an object when `body_param_name` does not name it (F6). */
const fallbackBodyParameterName = 'body';

/**
 * Builds the parameters of a method from its endpoint and its config (F6).
 *
 * @remarks
 * - By default the last placeholder of the path template is positional; every other parameter goes
 *   in the params object. A method's `positional_params` replaces that list, in its order (an
 *   unknown name is `Parameter/NotFound` and ignored); `settings.positional_params: false` empties
 *   the default list. A method's own list wins over the setting (UNCONFIRMED, D38). A name matches
 *   the first parameter of that wire name in spec order (UNCONFIRMED, D38).
 * - A JSON object request body becomes one `body` parameter per property, so a target writer can
 *   build the params type, and tests with only the required parameters, from parameters alone.
 * - A JSON body that is not an object (an array, a union, a scalar) becomes one parameter holding
 *   the whole body, named by `body_param_name`, else `body` with `Method/BodyRootParamUnnamed`.
 *   `body_param_name` on a method without such a body is `Config/NotYetHonoured`, not ignored.
 * - `x-stainless-soft-required` on a parameter makes it soft-required (F6). Its schema's `default`,
 *   `x-stainless-useDefault` and pagination purpose are carried for F19 and F13 (F8), and its
 *   `x-stainless-empty-object` applies to its schema.
 * - A parameter, request body or response written as a `$ref` into `components` is read as the
 *   component it names (ruling S6). A parameter with no valid `in` or no `name` is left out, and one
 *   with no schema is typed `string`; `EndpointAccountingService.reportSpecShapes` reports each
 *   (P12). A body is JSON when `isJsonMediaType` says so, parameters and case included.
 * - A JSON object body that composes a declared model through `allOf`, has a part no object can
 *   merge (a `oneOf` beside its `properties`, a union `allOf` entry), or has
 *   `additionalProperties`, yields no body parameter either: its fields cannot all be named, so the
 *   method records it as unmodelled rather than dropping part of it (F7, D41). So does an
 *   `x-stainless-empty-object` body, which no writer can send as fields (F19). A body property's
 *   Terraform extensions have no parameter field to land in: `Config/NotYetHonoured` (ruling M52).
 */
export class MethodParameterService {
  /**
   * @param typeReferenceService - types each parameter and body property.
   * @param keyPathService - writes the key paths that locate the config findings.
   * @param propertyExtensionService - reads each parameter schema's pagination purpose.
   * @param specPointerService - writes each parameter schema's pointer.
   */
  constructor(
    private readonly typeReferenceService: TypeReferenceService,
    private readonly keyPathService: KeyPathService,
    private readonly propertyExtensionService: PropertyExtensionService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Builds every parameter of one method.
   *
   * @param source - the method's type prefix, key tokens and declaration.
   * @param endpoint - the endpoint the method is bound to.
   * @param context - the build context, whose collector receives the config findings.
   * @returns the parameters, positional ones first in argument order, then the path, query, header
   *   and cookie parameters in spec order, then the body's; and the body parameter's name when the
   *   body is not an object.
   */
  buildParameters(
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): IMethodParameters {
    const body = this.buildBodyParameters(endpoint, context, source.declaration.body_param_name);
    const parameters = [
      ...endpoint.parameters.flatMap((parameter) => this.toParameterModel(parameter, context)),
      ...body.parameters,
    ];
    this.reportBodyParameterName(source, body.bodyParameterName, context);
    return {
      parameters: this.applyPositionalNames(parameters, source, endpoint, context),
      bodyParameterName: body.bodyParameterName,
    };
  }

  /**
   * Marks the positional parameters and moves them first, in argument order.
   *
   * @remarks
   * A name the method lists that matches no parameter is `Parameter/NotFound` and ignored; a
   * repeated one is read once. The default name matches only a path parameter, and when it matches
   * none (a placeholder the spec does not declare) it is dropped without a finding, because no
   * config names it.
   */
  private applyPositionalNames(
    parameters: readonly IParameterModel[],
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): IParameterModel[] {
    const listed = source.declaration.positional_params;
    const candidates =
      listed === undefined
        ? parameters.filter(({ location }) => location === ParameterLocation.path)
        : parameters;
    const names = listed ?? this.listDefaultPositionalNames(endpoint, context);
    const positional: IParameterModel[] = [];
    names.forEach((name, index) => {
      if (names.indexOf(name) !== index) {
        return;
      }
      const parameter = candidates.find(({ wireName }) => wireName === name);
      if (parameter !== undefined) {
        positional.push(parameter);
      } else if (listed !== undefined) {
        this.reportUnknownPositionalName(source, name, index, context);
      }
    });
    return [
      ...positional.map((parameter) => ({ ...parameter, isPositional: true })),
      ...parameters.filter((parameter) => !positional.includes(parameter)),
    ];
  }

  /**
   * Lists the default positional names: the last placeholder of the path template, or none under
   * `settings.positional_params: false`.
   */
  private listDefaultPositionalNames(
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): string[] {
    if (context.config.settings?.positional_params === false) {
      return [];
    }
    const lastName = [...endpoint.path.matchAll(pathTemplatePlaceholderPattern)].at(-1)?.[1];
    return lastName === undefined ? [] : [lastName];
  }

  /** Reports a `positional_params` entry that names no parameter of the method. */
  private reportUnknownPositionalName(
    source: IMethodBindingSource,
    name: string,
    index: number,
    context: ISdkModelBuildContext,
  ): void {
    const tokens = [
      ...source.methodTokens,
      'positional_params',
      this.keyPathService.toToken(String(index), true),
    ];
    context.collector.add({
      code: 'Parameter/NotFound',
      severity: DiagnosticSeverity.warning,
      message: `positional_params names '${name}', which is not a parameter of this method, so it is ignored.`,
      location: this.locate(source, tokens, ['positional_params', String(index)], context),
      target: null,
      fix: 'Name a path, query, header, cookie or body parameter of the endpoint.',
    });
  }

  /**
   * Reports a body that is not an object and has no `body_param_name`, and a `body_param_name` on a
   * method without such a body, which is not honoured rather than ignored silently (P1).
   */
  private reportBodyParameterName(
    source: IMethodBindingSource,
    bodyParameterName: string | null,
    context: ISdkModelBuildContext,
  ): void {
    const configuredName = source.declaration.body_param_name;
    if (bodyParameterName !== null && configuredName === undefined) {
      context.collector.add({
        code: 'Method/BodyRootParamUnnamed',
        severity: DiagnosticSeverity.note,
        message: `The request body is not an object, so it is one parameter, named '${fallbackBodyParameterName}' because the method has no body_param_name.`,
        location: this.locate(source, source.methodTokens, [], context),
        target: null,
        fix: 'Set body_param_name to the name the argument should have.',
      });
    }
    if (bodyParameterName === null && configuredName !== undefined) {
      const tokens = [...source.methodTokens, 'body_param_name'];
      context.collector.add({
        code: 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.error,
        message: `${source.annotationPointer === null ? this.keyPathService.format(tokens) : 'x-stainless-method.body_param_name'} is ignored: the method has no JSON request body that is not an object.`,
        location: this.locate(source, tokens, ['body_param_name'], context),
        target: null,
        fix: 'Remove body_param_name.',
      });
    }
  }

  /**
   * Locates a method's key: at its config key tokens, or, for a method an `x-stainless-method`
   * declares (F8), at the key names under the annotation.
   */
  private locate(
    source: IMethodBindingSource,
    keyTokens: readonly string[],
    keyNames: readonly string[],
    context: ISdkModelBuildContext,
  ): IDiagnosticLocation {
    if (source.annotationPointer !== null) {
      return this.specPointerService.locateNode(
        context.spec.positions,
        [source.annotationPointer, ...keyNames].join('/'),
      );
    }
    return {
      spec: null,
      config: context.configDocument.positions.positionOf(this.keyPathService.format(keyTokens)),
    };
  }

  /**
   * Finds the media type whose schema types a parameter written with `content` instead of `schema`
   * (OpenAPI 3): its one entry, when it has a schema.
   *
   * @returns the media type, or `null` when the parameter has its own schema or none under content.
   */
  private findContentMediaType(parameter: IOpenApiParameter): string | null {
    const [mediaType, entry] = Object.entries(parameter.content ?? {}).at(0) ?? [];
    const hasContentSchema = parameter.schema === undefined && entry?.schema !== undefined;
    return hasContentSchema && mediaType !== undefined ? mediaType : null;
  }

  /**
   * Finds the schema that types a parameter: its own, else its `content` media type's, else
   * `string` (`Parameter/MissingSchema`).
   */
  private resolveParameterSchema(
    parameter: IOpenApiParameter,
    contentMediaType: string | null,
  ): IOpenApiSchema {
    const contentSchema =
      contentMediaType === null ? undefined : parameter.content?.[contentMediaType]?.schema;
    return parameter.schema ?? contentSchema ?? missingParameterSchema;
  }

  /** The pointer segments of the schema that types a parameter. */
  private locateParameterSchema(specPointer: string, contentMediaType: string | null): string[] {
    return [
      ...(this.specPointerService.parse(specPointer) ?? []),
      ...(contentMediaType === null ? ['schema'] : ['content', contentMediaType, 'schema']),
    ];
  }

  /**
   * Builds one spec parameter, or none for one with no valid `in` or no `name`. Its schema is its
   * own, else its `content` media type's, else `string` (`Parameter/MissingSchema`).
   *
   * @param entry - the parameter, its `$ref` followed, and its pointer.
   * @param context - the schema context.
   */
  private toParameterModel(
    entry: IResolvedSpecNode<IOpenApiParameter>,
    context: ISchemaContext,
  ): IParameterModel[] {
    const { specPointer, node } = entry;
    const contentMediaType = this.findContentMediaType(node);
    const schema = this.resolveParameterSchema(node, contentMediaType);
    const parameter = { ...node, schema };
    const location = parameterLocationByIn.get(parameter.in ?? '');
    if (location === undefined || parameter.name === undefined) {
      return [];
    }
    const resolved = this.typeReferenceService.findSchema(parameter.schema, context);
    const { propertyExtensionService } = this;
    const schemaLocation = this.locateParameterSchema(specPointer, contentMediaType);
    const schemaPointer = this.specPointerService.format(schemaLocation);
    return [
      {
        wireName: parameter.name,
        specPointer,
        location,
        type: this.typeReferenceService.buildTypeReference(
          propertyExtensionService.applyParameterEmptyObject(
            parameter,
            resolved,
            context,
            schemaPointer,
          ),
          context,
          schemaLocation,
        ),
        isRequired: location === ParameterLocation.path || parameter.required === true,
        isPositional: false,
        isSoftRequired: parameter['x-stainless-soft-required'] === true,
        ...propertyExtensionService.readParameterExtensions(
          parameter,
          resolved,
          schemaPointer,
          context,
        ),
      },
    ];
  }

  /**
   * Builds the body's parameters: one per property of an object body, or one holding a JSON body
   * that is not an object, named by `body_param_name` or the fallback.
   *
   * @param endpoint - the endpoint.
   * @param context - the schema context.
   * @param configuredName - the method's `body_param_name`, if it sets one.
   */
  private buildBodyParameters(
    endpoint: IEndpoint,
    context: ISchemaContext,
    configuredName: string | undefined,
  ): IMethodParameters {
    const { requestBody } = endpoint;
    const bodySchema = requestBody?.jsonSchema ?? null;
    if (requestBody === null || bodySchema === null) {
      return { parameters: [], bodyParameterName: null };
    }
    const schema = this.typeReferenceService.resolveSchema(bodySchema, context);
    if (schema === null) {
      return { parameters: [], bodyParameterName: null };
    }
    if (this.typeReferenceService.isObjectSchema(schema)) {
      return {
        parameters: this.buildBodyFields(requestBody, schema, context),
        bodyParameterName: null,
      };
    }
    const bodyParameterName = configuredName ?? fallbackBodyParameterName;
    return {
      parameters: [
        this.buildWholeBodyParameter(requestBody, bodySchema, bodyParameterName, context),
      ],
      bodyParameterName,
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
      isRequired: requestBody.isRequired,
      isPositional: false,
      isSoftRequired: false,
      defaultValue: null,
      isDefaultSent: false,
      paginationPurpose: null,
    };
  }

  /**
   * Builds one body parameter per property of an object body, or none when its fields cannot all
   * be named.
   */
  private buildBodyFields(
    requestBody: IEndpointBody,
    schema: IOpenApiSchema,
    context: ISchemaContext,
  ): IParameterModel[] {
    const body = this.typeReferenceService.buildObject(schema, context, requestBody.schemaLocation);
    const hasUnnamedParts = body.composedModels.length > 0 || body.unmergedTypes.length > 0;
    if (hasUnnamedParts || body.additionalProperties !== null || body.isEmptyObject) {
      return [];
    }
    this.propertyExtensionService.reportUncarriedTerraform(
      body.properties,
      this.specPointerService.format(requestBody.schemaLocation),
      context,
    );
    return body.properties.map((property) => ({
      wireName: property.wireName,
      specPointer: property.specPointer,
      location: ParameterLocation.body,
      type: property.type,
      isRequired: property.isRequired,
      isPositional: false,
      isSoftRequired: false,
      defaultValue: null,
      isDefaultSent: false,
      paginationPurpose: property.paginationPurpose,
    }));
  }
}
