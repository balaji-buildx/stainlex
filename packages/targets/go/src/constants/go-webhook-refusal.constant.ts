import type { IResourceModel } from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { goPhase3Owner, goTarget } from './go-target.constant.js';

/**
 * Lists the webhook and WebSocket shapes of a resource the Go writer refuses (M5 task 459), each as
 * `Unsupported/NotYetWritten` owned by phase 3, so the target is not built without them (P1).
 *
 * @remarks
 * Task 440's verdicts: no pinned SDK shows a WebSocket (K, O, L, H and A have none; openai-go is
 * inadmissible), and none shows webhooks on v2. The one webhooks instance, lithic-go's v1
 * `webhook.go` (ON-50), needs `standard-webhooks` in the offline module cache, which one online
 * seeding run adds, so webhooks are refused on both surfaces until then. A method Go is excluded from
 * (`skip` or `only`) is not refused.
 *
 * @param resource - a top-level resource Go writes.
 * @returns the shapes: the webhook-unwrap methods first, then the WebSocket method.
 */
export const listWebhookRefusals = (resource: IResourceModel): IUnwritableShape[] => {
  const { name, webSocketMethod, webhookUnwrapMethods } = resource;
  const toShape = (what: string, configKeyPath: string): IUnwritableShape => ({
    kind: UnwritableShapeKind.notYetWritten,
    specPointer: null,
    configKeyPath,
    owner: goPhase3Owner,
    description: `resource ${name}: ${what}`,
  });
  return [
    ...(webhookUnwrapMethods.some(({ excludedTargets }) => !excludedTargets.includes(goTarget))
      ? [
          toShape(
            'webhook-unwrap methods, which no pinned v2 SDK shows and whose one v1 instance needs standard-webhooks seeded (ON-50)',
            `resources.${name}`,
          ),
        ]
      : []),
    ...(webSocketMethod === null || webSocketMethod.excludedTargets.includes(goTarget)
      ? []
      : [toShape('a WebSocket method, which no pinned SDK shows', webSocketMethod.configKeyPath)]),
  ];
};
