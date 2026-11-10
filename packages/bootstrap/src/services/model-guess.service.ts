import type {
  IOpenApiDocument,
  IOpenApiMediaType,
  IOpenApiOperation,
  IOpenApiResponse,
} from '@stainlex/openapi';
import { toPropertySnakeName } from '@stainlex/sdk-model';

import { ModelSelectionSource } from '../enums/model-selection-source.enum.js';
import type { IGuessedModel } from '../interfaces/i-guessed-model.js';
import type { IMethodGuess } from '../interfaces/i-method-guess.js';
import type { IModelContext } from '../interfaces/i-model-context.js';
import type { IModelGuess } from '../interfaces/i-model-guess.js';
import type { IModelPlacement } from '../interfaces/i-model-placement.js';
import type { IModelResource } from '../interfaces/i-model-resource.js';
import type { IModelSelection } from '../interfaces/i-model-selection.js';
import type { IModelUsage } from '../interfaces/i-model-usage.js';
import type { INamedMethod } from '../interfaces/i-named-method.js';
import type { INamedResource } from '../interfaces/i-named-resource.js';
import type { SchemaReferenceService } from './schema-reference.service.js';
import type { SpecWalkService } from './spec-walk.service.js';

/** How many JSON-pointer locations make a component schema a model on its own (F9, S15: "3+ uses"). */
const repeatedReferenceThreshold = 3;

/** A model with exactly this many using resources belongs to that resource; any other count is shared. */
const soleOwnerCount = 1;

/** The response media type read first. */
const preferredMediaType = 'application/json';

/** A success status code written as three digits; `2XX` ranges and `default` are not read. */
const successStatusPattern = /^2\d\d$/;

/**
 * Chooses the models `init` proposes (F9 "Models").
 */
export class ModelGuessService {
  public constructor(
    private readonly specWalkService: SpecWalkService,
    private readonly schemaReferenceService: SchemaReferenceService,
  ) {}

  /**
   * Declares a model for the component schema each resource's `retrieve` (else `create`) response
   * `$ref`s, and for every component schema referenced from three or more JSON-pointer locations. A
   * model two or more resources use, or no resource uses directly, goes to `$shared`. A component schema
   * nothing declares is left to `Model/Recommended`, which F7's pass raises, so `init` raises nothing
   * itself and an inline schema gets no model.
   *
   * Everything beyond F9's text is stainlex's own choice, not Stainless behaviour (F9 note,
   * 2026-11-11):
   * - A location is one `$ref` in `paths` (path-level parameters included) or in `components`
   *   (schemas, parameters, request bodies, responses), counted on the typed document. A schema's
   *   `$ref` to itself is not a location, and webhooks are not counted.
   * - A resource uses a component when one of its own operations references it directly; a nested
   *   resource is a different resource from its parent. A repeated component no resource uses goes to
   *   `$shared`, because no single resource owns it.
   * - The item schema is the first three-digit `2xx` response (code-point order), `application/json`
   *   first else the first media type in code-point order, whose schema is a direct `$ref`; a local
   *   `components.responses` `$ref` response is followed one level. `retrieve` wins; `create` is read only when `retrieve` gave none.
   * - A model is named by the snake_cased component name; of two components that snake to the same
   *   name in one scope, the first in component-name order keeps it and the other is left undeclared.
   *
   * @param document - the typed spec the OpenAPI loader returned.
   * @param methods - the resource tree with its methods named.
   * @returns the models per resource and the shared models. Two runs over the same spec give the same
   *   result: components are visited in code-point order.
   */
  public guessModels(document: IOpenApiDocument, methods: IMethodGuess): IModelGuess {
    const componentNames = this.specWalkService.listSchemas(document).map(({ name }) => name);
    const usage: IModelUsage = {
      resourcePathsByComponent: new Map(),
      selectionByComponent: new Map(),
    };
    const context: IModelContext = {
      knownSchemas: new Set(componentNames),
      componentResponses: document.components?.responses ?? {},
    };
    this.collectUsage(methods.resources, '', context, usage);
    const referenceCounts = this.countReferences(document);
    const placement: IModelPlacement = { modelsByResourcePath: new Map(), shared: [] };
    for (const componentName of componentNames) {
      const source = this.resolveSource(componentName, referenceCounts, usage);
      const resourcePaths = [...(usage.resourcePathsByComponent.get(componentName) ?? [])];
      if (source !== null) {
        this.placeModel(placement, resourcePaths, this.toModel(componentName, source));
      }
    }
    return {
      resources: methods.resources.map((resource) =>
        this.toModelResource(resource, '', placement.modelsByResourcePath),
      ),
      shared: placement.shared,
    };
  }

  /** Records, for every resource at any depth, the components it uses and the one it selects. */
  private collectUsage(
    resources: INamedResource[],
    parentPath: string,
    context: IModelContext,
    usage: IModelUsage,
  ): void {
    for (const resource of resources) {
      const resourcePath = this.joinPath(parentPath, resource.name);
      const selection = this.selectItemModel(resource.methods, context);
      const used = resource.methods
        .flatMap(({ operation }) =>
          this.schemaReferenceService.listOperationReferences(operation.operation),
        )
        .filter((componentName) => context.knownSchemas.has(componentName));
      const selected = selection === null ? [] : [selection.componentName];
      for (const componentName of [...used, ...selected]) {
        const resourcePaths = usage.resourcePathsByComponent.get(componentName) ?? new Set();
        usage.resourcePathsByComponent.set(componentName, resourcePaths.add(resourcePath));
      }
      if (selection !== null && !usage.selectionByComponent.has(selection.componentName)) {
        usage.selectionByComponent.set(selection.componentName, selection.source);
      }
      this.collectUsage(resource.subresources, resourcePath, context, usage);
    }
  }

  /** The component the resource's `retrieve` response names, else its `create` response's. */
  private selectItemModel(methods: INamedMethod[], context: IModelContext): IModelSelection | null {
    const fromRetrieve = this.resolveItemComponent(methods, 'retrieve', context);
    if (fromRetrieve !== null) {
      return { componentName: fromRetrieve, source: ModelSelectionSource.retrieveResponse };
    }
    const fromCreate = this.resolveItemComponent(methods, 'create', context);
    return fromCreate === null
      ? null
      : { componentName: fromCreate, source: ModelSelectionSource.createResponse };
  }

  /** The known component the named method's success response `$ref`s, or `null`. */
  private resolveItemComponent(
    methods: INamedMethod[],
    methodName: string,
    context: IModelContext,
  ): string | null {
    const method = methods.find(({ name }) => name === methodName);
    const componentName = method
      ? this.readItemReference(method.operation.operation, context)
      : null;
    return componentName !== null && context.knownSchemas.has(componentName) ? componentName : null;
  }

  /** The component name of the first success response whose chosen media type has a `$ref` schema. */
  private readItemReference(operation: IOpenApiOperation, context: IModelContext): string | null {
    const responses = operation.responses ?? {};
    const successCodes = Object.keys(responses)
      .filter((code) => successStatusPattern.test(code))
      .sort((left, right) => this.specWalkService.compareByCodePoint(left, right));
    for (const code of successCodes) {
      const response = this.followResponseReference(responses[code], context);
      const reference = this.readContentReference(response?.content ?? {});
      const componentName =
        reference === undefined ? null : this.schemaReferenceService.parseComponentName(reference);
      if (componentName !== null) {
        return componentName;
      }
    }
    return null;
  }

  /** The response itself, or the `components.responses` entry a local `$ref` names (one hop only). */
  private followResponseReference(
    response: IOpenApiResponse | undefined,
    context: IModelContext,
  ): IOpenApiResponse | undefined {
    const name =
      response?.$ref === undefined
        ? null
        : this.schemaReferenceService.parseComponentName(response.$ref, 'responses');
    if (name === null) {
      return response;
    }
    return Object.hasOwn(context.componentResponses, name)
      ? context.componentResponses[name]
      : undefined;
  }

  /** The `$ref` of the schema of `application/json`, else of the first media type in code-point order. */
  private readContentReference(content: Record<string, IOpenApiMediaType>): string | undefined {
    const [firstMediaType = ''] = Object.keys(content).sort((left, right) =>
      this.specWalkService.compareByCodePoint(left, right),
    );
    return (content[preferredMediaType] ?? content[firstMediaType])?.schema?.$ref;
  }

  /** Counts the `$ref` locations of every component, from `paths` and from the other components. */
  private countReferences(document: IOpenApiDocument): Map<string, number> {
    const fromPaths = Object.values(document.paths ?? {}).flatMap((pathItem) =>
      this.schemaReferenceService.listPathItemReferences(pathItem),
    );
    const fromSchemas = this.specWalkService
      .listSchemas(document)
      .flatMap(({ name, schema }) =>
        this.schemaReferenceService
          .listSchemaReferences(schema)
          .filter((componentName) => componentName !== name),
      );
    const fromComponents = this.schemaReferenceService.listComponentReferences(document.components);
    const counts = new Map<string, number>();
    for (const componentName of [...fromPaths, ...fromSchemas, ...fromComponents]) {
      counts.set(componentName, (counts.get(componentName) ?? 0) + 1);
    }
    return counts;
  }

  /** The rule that declares the component, or `null` when none does. A selection wins over a count. */
  private resolveSource(
    componentName: string,
    referenceCounts: ReadonlyMap<string, number>,
    usage: IModelUsage,
  ): ModelSelectionSource | null {
    const selection = usage.selectionByComponent.get(componentName);
    if (selection !== undefined) {
      return selection;
    }
    const isRepeated = (referenceCounts.get(componentName) ?? 0) >= repeatedReferenceThreshold;
    return isRepeated ? ModelSelectionSource.repeatedReference : null;
  }

  private toModel(componentName: string, source: ModelSelectionSource): IGuessedModel {
    return {
      name: toPropertySnakeName(componentName),
      componentName,
      reference: `#/components/schemas/${componentName}`,
      source,
    };
  }

  /**
   * Puts a model under the one resource that uses it, or in `$shared` when none or several do, unless that
   * scope already has a model of the same name.
   */
  private placeModel(
    placement: IModelPlacement,
    resourcePaths: string[],
    model: IGuessedModel,
  ): void {
    const [owner = ''] = resourcePaths;
    const isShared = resourcePaths.length !== soleOwnerCount;
    const scope = isShared ? placement.shared : (placement.modelsByResourcePath.get(owner) ?? []);
    if (scope.some(({ name }) => name === model.name)) {
      return;
    }
    scope.push(model);
    if (!isShared) {
      placement.modelsByResourcePath.set(owner, scope);
    }
  }

  private toModelResource(
    resource: INamedResource,
    parentPath: string,
    modelsByResourcePath: ReadonlyMap<string, IGuessedModel[]>,
  ): IModelResource {
    const resourcePath = this.joinPath(parentPath, resource.name);
    return {
      name: resource.name,
      models: modelsByResourcePath.get(resourcePath) ?? [],
      subresources: resource.subresources.map((subresource) =>
        this.toModelResource(subresource, resourcePath, modelsByResourcePath),
      ),
    };
  }

  /** Joins resource names into the dotted path that keys a resource. */
  private joinPath(parentPath: string, name: string): string {
    return parentPath === '' ? name : `${parentPath}.${name}`;
  }
}
