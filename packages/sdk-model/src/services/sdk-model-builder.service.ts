import { EditionSwitch } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IDeclaredModel } from '../interfaces/i-declared-model.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { IPackageConstantModel } from '../interfaces/i-package-constant-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { ISdkModelBuilderParts } from '../interfaces/i-sdk-model-builder-parts.js';
import type { ISdkModelSource } from '../interfaces/i-sdk-model-source.js';

/**
 * Builds the SDK model from a validated config and a loaded spec: the one contract between the
 * meaning of `stainless.yml` and the target writers (architecture v2, goal 2).
 *
 * @remarks
 * The build collects rather than stops (F4): every finding goes to the collector, and the model
 * holds whatever could be built. Deciding whether an Error ends the run is the caller's job.
 *
 * Order is the config's source order throughout, never alphabetical and never JavaScript object-key
 * order (P3), so two builds of the same inputs are deep-equal with identical arrays.
 */
export class SdkModelBuilderService {
  /**
   * @param parts - the services that build each part of the model.
   */
  constructor(private readonly parts: ISdkModelBuilderParts) {}

  /**
   * Builds one SDK model.
   *
   * @param source - the spec, the config document, the validated config and its editions.
   * @param collector - receives `Endpoint/NotConfigured`, `Endpoint/NotFound`,
   *   `OAS/ReferenceNotFound`, `Security/SchemeNotFound`, the extension findings (F8), and the
   *   model, naming and schema findings (F7).
   * @returns the SDK model.
   */
  build(source: ISdkModelSource, collector: DiagnosticCollector): ISdkModel {
    const { spec, configDocument, config } = source;
    const { endpointAccountingService, modelDefinitionService, inputHashService } = this.parts;
    const keyOrder = this.parts.configKeyOrderService.index(configDocument.positions);
    const endpoints = endpointAccountingService.listEndpoints(spec);
    const declarationContext: IModelDeclarationContext = {
      spec,
      collector,
      reportedSchemaFindings: new Set<string>(),
      config,
      configDocument,
      keyOrder,
      casing: this.parts.modelNamingService.buildCasing(config, keyOrder),
    };
    const declaredModels =
      this.parts.modelDeclarationService.resolveDeclaredModels(declarationContext);
    const context = this.createContext(source, declarationContext, declaredModels, endpoints);
    const resources = this.parts.resourceMappingService.mapResources(context);
    this.parts.modelRecommendationService.recommend(resources, context);
    const boundEndpointKeys = this.collectBoundEndpointKeys(resources);
    this.parts.extensionScanService.scan(
      spec,
      {
        ...source.extensionScanTargets,
        writtenEndpoints: endpoints.filter(({ key }) => boundEndpointKeys.has(key)),
        writtenModelReferences: declaredModels.flatMap(({ reference }) =>
          reference === null ? [] : [reference],
        ),
      },
      collector,
    );
    return {
      client: this.parts.clientModelService.buildClient(context),
      resources,
      models: modelDefinitionService.buildModelDefinitions(declaredModels, context),
      casing: context.casing,
      packageConstants: this.buildPackageConstants(context),
      configuredEndpointCount: endpointAccountingService.reportNotConfigured(
        spec,
        endpoints,
        boundEndpointKeys,
        collector,
      ),
      specHash: inputHashService.hashSpecSources(spec.sourceFiles),
      configHash: inputHashService.md5Hex(configDocument.rawBytes),
    };
  }

  /**
   * Builds the context the type-building steps share: the declared models by reference and by
   * shape (the first in source order holding each), and the variant-naming order.
   */
  private createContext(
    source: ISdkModelSource,
    declarationContext: IModelDeclarationContext,
    declaredModels: readonly IDeclaredModel[],
    endpoints: readonly IEndpoint[],
  ): ISdkModelBuildContext {
    const modelsWithSchema = declaredModels.flatMap(({ name, reference, schema }) =>
      reference === null || schema === null ? [] : [{ name, reference, schema }],
    );
    const firstOf = <TKey>(entries: ReadonlyArray<[TKey, string]>): Map<TKey, string> =>
      new Map([...entries].reverse());
    return {
      ...declarationContext,
      modelNamesByReference: firstOf(
        modelsWithSchema.map(({ name, reference }) => [reference, name]),
      ),
      modelNamesByShape: firstOf(
        modelsWithSchema
          .filter(({ schema }) => schema.properties !== undefined)
          .map(({ name, schema }) => [
            this.parts.typeReferenceService.fingerprintSchema(schema),
            name,
          ]),
      ),
      ownModelPointer: null,
      isVariantTitleFirst: this.parts.editionService.isSwitchOn(
        EditionSwitch.unionVariantNameFromTitle,
        source.editions,
        source.config,
        null,
      ),
      endpointsByKey: new Map(endpoints.map((endpoint) => [endpoint.key, endpoint])),
      declaredModelNames: new Set(declaredModels.map(({ name }) => name)),
      claimedTypeNames: new Set<string>(),
    };
  }

  /** Reads `constants.package` in config order. */
  private buildPackageConstants(context: IModelDeclarationContext): IPackageConstantModel[] {
    return context.keyOrder.listChildNames(['constants', 'package']).flatMap((name) => {
      const value = context.config.constants?.package?.[name];
      return value === undefined ? [] : [{ name, value }];
    });
  }

  /**
   * Collects the `"<verb> <path>"` of every endpoint a method is bound to, at any depth.
   */
  private collectBoundEndpointKeys(resources: readonly IResourceModel[]): Set<string> {
    const keys = new Set<string>();
    for (const resource of resources) {
      for (const method of resource.methods) {
        keys.add(
          this.parts.endpointAccountingService.toEndpointKey(method.httpMethod, method.path),
        );
      }
      for (const key of this.collectBoundEndpointKeys(resource.subresources)) {
        keys.add(key);
      }
    }
    return keys;
  }
}
