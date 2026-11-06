import type { KeyOwnershipRegistryService, UnhonouredKeyReportService } from '@stainlex/config';
import type { SpecPointerService } from '@stainlex/openapi';

import type { ComponentUseService } from '../services/component-use.service.js';
import type { ExtensionScopeService } from '../services/extension-scope.service.js';
import type { ExtensionValueService } from '../services/extension-value.service.js';
import type { SpecReachabilityService } from '../services/spec-reachability.service.js';

/**
 * The services the extension scan runs, grouped because they travel together and the constructor
 * would otherwise pass the parameter cap.
 */
export interface IExtensionScanParts {
  /** Writes the pointer that locates each finding. */
  specPointerService: SpecPointerService;
  /** Suggests the catalogued name a typo was meant to be. */
  keyOwnershipRegistryService: KeyOwnershipRegistryService;
  /** Decides the F2 severity tier for an unhonoured extension. */
  unhonouredKeyReportService: UnhonouredKeyReportService;
  /** Says which parts of the spec a generated target writes. */
  specReachabilityService: SpecReachabilityService;
  /** Judges an extension's value: its shape, and what an override replaces (F8). */
  extensionValueService: ExtensionValueService;
  /** Decides whether an honoured extension sits where its scope takes effect. */
  extensionScopeService: ExtensionScopeService;
  /** Records where each component schema is used (M2a task 9). */
  componentUseService: ComponentUseService;
}
