import type { IResourceModel, ISdkModel, IWebhookUnwrapMethodModel } from '@stainlex/sdk-model';

import { typescriptTarget } from './typescript-target.constant.js';

/** The declared kind of a webhook-unwrap method's event union, as findings name it (F17). */
export const webhookEventTypeKind = 'webhook event type';

/**
 * Lists the webhook-unwrap methods the TypeScript SDK writes for one resource (F17).
 *
 * @param resource - a resource the SDK writes.
 * @returns its webhook-unwrap methods in config order, without those whose own `skip` or `only`
 *   leaves TypeScript out.
 */
export const listWrittenWebhookMethods = ({
  webhookUnwrapMethods,
}: IResourceModel): IWebhookUnwrapMethodModel[] =>
  webhookUnwrapMethods.filter(({ excludedTargets }) => !excludedTargets.includes(typescriptTarget));

/**
 * Whether one of some resources, or one of theirs below, is written with a verified webhook-unwrap
 * method.
 *
 * @param resources - sibling resources.
 * @returns `true` when a resource TypeScript writes has a written method with a key. A resource
 *   TypeScript leaves out takes its sub-resources with it, as the layout does.
 */
const hasWrittenVerifiedWebhookMethodIn = (resources: readonly IResourceModel[]): boolean =>
  resources.some(
    (resource) =>
      !resource.excludedTargets.includes(typescriptTarget) &&
      (listWrittenWebhookMethods(resource).some(({ key }) => key !== null) ||
        hasWrittenVerifiedWebhookMethodIn(resource.subresources)),
  );

/**
 * Whether the TypeScript SDK has a written verified webhook-unwrap method: the one rule that decides
 * whether a resource file imports `standardwebhooks` and whether `package.json` declares it (F17,
 * F21; the webhook twin of `hasWrittenWebSocketMethod`).
 *
 * @param model - the SDK model, as the pipeline builds it: the writer and the package files read the
 *   same answer from it.
 * @returns `true` when a written resource has a webhook-unwrap method with a key that TypeScript
 *   does not leave out. An unverified method (`webhook_key_opt: null`) only parses, so it needs no
 *   dependency.
 */
export const hasWrittenVerifiedWebhookMethod = (model: ISdkModel): boolean =>
  hasWrittenVerifiedWebhookMethodIn(model.resources);
