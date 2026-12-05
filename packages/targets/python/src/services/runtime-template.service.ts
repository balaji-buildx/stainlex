import type { IStreamingHandlerModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { jsonLinesLoopDialect } from '../constants/streaming-loop-dialects.constant.js';
import { RuntimeTemplateSlotFault } from '../enums/runtime-template-slot-fault.enum.js';
import { RuntimeTemplateSlot } from '../enums/runtime-template-slot.enum.js';
import { RuntimeTemplateSlotException } from '../exceptions/runtime-template-slot.exception.js';
import type { IRuntimeSlotFill } from '../interfaces/i-runtime-slot-fill.js';
import type { StreamingHandlerRenderService } from './streaming-handler-render.service.js';

/**
 * A block slot: the start-marker line `# @stainlex-slot <name>` with its indentation, the stand-in
 * lines, and the first end-marker line `# @stainlex-slot-end` with its newline.
 */
const blockSitePattern =
  /^([ \t]*)# @stainlex-slot (\S+)[ \t]*\n([\s\S]*?)^[ \t]*# @stainlex-slot-end[ \t]*\n/gm;

/** Any marker text: left in a template once its block sites are taken out, it was not read as one. */
const leftoverMarkerPattern = /@stainlex-slot(?:-end)?(?: (\S+))?/;

/** The template file names whose slots are filled, and the slots each must hold. */
const slotsByFileName: ReadonlyMap<string, readonly RuntimeTemplateSlot[]> = new Map([
  [
    '_streaming.py',
    [RuntimeTemplateSlot.sseEventHandlers, RuntimeTemplateSlot.asyncSseEventHandlers],
  ],
  ['_response.py', [RuntimeTemplateSlot.jsonlDecoderImport, RuntimeTemplateSlot.jsonlDecoderParse]],
  ['jsonl.py', [RuntimeTemplateSlot.jsonlLineHandlers, RuntimeTemplateSlot.asyncJsonlLineHandlers]],
  ['_types.py', [RuntimeTemplateSlot.requestSecurityOption]],
  ['_models.py', [RuntimeTemplateSlot.requestSecurityOption]],
  ['_base_client.py', [RuntimeTemplateSlot.requestSecurityOption]],
]);

/**
 * Fills the slots of the bannerless Python runtime templates from the SDK model, so no SDK ships a
 * marker:
 * - `_streaming.py`: the `streaming.on_event` handlers in both event loops, written by
 *   `StreamingHandlerRenderService` (F14);
 * - `_decoders/jsonl.py`: the same handlers in both line loops, the ones a line can match
 *   (F14 contract 6, ruling ON-62);
 * - `_response.py`: the JSON Lines import and branch, kept only when a JSON Lines method is written,
 *   since only then does `_decoders/jsonl.py` ship (A's shape, `A _response.py:33,142-161@40155da`).
 *   Without one, the file is I and O's (`O _response.py@b90fe1f`);
 * - `_types.py`, `_models.py` and `_base_client.py`: the per-request `security` option
 *   (`RequestOptions.security`, `FinalRequestOptions.security`, `make_request_options(security=...)`),
 *   kept only with per-endpoint security, which passes it (`ClientSecurityService`). P alone has it
 *   (`P _types.py:128@5e36cd3`); L, O, I, A, H and lithic have none, so without per-endpoint security
 *   the files are theirs (M7 parity round 3).
 *
 * @remarks
 * The markers are read from the template before any fill is inserted, and the output is assembled
 * from the template's own text and the fills, so a user's text in a fill is never read as a marker.
 * A marker that names no slot of its file, a slot with no marker, or a marker not read as a block is a
 * `RuntimeTemplateSlotException`. Unconfirmed name.
 */
export class RuntimeTemplateService {
  /**
   * @param streamingHandlerRenderService - writes the event loops' handlers.
   */
  constructor(private readonly streamingHandlerRenderService: StreamingHandlerRenderService) {}

  /**
   * Fills every slotted template.
   *
   * @param templates - the bannerless templates, with their markers.
   * @param handlers - the SDK-wide `streaming.on_event` handlers, in declared order.
   * @param isJsonLinesWritten - whether a JSON Lines method is written.
   * @param isRequestSecurityWritten - whether the client selects security per endpoint.
   * @returns the templates filled, in the order given.
   * @throws {RuntimeTemplateSlotException} when a template's markers and its slots differ.
   */
  fillTemplates(
    templates: readonly IOutputFile[],
    handlers: readonly IStreamingHandlerModel[],
    isJsonLinesWritten: boolean,
    isRequestSecurityWritten: boolean,
  ): IOutputFile[] {
    const fills = this.listFills(handlers, isJsonLinesWritten, isRequestSecurityWritten);
    return templates.map((file) => {
      const fileName = file.path.slice(file.path.lastIndexOf('/') + 1);
      const slots = slotsByFileName.get(fileName) ?? [];
      return {
        path: file.path,
        content: this.fillTemplate(
          file.content,
          fills.filter(({ slot }) => slots.includes(slot)),
        ),
      };
    });
  }

  /**
   * Lists the fill of every slot.
   *
   * @param handlers - the `on_event` handlers.
   * @param isJsonLinesWritten - whether the JSON Lines blocks are kept.
   * @param isRequestSecurityWritten - whether the `security` option's blocks are kept.
   * @returns one fill per `RuntimeTemplateSlot`.
   */
  private listFills(
    handlers: readonly IStreamingHandlerModel[],
    isJsonLinesWritten: boolean,
    isRequestSecurityWritten: boolean,
  ): IRuntimeSlotFill[] {
    const jsonLinesLines = isJsonLinesWritten ? null : [];
    return [
      {
        slot: RuntimeTemplateSlot.sseEventHandlers,
        lines: this.streamingHandlerRenderService.renderHandlers(handlers, false),
      },
      {
        slot: RuntimeTemplateSlot.asyncSseEventHandlers,
        lines: this.streamingHandlerRenderService.renderHandlers(handlers, true),
      },
      {
        slot: RuntimeTemplateSlot.jsonlLineHandlers,
        lines: this.streamingHandlerRenderService.renderHandlers(
          handlers,
          false,
          jsonLinesLoopDialect,
        ),
      },
      {
        slot: RuntimeTemplateSlot.asyncJsonlLineHandlers,
        lines: this.streamingHandlerRenderService.renderHandlers(
          handlers,
          true,
          jsonLinesLoopDialect,
        ),
      },
      { slot: RuntimeTemplateSlot.jsonlDecoderImport, lines: jsonLinesLines },
      { slot: RuntimeTemplateSlot.jsonlDecoderParse, lines: jsonLinesLines },
      {
        slot: RuntimeTemplateSlot.requestSecurityOption,
        lines: isRequestSecurityWritten ? null : [],
      },
    ];
  }

  /**
   * Replaces each block site of one template with its fill, indented as its marker is.
   *
   * @param template - the template's text.
   * @param fills - the fills of exactly the slots this template holds.
   * @returns the filled text.
   * @throws {RuntimeTemplateSlotException} on an unknown, missing or leftover marker.
   */
  private fillTemplate(template: string, fills: readonly IRuntimeSlotFill[]): string {
    const seen = new Set<string>();
    const fillsBySlot = new Map<string, IRuntimeSlotFill>(fills.map((fill) => [fill.slot, fill]));
    const filled = template.replace(
      blockSitePattern,
      (_site: string, indent: string, slot: string, standIn: string) => {
        const fill = fillsBySlot.get(slot);
        if (fill === undefined) {
          throw new RuntimeTemplateSlotException(slot, RuntimeTemplateSlotFault.unknown);
        }
        seen.add(slot);
        return fill.lines === null
          ? standIn
          : fill.lines.map((line) => `${indent}${line}\n`).join('');
      },
    );
    const unmarked = fills.find(({ slot }) => !seen.has(slot));
    if (unmarked !== undefined) {
      throw new RuntimeTemplateSlotException(unmarked.slot, RuntimeTemplateSlotFault.missing);
    }
    // Read in the template with its sites taken out, so a marker in a user's fill is never seen.
    const leftover = leftoverMarkerPattern.exec(template.replace(blockSitePattern, ''));
    if (leftover !== null) {
      throw new RuntimeTemplateSlotException(
        leftover[1] ?? leftover[0],
        RuntimeTemplateSlotFault.leftover,
      );
    }
    return filled;
  }
}
