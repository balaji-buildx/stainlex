import type { ModelDeclarationService } from '../services/model-declaration.service.js';
import type { ModelDefinitionService } from '../services/model-definition.service.js';
import type { ModelRecommendationService } from '../services/model-recommendation.service.js';
import type { ModelWireUseService } from '../services/model-wire-use.service.js';
import type { NamingOverrideExtensionService } from '../services/naming-override-extension.service.js';

/**
 * The services that declare, define and recommend models (F7), built together because they share
 * the model-naming and type-reference services.
 */
export interface IModelBuilderParts {
  /** Reads the declared models from the config and the spec. */
  modelDeclarationService: ModelDeclarationService;
  /** Defines the declared models. */
  modelDefinitionService: ModelDefinitionService;
  /** Recommends a model for a schema several methods use. */
  modelRecommendationService: ModelRecommendationService;
  /** Records which sides of the wire use each model, once every method is built. */
  modelWireUseService: ModelWireUseService;
  /** Reports the overrides a V1 union merge dropped that no direct use carried, once every use is built. */
  namingOverrideExtensionService: NamingOverrideExtensionService;
}
