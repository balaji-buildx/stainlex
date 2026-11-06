import type { OpenApiNormaliserService } from '../services/openapi-normaliser.service.js';
import type { OriginMappedPositionIndexService } from '../services/origin-mapped-position-index.service.js';
import type { SpecBundlerService } from '../services/spec-bundler.service.js';
import type { SpecCombinerService } from '../services/spec-combiner.service.js';
import type { SpecConstructReportService } from '../services/spec-construct-report.service.js';
import type { SpecDiagnosticService } from '../services/spec-diagnostic.service.js';
import type { SpecParserService } from '../services/spec-parser.service.js';
import type { SpecTransformService } from '../services/spec-transform.service.js';
import type { SpecValidationService } from '../services/spec-validation.service.js';
import type { Swagger2UpgradeService } from '../services/swagger2-upgrade.service.js';

/**
 * The services the spec loader runs, one per stage of loading.
 *
 * @remarks
 * Grouped because they travel together and the loader's constructor would otherwise pass the
 * parameter cap.
 */
export interface ISpecLoaderParts {
  /** Parses the root's bytes and indexes positions. */
  specParserService: SpecParserService;
  /** Accepts the version and the shape of the document. */
  specValidationService: SpecValidationService;
  /** Bundles the files the root's relative references reach. */
  specBundlerService: SpecBundlerService;
  /** Upgrades a Swagger 2.0 root to OpenAPI 3.0 in memory. */
  swagger2UpgradeService: Swagger2UpgradeService;
  /** Combines the bundled roots into one. */
  specCombinerService: SpecCombinerService;
  /** Applies `openapi.transforms` to the combined document. */
  specTransformService: SpecTransformService;
  /** Maps each bundled node back to its own file. */
  originMappedPositionIndexService: OriginMappedPositionIndexService;
  /** Puts the document into the one form later stages read. */
  openApiNormaliserService: OpenApiNormaliserService;
  /** Reports the schema constructs Stainless does not support. */
  specConstructReportService: SpecConstructReportService;
  /** Records the file-level findings. */
  specDiagnosticService: SpecDiagnosticService;
}
