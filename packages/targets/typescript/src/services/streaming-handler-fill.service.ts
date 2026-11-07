import {
  type ISdkModel,
  type IStreamingHandlerModel,
  StreamingAction,
  StreamingMatch,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { StreamingSlot } from '../enums/streaming-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { IStreamingLoop } from '../interfaces/i-streaming-loop.js';
import type { ClientBaseTemplateService } from './client-base-template.service.js';
import type { LiteralTypeService } from './literal-type.service.js';

/** The runtime file the streaming template ships as, whose loops hold the `StreamingSlot`s. */
const streamingTemplatePath = 'src/core/streaming.ts';

/** The indentation of the template's loop bodies, where every handler line starts. */
const handlerIndent = ' '.repeat(8);

/** What an `if` adds to the indentation of the lines it holds. */
const blockIndent = ' '.repeat(2);

/**
 * What each loop of the template names (core/streaming.ts's handler vocabulary): the event of an
 * SSE stream, with its headers, or the line of a JSON Lines one, which has none (task 72).
 */
const loops: readonly IStreamingLoop[] = [
  {
    slot: StreamingSlot.sseEventHandlers,
    data: 'sse.data',
    headers: 'response.headers',
    iterator: 'events',
    eventName: 'sse.event',
  },
  {
    slot: StreamingSlot.jsonlLineHandlers,
    data: 'line',
    headers: 'undefined',
    iterator: 'lines',
    eventName: null,
  },
];

/**
 * Fills the streaming template, `runtime/src/core/streaming.ts`, with the SDK's event handlers
 * (M2-Q23; ruling 21-a), so no SDK ships its slot markers.
 *
 * @remarks
 * Each `streaming.on_event` handler is an `if` in declared order, so the first match wins (F14
 * contract 2): an `event_type` list is an `||` chain of `sse.event === '<type>'`, `null` being
 * `sse.event === null`; `data_starts_with` is `startsWith` on the data. A fallthrough handler matches
 * anything, so it is written bare, and nothing after it is written, since nothing after it can be
 * reached. The JSON Lines loop takes only `data_starts_with` and fallthrough handlers, as a line has
 * no event name (M2-Q41). Each action is written in the template's vocabulary (task 72):
 * - `yield`: `yield parseEventItem<Item>(data, headers[, errorProperty]);`, then `continue;` inside an
 *   `if`;
 * - `done`: `await readToEnd(<iterator>); return;`, which drains the body (F14 contract 3);
 * - `error`: `throw makeEventError(data, headers[, errorProperty]);`
 * - `break`: `controller.abort(); return;`, which closes without draining;
 * - `continue`: `continue;`
 *
 * The SDK model gives one fallthrough `yield` when no `on_event` is configured, which writes the
 * template's stand-in byte for byte. Unconfirmed name.
 */
export class StreamingHandlerFillService implements IClientBaseSlotWriter<StreamingSlot> {
  /**
   * @param clientBaseTemplateService - fills a template's slots from its own slot set.
   * @param literalTypeService - writes each configured event type, prefix and error property as a
   *   string literal.
   */
  constructor(
    private readonly clientBaseTemplateService: ClientBaseTemplateService,
    private readonly literalTypeService: LiteralTypeService,
  ) {}

  /**
   * Lists the code of each streaming slot.
   *
   * @param model - the SDK model, whose `streamingHandlers` are written, in declared order.
   * @returns one fill per `StreamingSlot`, in the slot set's order; empty code when no handler
   *   applies to the loop, so every event is skipped.
   */
  listSlotFills(model: ISdkModel): ReadonlyArray<IClientBaseSlotFill<StreamingSlot>> {
    return loops.map((loop) => ({
      slot: loop.slot,
      code: this.renderHandlers(model.streamingHandlers, loop).join('\n'),
    }));
  }

  /**
   * Fills the streaming template among the SDK's runtime files.
   *
   * @param model - the SDK model the handlers come from.
   * @param runtimeFiles - the runtime files, renamed for the SDK.
   * @returns the runtime files, `src/core/streaming.ts` filled and the rest as given.
   * @throws {ClientBaseSlotException} when the template's markers and `StreamingSlot` differ.
   */
  fillStreamingTemplate(model: ISdkModel, runtimeFiles: readonly IOutputFile[]): IOutputFile[] {
    const fills = this.listSlotFills(model);
    return runtimeFiles.map((file) =>
      file.path === streamingTemplatePath
        ? {
            ...file,
            content: this.clientBaseTemplateService.fillTemplate(
              file.content,
              Object.values(StreamingSlot),
              fills,
            ),
          }
        : file,
    );
  }

  /**
   * Writes the handlers one loop applies, up to and including the first fallthrough handler.
   *
   * @param handlers - every handler, in declared order.
   * @param loop - the loop: what it names, and whether its items have an event name.
   * @returns the lines, indented for the loop body.
   */
  private renderHandlers(
    handlers: readonly IStreamingHandlerModel[],
    loop: IStreamingLoop,
  ): string[] {
    const applied = handlers.filter(
      ({ match }) => match !== StreamingMatch.event || loop.eventName !== null,
    );
    const fallthroughIndex = applied.findIndex(({ match }) => match === StreamingMatch.fallthrough);
    const reached = fallthroughIndex === -1 ? applied : applied.slice(0, fallthroughIndex + 1);
    return reached.flatMap((handler) => {
      const condition = this.renderCondition(handler, loop);
      if (condition === null) {
        return this.renderAction(handler, loop, false).map((line) => `${handlerIndent}${line}`);
      }
      return [
        `${handlerIndent}if (${condition}) {`,
        ...this.renderAction(handler, loop, true).map(
          (line) => `${handlerIndent}${blockIndent}${line}`,
        ),
        `${handlerIndent}}`,
      ];
    });
  }

  /**
   * Writes what a handler matches, or `null` for a fallthrough handler, which matches anything.
   *
   * @param handler - the handler.
   * @param loop - the loop, which names the event's name and data.
   * @returns the condition as TypeScript.
   */
  private renderCondition(handler: IStreamingHandlerModel, loop: IStreamingLoop): string | null {
    switch (handler.match) {
      case StreamingMatch.event:
        return handler.eventTypes
          .map(
            (eventType) =>
              `${loop.eventName ?? ''} === ${eventType === null ? 'null' : this.literalTypeService.renderLiteral(eventType)}`,
          )
          .join(' || ');
      case StreamingMatch.data:
        return `${loop.data}.startsWith(${this.literalTypeService.renderLiteral(handler.dataStartsWith ?? '')})`;
      case StreamingMatch.fallthrough:
        return null;
    }
  }

  /**
   * Writes a handler's action in the template's vocabulary.
   *
   * @param handler - the handler, with its action and `error_property`.
   * @param loop - the loop, which names the data, headers and iterator.
   * @param isConditional - whether the action sits in an `if`, after which a `yield` must leave the
   *   loop body for the next event.
   * @returns the statements, unindented.
   */
  private renderAction(
    { action, errorProperty }: IStreamingHandlerModel,
    loop: IStreamingLoop,
    isConditional: boolean,
  ): string[] {
    const itemArguments = [
      loop.data,
      loop.headers,
      ...(errorProperty === null ? [] : [this.literalTypeService.renderLiteral(errorProperty)]),
    ].join(', ');
    switch (action) {
      case StreamingAction.yield:
        return [
          `yield parseEventItem<Item>(${itemArguments});`,
          ...(isConditional ? ['continue;'] : []),
        ];
      case StreamingAction.done:
        return [`await readToEnd(${loop.iterator});`, 'return;'];
      case StreamingAction.error:
        return [`throw makeEventError(${itemArguments});`];
      case StreamingAction.break:
        return ['controller.abort();', 'return;'];
      case StreamingAction.continue:
        return ['continue;'];
    }
  }
}
