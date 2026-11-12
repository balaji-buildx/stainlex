import type { ExtensionScanService } from '../services/extension-scan.service.js';
import type { ModelNamingService } from '../services/model-naming.service.js';
import type { SdkModelBuilderService } from '../services/sdk-model-builder.service.js';

/**
 * The services the sdk-model package wires up, handed to the composition root.
 */
export interface ISdkModelModule {
  /** Builds the SDK model from a validated config and a loaded spec. */
  sdkModelBuilderService: SdkModelBuilderService;
  /** Names SDK-model types, for callers that must agree with the model's own names. */
  modelNamingService: ModelNamingService;
  /** Reads the extensions a spec uses; `stainlex migrate` lists them. */
  extensionScanService: ExtensionScanService;
}
