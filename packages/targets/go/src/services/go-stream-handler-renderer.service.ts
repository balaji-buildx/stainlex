import { type IStreamingHandlerModel, StreamingAction, StreamingMatch } from '@stainlex/sdk-model';
import { listReachedHandlers } from '@stainlex/writer-kit';

import { goJsonLinesHandlersSlot, goSseHandlersSlot } from '../constants/go-streaming.constant.js';
import { toGoStringLiteral } from '../constants/go-string-literal.constant.js';
import type { IGoStreamLoop } from '../interfaces/i-go-stream-loop.js';

/** The indentation of a loop body in `Next`, where every handler line starts. */
const handlerIndent = '\t\t';

/**
 * The two loops: an event of `ssestream.go`, read through its decoder, and a line of `jsonl.go`,
 * read through its scanner, which has no event name.
 */
const loops: readonly IGoStreamLoop[] = [
  { slot: goSseHandlersSlot, data: 's.decoder.Event().Data', eventName: 's.decoder.Event().Type' },
  { slot: goJsonLinesHandlersSlot, data: 's.scn.Bytes()', eventName: null },
];

/**
 * Writes the SDK's `streaming.on_event` handlers into the loops of the Go stream runtime,
 * `packages/ssestream/ssestream.go` and `packages/jsonl/jsonl.go` (F14 contracts 2 to 6, M5b task
 * 456). A's `Stream.Next` switches on the event type (A:packages/ssestream/ssestream.go:152-176@80df704),
 * a switch that is single-source and whose origin is UNCONFIRMED (go-output-observed-v1-3, "A's SSE
 * event switch"), so the handlers are written fresh from the config and A's cases are not mirrored.
 *
 * @remarks
 * Each handler is an `if` in declared order, so the first match wins; a fallthrough handler is
 * written bare and nothing after it, since nothing after it can be reached (`listReachedHandlers`).
 * An event no handler matches falls to the loop's end and is skipped (contract 4). An `event_type`
 * list is an `||` chain of `<name> == "<type>"`, `null` being `== ""`, as the decoder leaves the type
 * empty for an event with no `event:` line (H:packages/ssestream/ssestream.go:57-120@8dd4897);
 * `data_starts_with` is `bytes.HasPrefix`. A line has no name, so the JSON Lines loop takes only the
 * `data_starts_with` and fallthrough handlers (contract 6). The actions:
 * - `yield`: H's decode of the data into a `T` (H:packages/ssestream/ssestream.go:152-158@8dd4897),
 *   its `error_property` checked first by `propertyError`;
 * - `done`: `return s.drain()`, which reads the rest before ending (contract 3);
 * - `error`: `s.err = eventError(data, "<error_property>")`, A's error text
 *   (A:packages/ssestream/ssestream.go:173@80df704), whose body is the property when set;
 * - `break`: `return s.stop()`, which closes the body unread;
 * - `continue`: `continue`.
 *
 * The SDK model's default, one fallthrough `yield`, writes H's loop body line for line. A truthy
 * `error_property` and the error the two error actions return are UNCONFIRMED: Go has one exported
 * error type, for a status (go-output-observed-v1, "Errors"), and A returns a plain error. Every
 * configured text is written as a JSON string, which is a valid Go string literal. Unconfirmed name.
 */
export class GoStreamHandlerRenderer {
  /**
   * Writes the text of each loop's slot.
   *
   * @param handlers - the SDK's handlers, in declared order.
   * @returns the text by slot name; empty for a loop no handler applies to, so every item is
   *   skipped.
   */
  buildSlots(handlers: readonly IStreamingHandlerModel[]): ReadonlyMap<string, string> {
    return new Map(
      loops.map((loop) => [loop.slot, this.renderHandlers(handlers, loop).join('\n')]),
    );
  }

  /** The lines of one loop's handlers, indented for its body. */
  private renderHandlers(
    handlers: readonly IStreamingHandlerModel[],
    loop: IGoStreamLoop,
  ): string[] {
    return listReachedHandlers(handlers, loop.eventName !== null).flatMap((handler) => {
      const condition = this.renderCondition(handler, loop);
      const action = this.renderAction(handler, loop);
      const lines =
        condition === null
          ? action
          : [`if ${condition} {`, ...action.map((line) => `\t${line}`), '}'];
      return lines.map((line) => `${handlerIndent}${line}`);
    });
  }

  /** What a handler matches, or `null` for a fallthrough handler, which matches anything. */
  private renderCondition(handler: IStreamingHandlerModel, loop: IGoStreamLoop): string | null {
    switch (handler.match) {
      case StreamingMatch.event:
        return handler.eventTypes
          .map((eventType) => `${loop.eventName ?? ''} == ${toGoStringLiteral(eventType ?? '')}`)
          .join(' || ');
      case StreamingMatch.data:
        return `bytes.HasPrefix(${loop.data}, []byte(${toGoStringLiteral(handler.dataStartsWith ?? '')}))`;
      case StreamingMatch.fallthrough:
        return null;
    }
  }

  /** A handler's action, unindented. */
  private renderAction(
    { action, errorProperty }: IStreamingHandlerModel,
    loop: IGoStreamLoop,
  ): string[] {
    const property = toGoStringLiteral(errorProperty ?? '');
    switch (action) {
      case StreamingAction.yield:
        return [
          ...(errorProperty === null
            ? []
            : [
                `if s.err = propertyError(${loop.data}, ${property}); s.err != nil {`,
                '\treturn false',
                '}',
              ]),
          'var nxt T',
          `s.err = json.Unmarshal(${loop.data}, &nxt)`,
          'if s.err != nil {',
          '\treturn false',
          '}',
          's.cur = nxt',
          'return true',
        ];
      case StreamingAction.done:
        return ['return s.drain()'];
      case StreamingAction.error:
        return [`s.err = eventError(${loop.data}, ${property})`, 'return false'];
      case StreamingAction.break:
        return ['return s.stop()'];
      case StreamingAction.continue:
        return ['continue'];
    }
  }
}
