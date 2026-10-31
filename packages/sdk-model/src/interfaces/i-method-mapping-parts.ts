import type { MethodParameterService } from '../services/method-parameter.service.js';
import type { MethodTypeNamingService } from '../services/method-type-naming.service.js';

/**
 * The services that build each method's parts: its parameters, and its params and response type
 * names.
 *
 * @remarks
 * Grouped because the resource-mapping service's constructor would otherwise pass the parameter
 * cap.
 */
export interface IMethodMappingParts {
  /** Builds each method's parameters. */
  methodParameterService: MethodParameterService;
  /** Names each method's params and response types, keeping every type name unique. */
  methodTypeNamingService: MethodTypeNamingService;
}
