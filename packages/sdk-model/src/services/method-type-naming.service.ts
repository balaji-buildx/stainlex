import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiSchema, SpecPointerService } from '@stainlex/openapi';

import { firstFallbackSuffix } from '../constants/name-fallback.constant.js';
import { isParamsField } from '../constants/parameter-presence.constant.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodBindingSource } from '../interfaces/i-method-binding-source.js';
import type { INestedNamingRoot } from '../interfaces/i-nested-naming-root.js';
import type { IParameterModel } from '../interfaces/i-parameter-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { NestedTypeNamingService } from './nested-type-naming.service.js';

/** What an inline stream event adds to its method's name: `MessageCreateStreamEvent` (UNCONFIRMED). */
const streamEventSuffix = 'StreamEvent';

/**
 * What a dual-mode method's split params types add to their base name (F14, AN-M2b 10):
 * `<base>Base` holds every field, and `<base>NonStreaming` and `<base>Streaming` extend it.
 */
const splitParamsSuffixes: readonly string[] = ['Base', 'NonStreaming', 'Streaming'];

/** What an array response's inline item adds to the response's name: `ScanListResponseItem`. */
const arrayResponseItemSuffix = 'Item';

/**
 * Names the inferred types of a method, its params and its response, and keeps each unique in the
 * method's two resource families (F7, M5c).
 *
 * @remarks
 * - Params: `x-stainless-param` on the request body's schema, when it is a string, else
 *   `<Resource><Method>Params`.
 * - Response: `<Resource><Method>Response`.
 * - An inferred name that a declared model already has is `Model/GeneratedNameClash`: the name is
 *   kept and the build fails on the Error. One that a shared type has anywhere in the SDK, or
 *   another inferred name has in one of the method's two families (its resource's parent's and its
 *   resource's own, `ModelNamingService.resolveTypeNameFamilies`), is `Name/Collision`, and the
 *   next free `<name><n>` from 2 is used (UNCONFIRMED, D38). Inferred names in unrelated families,
 *   such as `messages` and `beta.messages`, are never numbered against each other (M5c design).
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
   * Names the type of a streaming method's events when it is not a declared model, and claims it:
   * `<Resource><Method>StreamEvent` (F14; UNCONFIRMED, Stainless's name for an inline event schema
   * is not documented).
   *
   * @param source - the method, as `claimParamsTypeName` takes it.
   * @param context - the build context, whose claimed names this name joins.
   * @returns the unique name.
   */
  claimStreamEventTypeName(source: IMethodBindingSource, context: ISdkModelBuildContext): string {
    const methodName = source.methodTokens.at(-1) ?? '';
    const name = `${source.typePrefix}${this.modelNamingService.resolveTypeName(methodName, context.casing)}${streamEventSuffix}`;
    return this.claim(name, 'Event', source, context);
  }

  /**
   * Claims the names of a dual-mode method's split params types (F14): the base itself, unless it is
   * the params type name the method already claimed, and `<base>Base`, `<base>NonStreaming` and
   * `<base>Streaming`.
   *
   * @param base - the base name, `params_type_name` or the method's params type name.
   * @param paramsTypeName - the params type name the method claimed, or `null`.
   * @param source - the method, where a clash is located.
   * @param context - the build context, whose claimed names these names join.
   * @returns the base all four names share. One a declared model already has is kept, after
   *   `Model/GeneratedNameClash` (Error); one whose names another inferred type has moves, all four
   *   names together, to the first `<base><n>` from 2 that frees them, after `Name/Collision`
   *   (Warning), so the split types always share one base.
   */
  claimSplitParamsBaseName(
    base: string,
    paramsTypeName: string | null,
    source: IMethodBindingSource,
    context: ISdkModelBuildContext,
  ): string {
    const location = this.locateMethod(source, context);
    const methodPath = this.formatMethodPath(source);
    const families = this.resolveFamilies(source);
    const splitNames = (candidate: string): string[] => [
      ...(candidate === paramsTypeName ? [] : [candidate]),
      ...splitParamsSuffixes.map((suffix) => `${candidate}${suffix}`),
    ];
    const declaredName = splitNames(base).find((name) => context.declaredModelNames.has(name));
    if (declaredName !== undefined) {
      context.collector.add({
        code: 'Model/GeneratedNameClash',
        severity: DiagnosticSeverity.error,
        message: `The streaming params types of ${methodPath} are based on ${base}, and ${declaredName} is a declared model already.`,
        location,
        target: null,
        fix: 'Rename the model, or set another params_type_name.',
      });
      return base;
    }
    let unique = base;
    for (
      let suffix = firstFallbackSuffix;
      splitNames(unique).some((name) =>
        this.modelNamingService.isInferredTypeNameTaken(name, families, context),
      );
      suffix += 1
    ) {
      unique = `${base}${String(suffix)}`;
    }
    if (unique !== base) {
      context.collector.add({
        code: 'Name/Collision',
        severity: DiagnosticSeverity.warning,
        message: `The streaming params types of ${methodPath} would be based on ${base}, whose names another inferred type already has, so they are based on ${unique}.`,
        location,
        target: null,
        fix: 'Set another params_type_name.',
      });
    }
    splitNames(unique).forEach((name) => {
      this.recordClaim(name, families, context);
    });
    return unique;
  }

  /**
   * Names the inline objects nested in a method's params type: in every parameter it holds.
   *
   * @param parameters - the method's parameters.
   * @param paramsRoot - the params type's name, or `null` when there is none, and whether the request
   *   body is a `$ref` to a component schema (`isRequestBodyComponent`).
   * @param source - the method, where a collision is located.
   * @param context - the build context: the casing and the collector.
   * @returns the parameters, the params fields (`isParamsField`) with their nested objects named.
   */
  nameNestedParams(
    parameters: readonly IParameterModel[],
    { name: paramsTypeName, isComponentRoot }: INestedNamingRoot,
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
      isComponentRoot,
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
   * @param responseRoot - its inferred name, or `null` when it is a model or absent, and whether its
   *   schema is a `$ref` to a component schema (`IResponseEnvelopeOutcome.isResponseSchemaComponent`).
   * @param source - the method, where a collision is located.
   * @param context - the build context: the casing and the collector.
   * @returns the response type, its properties' nested objects named.
   */
  nameNestedResponse(
    responseType: TypeReference | null,
    { name: responseTypeName, isComponentRoot }: INestedNamingRoot,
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
      isComponentRoot,
    );
    if (responseType.kind === TypeReferenceKind.union) {
      return this.nestedTypeNamingService.nameUnionVariants(responseType, scope, []);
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

  /**
   * Says whether the JSON request body's schema is a `$ref` to a component schema, which makes its
   * params type a component root for nested names (`INestedTypeNameModel.isComponentRoot`; the
   * params `Concept` of L's `GenerationRequest` body, `L types/generation_create_params.py:56@6360134`).
   * An inline body's params type is named like an inline response, the root's name first
   * (UNCONFIRMED: no pin has an inline body with a nested object).
   *
   * @param endpoint - the endpoint.
   * @returns `true` for a `$ref` body.
   */
  isRequestBodyComponent(endpoint: IEndpoint): boolean {
    return this.findRequestBodySchema(endpoint)?.$ref !== undefined;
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
    const methodPath = this.formatMethodPath(source);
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
    const families = this.resolveFamilies(source);
    const unique = this.findFreeName(name, (candidate) =>
      this.modelNamingService.isInferredTypeNameTaken(candidate, families, context),
    );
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
    this.recordClaim(unique, families, context);
    return unique;
  }

  /** The method's two families, from its resource's key tokens (its own less `methods`, `<name>`). */
  private resolveFamilies(source: IMethodBindingSource): string[] {
    return this.modelNamingService.resolveTypeNameFamilies(source.methodTokens.slice(0, -2));
  }

  /**
   * Records a claimed name in each of the method's families and in the SDK-wide union, which a
   * shared type registered later must still differ from.
   */
  private recordClaim(
    name: string,
    families: readonly string[],
    context: ISdkModelBuildContext,
  ): void {
    context.claimedTypeNames.add(name);
    for (const family of families) {
      const familyNames = context.claimedTypeNamesByFamily.get(family) ?? new Set<string>();
      familyNames.add(name);
      context.claimedTypeNamesByFamily.set(family, familyNames);
    }
  }

  /** Writes a method's dotted path from its config key tokens: `messages.batches.results`. */
  private formatMethodPath(source: IMethodBindingSource): string {
    return source.methodTokens.filter((_token, index) => index % 2 === 1).join('.');
  }

  /** The name itself when it is not taken, else the first `<name><n>` that is not. */
  private findFreeName(name: string, isTaken: (candidate: string) => boolean): string {
    let candidate = name;
    for (let suffix = firstFallbackSuffix; isTaken(candidate); suffix += 1) {
      candidate = `${name}${String(suffix)}`;
    }
    return candidate;
  }
}
