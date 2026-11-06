import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { StreamingSlot } from '../enums/streaming-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { ClientBaseTemplateService } from './client-base-template.service.js';

/** The runtime file the streaming template ships as, whose loops hold the `StreamingSlot`s. */
const streamingTemplatePath = 'src/core/streaming.ts';

/** The indentation of the template's loop bodies, where every handler line starts. */
const handlerIndent = ' '.repeat(8);

/**
 * The fallthrough `yield` each slot holds when the SDK configures no `on_event` handler (M2-Q41):
 * the `parseEventItem` arguments of each loop, the event's data and headers or the line's. Each fill
 * is byte-identical to the template's stand-in, so the default fill only removes the markers. Task
 * 73 renders the configured handlers in their place.
 */
const fallthroughYields: ReadonlyArray<IClientBaseSlotFill<StreamingSlot>> = [
  { slot: StreamingSlot.sseEventHandlers, itemArguments: 'sse.data, response.headers' },
  { slot: StreamingSlot.jsonlLineHandlers, itemArguments: 'line, undefined' },
].map(({ slot, itemArguments }) => ({
  slot,
  code: `${handlerIndent}yield parseEventItem<Item>(${itemArguments});`,
}));

/**
 * Fills the streaming template, `runtime/src/core/streaming.ts`, with the SDK's event handlers
 * (M2-Q23; ruling 21-a), so no SDK ships its slot markers.
 *
 * @remarks
 * Every SDK gets the default for now: one fallthrough `yield` per slot (M2-Q41). Task 73 renders
 * the configured `on_event` handlers in their place. Unconfirmed name.
 */
export class StreamingHandlerFillService implements IClientBaseSlotWriter<StreamingSlot> {
  /**
   * @param clientBaseTemplateService - fills a template's slots from its own slot set.
   */
  constructor(private readonly clientBaseTemplateService: ClientBaseTemplateService) {}

  /**
   * Lists the code of each streaming slot.
   *
   * @param _model - the SDK model; not read until task 73 renders its handlers.
   * @returns one fallthrough `yield` per `StreamingSlot`.
   */
  listSlotFills(_model: ISdkModel): ReadonlyArray<IClientBaseSlotFill<StreamingSlot>> {
    return fallthroughYields;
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
}
