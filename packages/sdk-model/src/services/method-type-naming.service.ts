import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiSchema, SpecPointerService } from '@stainlex/openapi';

import { isParamsField } from '../constants/parameter-presence.constant.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodBindingSource } from '../interfaces/i-method-binding-source.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { NestedTypeNamingService } from './nested-type-naming.service.js';

/** The first suffix a colliding inferred name gets: `AccountCreateParams2` (UNCONFIRMED, D38). */
const firstFallbackSuffix = 2;

/** What an array response's inline item adds to the response's name: `ScanListResponseItem`. */
const arrayResponseItemSuffix = 'Item';

/**
 * Names the inferred types of a method, its params and its response, and keeps every type name of
 * the SDK unique (F7).
 *
 * @remarks
 * - Params: `x-stainless-param` on the request body's schema, when it is a string, else
 *   `<Resource><Method>Params`.
 * - Response: `<Resource><Method>Response`.
 * - An inferred name that a declared model already has is `Model/GeneratedNameClash`: the name is
 *   kept and the build fails on the Error. One that another inferred name already has is
 *   `Name/Collision`, and the next free `<name><n>` from 2 is used (UNCONFIRMED, D38).
 * - A name with no letters to infer from (an empty or numeric resource and method) cannot start a
 *   type: `Schema/CannotInferName`, and the placeholder `Unnamed<Role>` is used.
 */
export class MethodTypeNamingService {
  /**
   * @param modelNamingService - builds the inferred names.
   * @param specPointerService - reads a request body's `$ref`, to find its `x-stainless-param`.
   * @param keyPathService - writes the method's key path, for its findings' position.
   * @param nestedTypeNamingService - names the inline objects nested in params and responses.
   */
  constructor(
    private readonly modelNamingService: ModelNamingService,
    private readonly specPointerService: SpecPointerService,
    private readonly keyPathService: KeyPathService,
    private readonly nestedTypeNamingService: NestedTypeNamingService,
  ) {}

  /**
   * Names a method's params type and claims it.
   *
   * @param source - the method: its resource's type prefix, its key tokens ending with its name, and
   *   where its findings are located.
   * @param endpoint - the endpoint, whose request body may name the type.
   * @param context - the build context, whose claimed names this name joins.
   * @returns the unique name.
   */
  claimParamsTypeName(
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): string {
    const methodName = source.methodTokens.at(-1) ?? '';
    const name =
      this.readParamsExtension(endpoint, context) ??
      this.modelNamingService.resolveParamsTypeName(source.typePrefix, methodName, context.casing);
    return this.claim(name, 'Params', source, context);
  }

  /**
   * Names a method's response type and claims it.
   *
   * @param source - the method, as `claimParamsTypeName` takes it.
   * @param context - the build context, whose claimed names this name joins.
   * @returns the unique name.
   */
  claimResponseTypeName(source: IMethodBindingSource, context: ISdkModelBuildContext): string {
    const methodName = source.methodTokens.at(-1) ?? '';
    const name = this.modelNamingService.resolveResponseTypeName(
      source.typePrefix,
      methodName,
      context.casing,
    );
    return this.claim(name, 'Response', source, context);
  }

  /**
   * Names the inline objects nested in a method's params type: in every parameter it holds.
   *
   * @param parameters - the method's parameters.
   * @param paramsTypeName - the params type's name, or `null` when there is none.
   * @param source - the method, where a collision is located.
   * @param context - the build context: the casing and the collector.
   * @returns the parameters, the params fields (`isParamsField`) with their nested objects named.
   */
  nameNestedParams(
    parameters: readonly IParameterModel[],
    paramsTypeName: string | null,
    source: IMethodBindingSource,
    context: ISdkModelBuildContext,
  ): IParameterModel[] {
    if (paramsTypeName === null) {
      return [...parameters];
    }
    const scope = this.nestedTypeNamingService.createNestedScope(
      paramsTypeName,
      this.locateMethod(source, context),
      context,
    );
    const takenNames: string[] = [];
    return parameters.map((parameter) =>
      isParamsField(parameter)
        ? {
            ...parameter,
            type: this.nestedTypeNamingService.nameNestedType(
              parameter.type,
              parameter.wireName,
              scope,
              takenNames,
            ),
          }
        : parameter,
    );
  }

  /**
   * Names the inline objects nested in a method's response type, when it is written as an
   * interface (an object with named properties, not nullable and with no extra properties), as a
   * union, whose inline object variants are named after the variants, or as an array, whose inline
   * item is `<Response>Item` (Cloudflare's `ScanBulkCreateResponse.ScanBulkCreateResponseItem`;
   * erratum 33-R3(2), superseding ruling M30 in part).
   *
   * @param responseType - the response type, or `null`.
   * @param responseTypeName - its inferred name, or `null` when it is a model or absent.
   * @param source - the method, where a collision is located.
   * @param context - the build context: the casing and the collector.
   * @returns the response type, its properties' nested objects named.
   */
  nameNestedResponse(
    responseType: TypeReference | null,
    responseTypeName: string | null,
    source: IMethodBindingSource,
    context: ISdkModelBuildContext,
  ): TypeReference | null {
    if (responseType === null || responseTypeName === null) {
      return responseType;
    }
    const scope = this.nestedTypeNamingService.createNestedScope(
      responseTypeName,
      this.locateMethod(source, context),
      context,
    );
    if (responseType.kind === TypeReferenceKind.union) {
      return this.nestedTypeNamingService.nameNestedType(responseType, responseTypeName, scope, []);
    }
    if (responseType.kind === TypeReferenceKind.array) {
      const itemName = `${responseTypeName}${arrayResponseItemSuffix}`;
      return {
        ...responseType,
        items: this.nestedTypeNamingService.nameNestedType(responseType.items, itemName, scope, []),
      };
    }
    const isInterface =
      responseType.kind === TypeReferenceKind.object &&
      !responseType.isNullable &&
      responseType.additionalProperties === null;
    return isInterface
      ? {
          ...responseType,
          properties: this.nestedTypeNamingService.nameNestedProperties(
            responseType.properties,
            scope,
          ),
        }
      : responseType;
  }

  /** Locates a method's findings at its config key, or at its `x-stainless-method` (F8). */
  private locateMethod(
    source: IMethodBindingSource,
    context: ISdkModelBuildContext,
  ): IDiagnosticLocation {
    if (source.annotationPointer !== null) {
      return this.specPointerService.locateNode(context.spec.positions, source.annotationPointer);
    }
    return this.keyPathService.locateConfigKey(context.configDocument, source.methodTokens);
  }

  /**
   * Reads `x-stainless-param` from the JSON request body's schema, or from the component schema it
   * is a `$ref` to, when it is a name.
   */
  private readParamsExtension(endpoint: IEndpoint, context: ISdkModelBuildContext): string | null {
    const schema = this.findRequestBodySchema(endpoint);
    const reference = schema?.$ref;
    const target = reference === undefined ? schema : this.findComponentSchema(reference, context);
    const name = target?.['x-stainless-param'];
    return typeof name === 'string' && name !== '' ? name : null;
  }

  /**
   * Locates the `x-stainless-param` name string that would name a method's params type: on the JSON
   * request body's schema, or on the component schema it is a `$ref` to.
   *
   * @param endpoint - the endpoint, whose request body may name the type.
   * @param context - the build context, whose spec holds the component schemas.
   * @returns the key's JSON pointer, or `null` when no name string is set.
   */
  locateParamsExtension(endpoint: IEndpoint, context: ISdkModelBuildContext): string | null {
    const reference = this.findRequestBodySchema(endpoint)?.$ref;
    const schemaPointer =
      reference === undefined
        ? this.specPointerService.format(endpoint.requestBody?.schemaLocation ?? [])
        : reference.slice(reference.indexOf('#') + 1);
    return this.readParamsExtension(endpoint, context) === null
      ? null
      : `${schemaPointer}/x-stainless-param`;
  }

  /** The JSON request body's schema, as written, its `$ref` into `requestBodies` followed. */
  private findRequestBodySchema(endpoint: IEndpoint): IOpenApiSchema | undefined {
    return endpoint.requestBody?.jsonSchema ?? undefined;
  }

  /**
   * Looks up the component schema a `$ref` names, without reporting a dangling one: the parameter
   * build already does.
   */
  private findComponentSchema(
    reference: string,
    context: ISdkModelBuildContext,
  ): IOpenApiSchema | undefined {
    const [section, kind, name, ...rest] = this.specPointerService.parse(reference.slice(1)) ?? [];
    const isComponentSchema = section === 'components' && kind === 'schemas' && rest.length === 0;
    return isComponentSchema && name !== undefined
      ? context.spec.document.components?.schemas?.[name]
      : undefined;
  }

  /**
   * Claims an inferred name, reporting a clash with a declared model or another inferred name.
   */
  private claim(
    name: string,
    role: string,
    source: IMethodBindingSource,
    context: ISdkModelBuildContext,
  ): string {
    const location = this.locateMethod(source, context);
    const methodPath = source.methodTokens.filter((_token, index) => index % 2 === 1).join('.');
    if (!/^[A-Za-z_$]/.test(name)) {
      context.collector.add({
        code: 'Schema/CannotInferName',
        severity: DiagnosticSeverity.warning,
        message: `No ${role.toLowerCase()} type name can be inferred for ${methodPath}, so Unnamed${role} is used.`,
        location,
        target: null,
        fix: 'Give the resource and method names that start with a letter.',
      });
      return this.claim(`Unnamed${role}`, role, source, context);
    }
    if (context.declaredModelNames.has(name)) {
      context.collector.add({
        code: 'Model/GeneratedNameClash',
        severity: DiagnosticSeverity.error,
        message: `The ${role.toLowerCase()} type of ${methodPath} is named ${name}, which a declared model already is.`,
        location,
        target: null,
        fix: `Rename the model, or name the type with x-stainless-param.`,
      });
      return name;
    }
    const unique = this.findFreeName(name, context.claimedTypeNames);
    if (unique !== name) {
      context.collector.add({
        code: 'Name/Collision',
        severity: DiagnosticSeverity.warning,
        message: `The ${role.toLowerCase()} type of ${methodPath} would be named ${name}, which another inferred type already is, so it is named ${unique}.`,
        location,
        target: null,
        fix: 'Rename one of the resources or methods.',
      });
    }
    context.claimedTypeNames.add(unique);
    return unique;
  }

  /** The name itself when unclaimed, else the first `<name><n>` that is. */
  private findFreeName(name: string, claimedTypeNames: ReadonlySet<string>): string {
    let candidate = name;
    for (let suffix = firstFallbackSuffix; claimedTypeNames.has(candidate); suffix += 1) {
      candidate = `${name}${String(suffix)}`;
    }
    return candidate;
  }
}
