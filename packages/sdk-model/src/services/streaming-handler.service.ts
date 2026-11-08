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
 * - A handler keeps only the key it matches on: `eventTypes` for an `event` handler,
 *   `dataStartsWith` for a `data` one.
 * - Overlaps follow the diagnostics catalogue, which says the handlers involved are ignored
 *   (ruling OD-30): two or more fallthrough handlers raise `Streaming/DuplicateFallthroughEvents`
 *   (Warning) at each after the first, and every fallthrough handler is dropped; an event type two
 *   or more `event` handlers match raises `Streaming/ConflictingEventTypeHandling` (Warning) at each
 *   later one, and every handler matching it is dropped whole, not only for that type (the
 *   granularity is stainlex's reading of the catalogue's wording, UNCONFIRMED).
 * - The list left is then checked: no `yield` is `Streaming/NoYieldHandler` (Warning, stainlex's
 *   code), because users would receive no data.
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
   * @returns the handlers in declared order, less those an overlap drops, or the one default
   *   handler for an empty or absent list.
   */
  buildHandlers(context: ISdkModelBuildContext): IStreamingHandlerModel[] {
    const configured = context.config.streaming?.on_event ?? [];
    if (configured.length === 0) {
      return [...defaultHandlers];
    }
    const handlers = configured.map((handler) => this.toHandlerModel(handler));
    const droppedIndexes = new Set([
      ...this.checkFallthroughs(handlers, context),
      ...this.checkEventTypes(handlers, context),
    ]);
    const kept = handlers.filter((_handler, index) => !droppedIndexes.has(index));
    this.checkYield(kept, context);
    return kept;
  }

  /** Maps one configured handler, inferring its `kind`. */
  private toHandlerModel(handler: IStreamingHandlerConfig): IStreamingHandlerModel {
    const eventType = handler.event_type;
    const eventTypes =
      typeof eventType === 'string' || eventType === null ? [eventType] : eventType;
    const match = this.inferMatch(handler);
    const isData = match === StreamingMatch.data;
    return {
      match,
      eventTypes: match === StreamingMatch.event ? (eventTypes ?? []) : [],
      dataStartsWith: isData ? (handler.data_starts_with ?? null) : null,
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

  /**
   * Raises `Streaming/DuplicateFallthroughEvents` at each fallthrough handler after the first.
   *
   * @returns the indexes of every fallthrough handler when there are two or more, which are
   *   dropped; none otherwise.
   */
  private checkFallthroughs(
    handlers: readonly IStreamingHandlerModel[],
    context: ISdkModelBuildContext,
  ): number[] {
    const indexes = handlers.flatMap(({ match }, index) =>
      match === StreamingMatch.fallthrough ? [index] : [],
    );
    if (indexes.length < 2) {
      return [];
    }
    for (const index of indexes.slice(1)) {
      context.collector.add({
        code: 'Streaming/DuplicateFallthroughEvents',
        severity: DiagnosticSeverity.warning,
        message: `${this.formatHandlerKey(index)} is another fallthrough handler, so every fallthrough handler is ignored.`,
        location: this.locateHandler(index, context),
        target: null,
        fix: 'Keep one fallthrough handler, last in the list.',
      });
    }
    return indexes;
  }

  /**
   * Raises `Streaming/ConflictingEventTypeHandling` at each handler that matches an event type an
   * earlier handler already matches, once per handler and type.
   *
   * @returns the indexes of every handler matching a conflicting type, which are dropped.
   */
  private checkEventTypes(
    handlers: readonly IStreamingHandlerModel[],
    context: ISdkModelBuildContext,
  ): number[] {
    const firstIndexByType = new Map<string | null, number>();
    const droppedIndexes: number[] = [];
    handlers.forEach(({ eventTypes }, index) => {
      for (const eventType of new Set(eventTypes)) {
        const firstIndex = firstIndexByType.get(eventType);
        if (firstIndex === undefined) {
          firstIndexByType.set(eventType, index);
        } else {
          this.reportConflict(eventType, index, context);
          droppedIndexes.push(firstIndex, index);
        }
      }
    });
    return droppedIndexes;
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
      message: `${this.formatHandlerKey(index)} handles ${eventName}, which an earlier handler already handles, so every handler of it is ignored.`,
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
