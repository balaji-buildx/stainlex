import type { IResourceModel, ISdkModel, IWebhookUnwrapMethodModel } from '@stainlex/sdk-model';
import type { IConformanceNamePair } from '@stainlex/writer-kit';

import type { IWebhookParameterNames } from '../interfaces/i-webhook-parameter-names.js';
import { pythonTarget } from './python-target.constant.js';

/** The name of the event union's alias and module, `types/parsed_webhook_event.py` (`L types/parsed_webhook_event.py:435@a345491`). */
export const parsedWebhookEventName = 'ParsedWebhookEvent';

/**
 * Lists the webhook-unwrap methods the Python SDK writes for one resource (F17).
 *
 * @param resource - a resource.
 * @returns its webhook-unwrap methods in config order, without those whose own `skip` or `only`
 *   leaves Python out.
 */
export const listWrittenWebhookMethods = ({
  webhookUnwrapMethods,
}: IResourceModel): IWebhookUnwrapMethodModel[] =>
  webhookUnwrapMethods.filter(({ excludedTargets }) => !excludedTargets.includes(pythonTarget));

/**
 * Whether a resource is one the layout writes as a webhooks resource: it has a written
 * webhook-unwrap method and no written HTTP method, so the HTTP resource writer has nothing to write
 * for it (`L _client.py:430-433@a345491`: `webhooks` is a client property beside the others).
 *
 * @param resource - a resource not excluded from Python.
 * @returns `true` for a webhooks resource.
 */
export const isWebhookResource = (resource: IResourceModel): boolean =>
  listWrittenWebhookMethods(resource).length > 0 &&
  !resource.methods.some(({ excludedTargets }) => !excludedTargets.includes(pythonTarget));

/**
 * Whether the SDK writes a verified webhook-unwrap method: the one rule that decides the
 * `standardwebhooks` extra (`L pyproject.toml:45@a345491`).
 *
 * @param model - the SDK model.
 * @returns `true` when a resource Python writes has a written method with a signing key.
 */
export const hasWrittenVerifiedWebhookMethod = (model: ISdkModel): boolean =>
  model.resources.some(
    (resource) =>
      !resource.excludedTargets.includes(pythonTarget) &&
      listWrittenWebhookMethods(resource).some(({ key }) => key !== null),
  );

/**
 * Lists the client options that only hold a webhook signing key: those a written webhook-unwrap
 * method names through `webhook_key_opt`.
 *
 * @param model - the SDK model.
 * @returns the option names, once each.
 */
export const listWebhookKeyOptionNames = (model: ISdkModel): Set<string> =>
  new Set(
    model.resources
      .filter((resource) => !resource.excludedTargets.includes(pythonTarget))
      .flatMap(listWrittenWebhookMethods)
      .flatMap(({ key }) => (key === null ? [] : [key.optionName])),
  );

/**
 * The Python parameters of the verifying webhook methods, `unwrap(payload, headers, *, secret=None)`
 * and its kin (`L resources/webhooks.py:21-27@a345491`), which `WebhookClassRenderService` writes.
 */
export const webhookParameterNames: IWebhookParameterNames = {
  payload: 'payload',
  headers: 'headers',
  secret: 'secret',
};

/**
 * The arguments of a webhook-unwrap method, each by the neutral name a scenario gives it and its
 * Python parameter. The conformance driver passes them by keyword.
 */
export const webhookUnwrapArgumentNames: readonly IConformanceNamePair[] = [
  { neutral: 'body', target: webhookParameterNames.payload },
  { neutral: 'headers', target: webhookParameterNames.headers },
  { neutral: 'secret', target: webhookParameterNames.secret },
];
