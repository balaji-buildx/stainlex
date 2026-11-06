import type { ModelDeclarationService } from '../services/model-declaration.service.js';
import type { ModelDefinitionService } from '../services/model-definition.service.js';
import type { ModelRecommendationService } from '../services/model-recommendation.service.js';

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
}
