import { type IStreamingHandlerModel, StreamingMatch } from '@stainlex/sdk-model';

/**
 * Lists the `streaming.on_event` handlers one loop of a target's streaming runtime can reach (F14
 * contract 2, M2-Q41): an `event` handler only where items have an event name, and nothing after the
 * first fallthrough handler, which matches anything. Every target that renders the handlers into
 * its runtime reads them through this list, so all of them agree on which handlers apply.
 *
 * @param handlers - every handler, in declared order.
 * @param hasEventName - whether the loop's items have an event name: `true` for a server-sent
 *   event, `false` for a JSON Lines line.
 * @returns the reachable handlers, in order.
 */
export const listReachedHandlers = (
  handlers: readonly IStreamingHandlerModel[],
  hasEventName: boolean,
): IStreamingHandlerModel[] => {
  const applied = handlers.filter(({ match }) => match !== StreamingMatch.event || hasEventName);
  const fallthroughIndex = applied.findIndex(({ match }) => match === StreamingMatch.fallthrough);
  return fallthroughIndex === -1 ? applied : applied.slice(0, fallthroughIndex + 1);
};
