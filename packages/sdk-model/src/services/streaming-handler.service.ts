import type { IStreamingHandlerConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import { StreamingAction } from '../enums/streaming-action.enum.js';
import { StreamingMatch } from '../enums/streaming-match.enum.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { IStreamingHandlerModel } from '../interfaces/i-streaming-handler-model.js';

/** The key tokens of the handler list. */
const handlerListTokens: readonly string[] = ['streaming', 'on_event'];

/** The action each `handle` value names. */
const actionsByHandle: Readonly<Record<IStreamingHandlerConfig['handle'], StreamingAction>> = {
  yield: StreamingAction.yield,
  done: StreamingAction.done,
  error: StreamingAction.error,
  break: StreamingAction.break,
  continue: StreamingAction.continue,
};

/** The match each written `kind` value names. */
const matchesByKind: Readonly<
  Record<NonNullable<IStreamingHandlerConfig['kind']>, StreamingMatch>
> = {
  event: StreamingMatch.event,
  data: StreamingMatch.data,
  fallthrough: StreamingMatch.fallthrough,
};

/** The handler list stainlex behaves as when `on_event` is empty or absent (M2-Q41, UNCONFIRMED). */
const defaultHandlers: readonly IStreamingHandlerModel[] = [
  {
    match: StreamingMatch.fallthrough,
    eventTypes: [],
    dataStartsWith: null,
    action: StreamingAction.yield,
    errorProperty: null,
  },
];

/**
 * Reads the SDK-wide `streaming.on_event` handlers (F14 contracts 2 to 5) and checks them at
 * generation time.
 *
 * @remarks
 * - Handlers keep their declared order: the first match wins (contract 2).
 * - An absent `kind` is inferred: `event` when `event_type` is set (a `null` included, which matches
 *   an event with no `event:` line), else `data` when `data_starts_with` is set, else `fallthrough`
 *   (the last is stainlex's reading, UNCONFIRMED).
 * - An empty or absent list is one fallthrough `yield` (contract 5, M2-Q41, UNCONFIRMED).
 * - Checks, each a Warning, with every handler kept (the catalogue says Stainless ignores the
 *   handlers involved; contract 2's first match is kept here, UNCONFIRMED): a second fallthrough
 *   handler is `Streaming/DuplicateFallthroughEvents`; an event type a later handler matches again is
 *   `Streaming/ConflictingEventTypeHandling`; a list with no `yield` is `Streaming/NoYieldHandler`
 *   (stainlex's code), because users would receive no data.
 */
export class StreamingHandlerService {
  /**
   * @param keyPathService - locates each finding at its handler.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Reads and checks the handler list.
   *
   * @param context - the build context: the validated config and the collector.
   * @returns the handlers in declared order, or the one default handler.
   */
  buildHandlers(context: ISdkModelBuildContext): IStreamingHandlerModel[] {
    const configured = context.config.streaming?.on_event ?? [];
    if (configured.length === 0) {
      return [...defaultHandlers];
    }
    const handlers = configured.map((handler) => this.toHandlerModel(handler));
    this.checkFallthroughs(handlers, context);
    this.checkEventTypes(handlers, context);
    this.checkYield(handlers, context);
    return handlers;
  }

  /** Maps one configured handler, inferring its `kind`. */
  private toHandlerModel(handler: IStreamingHandlerConfig): IStreamingHandlerModel {
    const eventType = handler.event_type;
    const eventTypes =
      typeof eventType === 'string' || eventType === null ? [eventType] : eventType;
    return {
      match: this.inferMatch(handler),
      eventTypes: eventTypes ?? [],
      dataStartsWith: handler.data_starts_with ?? null,
      action: actionsByHandle[handler.handle],
      errorProperty: handler.error_property ?? null,
    };
  }

  /** Reads a handler's `kind`, or infers it from the keys it sets. */
  private inferMatch(handler: IStreamingHandlerConfig): StreamingMatch {
    if (handler.kind !== undefined) {
      return matchesByKind[handler.kind];
    }
    if (handler.event_type !== undefined) {
      return StreamingMatch.event;
    }
    return handler.data_starts_with === undefined
      ? StreamingMatch.fallthrough
      : StreamingMatch.data;
  }

  /** Raises `Streaming/DuplicateFallthroughEvents` at each fallthrough handler after the first. */
  private checkFallthroughs(
    handlers: readonly IStreamingHandlerModel[],
    context: ISdkModelBuildContext,
  ): void {
    const indexes = handlers.flatMap(({ match }, index) =>
      match === StreamingMatch.fallthrough ? [index] : [],
    );
    for (const index of indexes.slice(1)) {
      context.collector.add({
        code: 'Streaming/DuplicateFallthroughEvents',
        severity: DiagnosticSeverity.warning,
        message: `${this.formatHandlerKey(index)} is a second fallthrough handler; an earlier one already matches every event.`,
        location: this.locateHandler(index, context),
        target: null,
        fix: 'Keep one fallthrough handler, last in the list.',
      });
    }
  }

  /**
   * Raises `Streaming/ConflictingEventTypeHandling` at each handler that matches an event type an
   * earlier handler already matches, once per handler and type.
   */
  private checkEventTypes(
    handlers: readonly IStreamingHandlerModel[],
    context: ISdkModelBuildContext,
  ): void {
    const seen = new Set<string | null>();
    handlers.forEach(({ match, eventTypes }, index) => {
      if (match !== StreamingMatch.event) {
        return;
      }
      for (const eventType of new Set(eventTypes)) {
        if (seen.has(eventType)) {
          this.reportConflict(eventType, index, context);
        }
        seen.add(eventType);
      }
    });
  }

  /** Raises `Streaming/ConflictingEventTypeHandling` for one event type at one handler. */
  private reportConflict(
    eventType: string | null,
    index: number,
    context: ISdkModelBuildContext,
  ): void {
    const eventName = eventType === null ? 'events with no event line' : `event type ${eventType}`;
    context.collector.add({
      code: 'Streaming/ConflictingEventTypeHandling',
      severity: DiagnosticSeverity.warning,
      message: `${this.formatHandlerKey(index)} handles ${eventName}, which an earlier handler already handles.`,
      location: this.locateHandler(index, context),
      target: null,
      fix: 'Handle each event type in one handler.',
    });
  }

  /** Raises `Streaming/NoYieldHandler` at the list when no handler yields. */
  private checkYield(
    handlers: readonly IStreamingHandlerModel[],
    context: ISdkModelBuildContext,
  ): void {
    if (handlers.some(({ action }) => action === StreamingAction.yield)) {
      return;
    }
    context.collector.add({
      code: 'Streaming/NoYieldHandler',
      severity: DiagnosticSeverity.warning,
      message: `${this.keyPathService.format(handlerListTokens)} has no yield handler, so a stream returns no data.`,
      location: this.keyPathService.locateConfigKey(context.configDocument, handlerListTokens),
      target: null,
      fix: 'Add a handler with handle: yield, such as { kind: fallthrough, handle: yield }.',
    });
  }

  /** Writes the key path of one handler, `streaming.on_event[1]`. */
  private formatHandlerKey(index: number): string {
    return this.keyPathService.format([...handlerListTokens, `[${String(index)}]`]);
  }

  /** Locates one handler. */
  private locateHandler(index: number, context: ISdkModelBuildContext): IDiagnosticLocation {
    return this.keyPathService.locateConfigKey(context.configDocument, [
      ...handlerListTokens,
      `[${String(index)}]`,
    ]);
  }
}
