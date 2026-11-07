import type { KeyPathService } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { ClientOptionModelService } from '../services/client-option-model.service.js';
import type { DurationService } from '../services/duration.service.js';
import type { EnvironmentModelService } from '../services/environment-model.service.js';
import type { ModelNamingService } from '../services/model-naming.service.js';
import type { SecurityRequirementService } from '../services/security-requirement.service.js';
import type { SecurityRoleCheckService } from '../services/security-role-check.service.js';
import type { SecuritySchemeAuthService } from '../services/security-scheme-auth.service.js';
import type { SecuritySchemeSourceService } from '../services/security-scheme-source.service.js';

/**
 * The services the client model is built with, grouped because they travel together and the
 * constructor would otherwise pass the parameter cap.
 */
export interface IClientModelParts {
  /** PascalCases the client name. */
  modelNamingService: ModelNamingService;
  /** Builds the client options (F10). */
  clientOptionModelService: ClientOptionModelService;
  /** Builds the environments and checks their URL templates (F10). */
  environmentModelService: EnvironmentModelService;
  /** Writes the key path a finding sits on. */
  keyPathService: KeyPathService;
  /** Resolves each scheme's `x-stainless-auth`, the config winning. */
  securitySchemeAuthService: SecuritySchemeAuthService;
  /** Resolves the schemes and root security list the spec and the config define (F11). */
  securitySchemeSourceService: SecuritySchemeSourceService;
  /** Checks that the options supplying a scheme's credentials fill its roles (F11). */
  securityRoleCheckService: SecurityRoleCheckService;
  /** Reports an option the alternatives do not all need and names the test credential options (F11). */
  securityRequirementService: SecurityRequirementService;
  /** Writes each scheme's pointer, which locates findings about it. */
  specPointerService: SpecPointerService;
  /** Reads `client_settings.default_timeout` (F12). */
  durationService: DurationService;
}
