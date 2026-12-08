import type { ModelFileService } from '../services/model-file.service.js';
import type { PythonLayoutService } from '../services/python-layout.service.js';
import type { WebhookFileService } from '../services/webhook-file.service.js';

/**
 * The services `WebhookScopeService` is built from: the layout, and the writers whose refusals it
 * reports, so a shape a writer cannot write is refused by that writer, not by a second list of rules.
 */
export interface IWebhookScopeParts {
  /** Lists the webhooks resources. */
  pythonLayoutService: PythonLayoutService;
  /** Lists the written models, the scope the event union resolves in. */
  modelFileService: ModelFileService;
  /** Writes the event union module. */
  webhookFileService: WebhookFileService;
}
