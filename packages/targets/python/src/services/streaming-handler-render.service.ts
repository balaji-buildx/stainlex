import { type IStreamingHandlerModel, StreamingAction, StreamingMatch } from '@stainlex/sdk-model';
import { listReachedHandlers } from '@stainlex/writer-kit';

import { sseLoopDialect } from '../constants/streaming-loop-dialects.constant.js';
import type { IStreamingLoopDialect } from '../interfaces/i-streaming-loop-dialect.js';

/** What an `if` adds to the indentation of the lines it holds. */
const blockIndent = ' '.repeat(4);

/**
 * Writes the SDK's `streaming.on_event` handlers as the Python body of `_streaming.py`'s event loop
 * (F14 contracts 2 and 3).
 *
 * @remarks
 * The loop names the event `sse`, its iterator `iterator`, the response `response`, and
 * `process_data`, `cast_to` with them (`O _streaming.py:54-65@b90fe1f`). Each handler is an `if` in
 * declared order, so the first match wins; a fallthrough handler is written bare and nothing after it
 * is written, since nothing after it can be reached (`listReachedHandlers`). An `event_type` list is
 * an `or` chain of `sse.event == "<type>"`, `null` being `sse.event is None`; `data_starts_with` is
 * `sse.data.startswith(...)`. Every configured text is a Python string literal, so it cannot become
 * code. The actions:
 * - `yield`: the stock statement, `yield process_data(data=sse.json(), cast_to=cast_to,
 *   response=response)`, its data passed through `_raise_on_error_property` when `error_property`
 *   is set, then `continue` inside an `if`;
 * - `done`: reads the rest of the events, then `return`s (F14: the body is read to its end);
 * - `error`: `raise _event_error(sse, <error_property or None>, response)`;
 * - `break`: `return`, so the loop's `finally` closes the response without reading on;
 * - `continue`: `continue`.
 *
 * The same handlers are written into the JSON Lines decoder's line loop (`jsonLinesLoopDialect`), where
 * each line is a `ServerSentEvent` with no event name: only the `data_starts_with` and fallthrough
 * handlers apply (F14 contract 6, ruling ON-62).
 *
 * The SDK model's default, one fallthrough `yield`, writes the stock loop byte for byte. The error
 * class and messages the two error actions raise are UNCONFIRMED: the stock loop has no dispatch, and
 * the customised SDKs differ (`A _streaming.py:105-114@40155da` raises a status error, P's raises
 * `APIError`, `python-output-observed-v1-3.md` §5). Unconfirmed name.
 */
export class StreamingHandlerRenderService {
  /**
   * Writes the loop body.
   *
   * @param handlers - every handler, in declared order.
   * @param isAsync - whether the loop is `AsyncStream`'s, whose drain is an `async for`.
   * @param dialect - how the loop names its items and builds a yield; the event stream's by default.
   * @returns the lines, unindented; `pass` when no handler applies, so every event is skipped.
   */
  renderHandlers(
    handlers: readonly IStreamingHandlerModel[],
    isAsync: boolean,
    dialect: IStreamingLoopDialect = sseLoopDialect,
  ): string[] {
    const lines = listReachedHandlers(handlers, dialect.hasEventName).flatMap((handler) => {
      const condition = this.renderCondition(handler);
      if (condition === null) {
        return this.renderAction(handler, isAsync, false, dialect);
      }
      return [
        `if ${condition}:`,
        ...this.renderAction(handler, isAsync, true, dialect).map(
          (line) => `${blockIndent}${line}`,
        ),
      ];
    });
    return lines.length === 0 ? ['pass'] : lines;
  }

  /**
   * Writes what a handler matches, or `null` for a fallthrough handler, which matches anything.
   *
   * @param handler - the handler.
   * @returns the condition as Python.
   */
  private renderCondition(handler: IStreamingHandlerModel): string | null {
    switch (handler.match) {
      case StreamingMatch.event:
        return handler.eventTypes
          .map((eventType) =>
            eventType === null ? 'sse.event is None' : `sse.event == ${this.toLiteral(eventType)}`,
          )
          .join(' or ');
      case StreamingMatch.data:
        return `sse.data.startswith(${this.toLiteral(handler.dataStartsWith ?? '')})`;
      case StreamingMatch.fallthrough:
        return null;
    }
  }

  /**
   * Writes a handler's action.
   *
   * @param handler - the handler, with its action and `error_property`.
   * @param isAsync - whether the loop is async.
   * @param isConditional - whether the action sits in an `if`, after which a `yield` must move on
   *   to the next event.
   * @param dialect - how the loop names its items and builds a yield.
   * @returns the statements, unindented.
   */
  private renderAction(
    { action, errorProperty }: IStreamingHandlerModel,
    isAsync: boolean,
    isConditional: boolean,
    dialect: IStreamingLoopDialect,
  ): string[] {
    switch (action) {
      case StreamingAction.yield:
        return this.renderYield(errorProperty, isConditional, dialect);
      case StreamingAction.done:
        return this.renderDrain(isAsync);
      case StreamingAction.error:
        return [
          `raise ${dialect.helperPrefix}_event_error(sse, ${this.toPropertyArgument(errorProperty)}, ${dialect.responseExpression})`,
        ];
      case StreamingAction.break:
        return ['return'];
      case StreamingAction.continue:
        return ['continue'];
    }
  }

  /**
   * Writes a `yield` action: the stock statement, its data checked for the error property first
   * when one is set.
   *
   * @param errorProperty - the handler's `error_property`, or `null`.
   * @param isConditional - whether a `continue` must follow, inside an `if`.
   * @param dialect - how the loop builds a yield and reaches the error helpers.
   * @returns the statements, unindented.
   */
  private renderYield(
    errorProperty: string | null,
    isConditional: boolean,
    dialect: IStreamingLoopDialect,
  ): string[] {
    const data =
      errorProperty === null
        ? 'sse.json()'
        : `${dialect.helperPrefix}_raise_on_error_property(sse.json(), ${this.toLiteral(errorProperty)}, ${dialect.responseExpression})`;
    return [dialect.renderYield(data), ...(isConditional ? ['continue'] : [])];
  }

  /**
   * Writes a `done` action: the rest of the events read and dropped, then the loop left, so the
   * body is read to its end before the response closes.
   *
   * @param isAsync - whether the loop is async.
   * @returns the statements, unindented.
   */
  private renderDrain(isAsync: boolean): string[] {
    return [`${isAsync ? 'async for' : 'for'} _ in iterator:`, `${blockIndent}pass`, 'return'];
  }

  /** The `error_property` as a Python argument: its literal, or `None`. */
  private toPropertyArgument(errorProperty: string | null): string {
    return errorProperty === null ? 'None' : this.toLiteral(errorProperty);
  }

  /** A configured text as a Python string literal: JSON's escapes are all valid in Python. */
  private toLiteral(text: string): string {
    return JSON.stringify(text);
  }
}
