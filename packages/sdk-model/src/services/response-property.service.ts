import type {
  IReadmeExampleSlotConfig,
  KeyPathService,
  ReadmeExampleSlotName,
} from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IModelDefinition } from '../interfaces/i-model-definition.js';
import type { IObjectTypeReference } from '../interfaces/i-object-type-reference.js';
import type { IReadmeExampleScope } from '../interfaces/i-readme-example-scope.js';
import type { IReadmeExampleSource } from '../interfaces/i-readme-example-source.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { IResponsePropertyNames } from '../interfaces/i-response-property-names.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { ReadmeExampleFitService } from './readme-example-fit.service.js';

/** The diagnostic raised for a response property the response does not have (F34). */
const unknownResponsePropertyCode = 'ReadmeExample/UnknownResponseProperty';

/** What a response with no property to name has: nothing, and nothing more may be added. */
const noNames = (): IResponsePropertyNames => ({ names: new Set(), isOpen: false });

/** What a response that may carry any property has. */
const anyNames = (): IResponsePropertyNames => ({ names: new Set(), isOpen: true });

/**
 * Checks a `response_property` against the response of the method it is written for, and reports
 * the ones the response does not have (F34, OD-61).
 *
 * @remarks
 * - A name is on the response when the method's `responseType` declares it, a composed model's
 *   properties included. `responseType` is the unwrapped value when the method unwraps its
 *   response, which is the value a snippet logs from.
 * - A response that may carry undeclared properties (a union, `unknown`, an object with additional
 *   properties) accepts any name, so a valid config is never flagged on a type stainlex cannot
 *   enumerate (UNCONFIRMED: Stainless's own check is not documented).
 * - A name that is not on the response is `ReadmeExample/UnknownResponseProperty` (Note) at its
 *   key, and is dropped, so the snippet logs the whole response and the README still compiles.
 * - `false` is the documented "log the whole response" and is never checked.
 */
export class ResponsePropertyService {
  /**
   * @param keyPathService - locates the config key a method finding is reported at.
   * @param readmeExampleFitService - reports a README slot's finding at its config key.
   */
  constructor(
    private readonly keyPathService: KeyPathService,
    private readonly readmeExampleFitService: ReadmeExampleFitService,
  ) {}

  /**
   * Whether a method's response has a property.
   *
   * @param method - the method whose response is checked.
   * @param property - the property's wire name.
   * @param models - every declared model.
   * @returns `true` when the response declares it, or may carry any property.
   */
  hasResponseProperty(
    method: IMethodModel,
    property: string,
    models: readonly IModelDefinition[],
  ): boolean {
    const { names, isOpen } = this.listPropertyNames(method.responseType, models, new Set());
    return isOpen || names.has(property);
  }

  /**
   * Resolves the response property a README example logs: the slot's own `response_property`, else
   * the method's `docs.response_property` (UNCONFIRMED, D38: which snippets Stainless applies the
   * method's to is undocumented).
   *
   * @remarks
   * A slot's own name that is not on the method's response is
   * `ReadmeExample/UnknownResponseProperty` (Note) at the slot's key, and dropped, so the example
   * logs the whole response and still compiles. A method's own is reported by
   * {@link reportUnknownDocsProperties}, once. `false` logs the whole response.
   *
   * @param slot - the example's slot.
   * @param request - the slot's keys over `default`'s.
   * @param method - the method the example calls.
   * @param scope - the models and where the example reports.
   * @returns the property to log, or `null` to log the whole response.
   */
  resolveResponseProperty(
    slot: ReadmeExampleSlotName,
    request: IReadmeExampleSlotConfig,
    method: IMethodModel,
    scope: IReadmeExampleScope,
  ): string | null {
    const written = request.response_property;
    const property = written ?? method.docsResponseProperty;
    if (typeof property !== 'string' || this.hasResponseProperty(method, property, scope.models)) {
      return typeof property === 'string' ? property : null;
    }
    if (written !== undefined) {
      this.readmeExampleFitService.report(
        scope.context,
        unknownResponsePropertyCode,
        [slot, 'response_property'],
        {
          severity: DiagnosticSeverity.note,
          message: this.describeUnknownProperty(property, method),
          fix: 'Name a property of the response, or remove response_property to log the whole response.',
          target: null,
        },
      );
    }
    return null;
  }

  /**
   * Writes the message of a response property the response does not have.
   *
   * @param property - the property written.
   * @param method - the method whose response lacks it.
   */
  describeUnknownProperty(property: string, method: IMethodModel): string {
    return `The response property '${property}' is not on the response of ${method.name}, so it is left out and the example logs the whole response.`;
  }

  /**
   * Reports each method's `docs.response_property` that is not on its response, in resource order,
   * so `lint` finds it before any build.
   *
   * @param source - the methods and the models their responses use.
   * @param context - the config and the collector.
   */
  reportUnknownDocsProperties(
    source: IReadmeExampleSource,
    context: IModelDeclarationContext,
  ): void {
    this.reportResources(source.resources, [], source, context);
  }

  /** Walks the resources depth first, each resource's methods before its sub-resources'. */
  private reportResources(
    resources: readonly IResourceModel[],
    parentTokens: readonly string[],
    source: IReadmeExampleSource,
    context: IModelDeclarationContext,
  ): void {
    for (const resource of resources) {
      const tokens = [...parentTokens, 'resources', resource.name];
      for (const method of resource.methods) {
        this.reportMethod(method, [...tokens, 'methods', method.name], source, context);
      }
      this.reportResources(resource.subresources, tokens, source, context);
    }
  }

  /** Reports one method's `docs.response_property` when the response lacks it. */
  private reportMethod(
    method: IMethodModel,
    methodTokens: readonly string[],
    source: IReadmeExampleSource,
    context: IModelDeclarationContext,
  ): void {
    const { docsResponseProperty } = method;
    if (
      typeof docsResponseProperty !== 'string' ||
      this.hasResponseProperty(method, docsResponseProperty, source.models)
    ) {
      return;
    }
    context.collector.add({
      code: unknownResponsePropertyCode,
      severity: DiagnosticSeverity.note,
      message: this.describeUnknownProperty(docsResponseProperty, method),
      fix: 'Name a property of the response, or set docs.response_property to false to log the whole response.',
      target: null,
      location: this.keyPathService.locateConfigKey(context.configDocument, [
        ...methodTokens,
        'docs',
        'response_property',
      ]),
    });
  }

  /**
   * Lists the property names a type declares.
   *
   * @param type - the response type, or `null` when the method has no JSON response.
   * @param models - every declared model.
   * @param visited - the models already read, which keeps a self-referencing model finite.
   */
  private listPropertyNames(
    type: TypeReference | null,
    models: readonly IModelDefinition[],
    visited: Set<string>,
  ): IResponsePropertyNames {
    if (type?.kind === TypeReferenceKind.model) {
      return this.listModelNames(type.name, models, visited);
    }
    if (type?.kind === TypeReferenceKind.object) {
      return this.listObjectNames(type, models, visited);
    }
    return type !== null && this.isUnenumerableType(type) ? anyNames() : noNames();
  }

  /** Whether a type is a union or `unknown`, whose properties cannot be listed. */
  private isUnenumerableType(type: TypeReference): boolean {
    return (
      type.kind === TypeReferenceKind.union ||
      (type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.unknown)
    );
  }

  /** Lists a declared model's names; a model that is not declared accepts any name. */
  private listModelNames(
    name: string,
    models: readonly IModelDefinition[],
    visited: Set<string>,
  ): IResponsePropertyNames {
    const model = models.find((candidate) => candidate.name === name);
    if (model === undefined) {
      return anyNames();
    }
    if (visited.has(name)) {
      return noNames();
    }
    visited.add(name);
    return model.nonObjectType === null
      ? this.listObjectNames(model, models, visited)
      : this.listPropertyNames(model.nonObjectType, models, visited);
  }

  /** Lists the names of an object-like type: its own properties and its composed models'. */
  private listObjectNames(
    objectLike: IModelDefinition | IObjectTypeReference,
    models: readonly IModelDefinition[],
    visited: Set<string>,
  ): IResponsePropertyNames {
    const names = new Set(objectLike.properties.map(({ wireName }) => wireName));
    let isOpen = objectLike.additionalProperties !== null || objectLike.unmergedTypes.length > 0;
    for (const composed of objectLike.composedModels) {
      const inherited = this.listPropertyNames(composed, models, visited);
      inherited.names.forEach((name) => names.add(name));
      isOpen = isOpen || inherited.isOpen;
    }
    return { names, isOpen };
  }
}
