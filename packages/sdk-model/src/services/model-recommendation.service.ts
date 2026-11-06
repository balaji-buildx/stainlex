import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { SpecPointerService } from '@stainlex/openapi';

import type { ILocatedMethod } from '../interfaces/i-located-method.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { SpecReachabilityService } from './spec-reachability.service.js';

/** How many methods must use a schema before a model is recommended for it (S15: "3+ uses"). */
const recommendationThreshold = 3;

/**
 * How many methods must use a schema under `settings.suggest_all_potential_models`: one, so every
 * candidate is recommended, not only repeated ones (erratum 36-R2).
 */
const suggestAllThreshold = 1;

/** A component schema's pointer: `/components/schemas/<name>`, and nothing beneath it. */
const componentSchemaPointerPattern = /^\/components\/schemas\/[^/]+$/;

/**
 * Recommends a model for a component schema that several methods use but no model names (F7, S15).
 *
 * @remarks
 * A method uses every component schema its operation, or its path item's parameters, reaches
 * through `$ref`s, transitively; a declared model is a stopping point, because what is inside it is
 * the model's business, not the method's. A schema used by three or more methods is
 * `Model/Recommended` (Note), in the order its first user comes in the config.
 *
 * `settings.suggest_all_potential_models: true` recommends every such schema that one method uses,
 * still as a Note (erratum 36-R2). Which schemas Stainless counts as candidates is UNCONFIRMED:
 * stainlex keeps the candidates above, undeclared component schemas a method reaches, so an unused
 * or an inline schema is never recommended.
 */
export class ModelRecommendationService {
  /**
   * @param specReachabilityService - lists what each method's operation reaches.
   * @param specPointerService - writes the operation pointers, and locates each finding.
   */
  constructor(
    private readonly specReachabilityService: SpecReachabilityService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Reports each undeclared component schema that three or more methods use, or one or more under
   * `settings.suggest_all_potential_models`.
   *
   * @param resources - the mapped resources, whose methods are counted in config order.
   * @param context - the spec, the declared models and the collector.
   */
  recommend(resources: readonly IResourceModel[], context: ISdkModelBuildContext): void {
    const modelPointers = new Set(
      [...context.modelNamesByReference.keys()].map((reference) => reference.slice('#'.length)),
    );
    const schemaPointers: string[] = [];
    const usersBySchema = new Map<string, string[]>();
    for (const { methodPath, method } of this.listMethods(resources, '')) {
      for (const pointer of this.listUsedSchemas(method, modelPointers, context)) {
        const users = usersBySchema.get(pointer) ?? [];
        if (users.length === 0) {
          schemaPointers.push(pointer);
        }
        usersBySchema.set(pointer, [...users, methodPath]);
      }
    }
    for (const pointer of schemaPointers) {
      this.reportIfShared(pointer, usersBySchema.get(pointer) ?? [], context);
    }
  }

  /** Lists every method at any depth with its dotted path, in config order. */
  private listMethods(resources: readonly IResourceModel[], parentPath: string): ILocatedMethod[] {
    return resources.flatMap((resource) => {
      const resourcePath = `${parentPath}${resource.name}`;
      return [
        ...resource.methods.map((method) => ({
          methodPath: `${resourcePath}.${method.name}`,
          method,
        })),
        ...this.listMethods(resource.subresources, `${resourcePath}.`),
      ];
    });
  }

  /** Lists the undeclared component schemas one method's endpoint reaches. */
  private listUsedSchemas(
    method: IMethodModel,
    modelPointers: ReadonlySet<string>,
    context: ISdkModelBuildContext,
  ): string[] {
    const reached = this.specReachabilityService.listReachedPointers(
      context.spec.bundledDocument,
      [
        this.specPointerService.format(['paths', method.path, method.httpMethod]),
        this.specPointerService.format(['paths', method.path, 'parameters']),
      ],
      modelPointers,
    );
    return [...reached].filter(
      (pointer) => componentSchemaPointerPattern.test(pointer) && !modelPointers.has(pointer),
    );
  }

  /**
   * Raises `Model/Recommended` (Note) for a schema that enough methods use: three, or one under
   * `settings.suggest_all_potential_models`.
   *
   * @param pointer - the component schema's pointer.
   * @param methodPaths - the dotted paths of the methods that use it, in config order.
   * @param context - the config, the spec and the collector.
   */
  private reportIfShared(
    pointer: string,
    methodPaths: readonly string[],
    context: ISdkModelBuildContext,
  ): void {
    const threshold =
      context.config.settings?.suggest_all_potential_models === true
        ? suggestAllThreshold
        : recommendationThreshold;
    if (methodPaths.length < threshold) {
      return;
    }
    context.collector.add({
      code: 'Model/Recommended',
      severity: DiagnosticSeverity.note,
      message: `The schema '#${pointer}' is used by ${String(methodPaths.length)} methods (${methodPaths.join(', ')}) but is not a model.`,
      location: this.specPointerService.locateNode(context.spec.positions, pointer),
      target: null,
      fix: 'Declare it as a model under resources.<resource>.models, or resources.$shared.models when several resources use it.',
    });
  }
}
