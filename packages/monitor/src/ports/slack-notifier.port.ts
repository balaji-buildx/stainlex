import type { ISlackDelivery } from '../interfaces/i-slack-delivery.js';
import type { ISlackDeliveryOutcome } from '../interfaces/i-slack-delivery-outcome.js';

/**
 * Posts one message to one Slack incoming webhook (F48, design §3.2 and §6, appendix D.1).
 *
 * @remarks
 * Production binds `WebhookSlackNotifier` over the effective `IHttpRequester` (task 940). Retrying is the caller's
 * rule, not the adapter's.
 */
export interface ISlackNotifier {
  /**
   * Makes one POST of the message.
   *
   * @param delivery - the webhook URL and the message text.
   * @param signal - aborts the POST.
   * @returns whether the webhook accepted it, and the status and `Retry-After` when it did not.
   */
  post(delivery: ISlackDelivery, signal: AbortSignal): Promise<ISlackDeliveryOutcome>;
}
