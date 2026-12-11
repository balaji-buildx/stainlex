import type { ISlackDeliveryOutcome } from '../interfaces/i-slack-delivery-outcome.js';
import { MonitorCommandNotBuiltException } from '../exceptions/monitor-command-not-built.exception.js';
import type { ISlackNotifier } from '../ports/slack-notifier.port.js';

/**
 * The `ISlackNotifier` binding until task 940 binds `WebhookSlackNotifier`: every method raises {@link MonitorCommandNotBuiltException}.
 *
 * @remarks
 * Core's `monitor.wiring.ts` binds it, and its task deletes it when it binds the real adapter (pre-flight C3).
 */
export class NotBuiltSlackNotifier implements ISlackNotifier {
  /**
   * Refuses to post.
   *
   * @returns a promise rejected with {@link MonitorCommandNotBuiltException}.
   */
  post(): Promise<ISlackDeliveryOutcome> {
    return Promise.reject(new MonitorCommandNotBuiltException('Slack notifier'));
  }
}
