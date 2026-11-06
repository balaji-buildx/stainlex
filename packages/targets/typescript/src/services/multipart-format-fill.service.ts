import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { UploadsSlot } from '../enums/uploads-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { ClientBaseTemplateService } from './client-base-template.service.js';

/** The runtime file the uploads template ships as, whose `multipartArrayFormat` is its one slot. */
const uploadsTemplatePath = 'src/internal/uploads.ts';

/**
 * The array format every SDK writes multipart bodies with until the SDK model carries
 * `multipart_settings` (task 67): `brackets`, TypeScript's documented default (F15 contract 4) and
 * the template's stand-in, so this fill only removes the marker.
 */
const defaultMultipartFills: ReadonlyArray<IClientBaseSlotFill<UploadsSlot>> = [
  { slot: UploadsSlot.multipartArrayFormat, code: "'brackets'" },
];

/**
 * Fills the uploads template, `runtime/src/internal/uploads.ts`, with the SDK's multipart array
 * format (F15 contracts 3 and 4, M2-Q21; ruling 21-a), so no SDK ships its slot marker.
 *
 * @remarks
 * Every SDK gets `brackets` for now. Once task 67's `ISdkModel.multipartSettings` is merged, the fill
 * becomes `model.multipartSettings.arrayFormat`, which already defaults to `brackets` (M2-Q44).
 * Unconfirmed name.
 */
export class MultipartFormatFillService implements IClientBaseSlotWriter<UploadsSlot> {
  /**
   * @param clientBaseTemplateService - fills a template's slots from its own slot set.
   */
  constructor(private readonly clientBaseTemplateService: ClientBaseTemplateService) {}

  /**
   * Lists the code of each uploads slot.
   *
   * @param _model - the SDK model; not read until it carries `multipartSettings` (task 67).
   * @returns the multipart array format, `'brackets'`.
   */
  listSlotFills(_model: ISdkModel): ReadonlyArray<IClientBaseSlotFill<UploadsSlot>> {
    return defaultMultipartFills;
  }

  /**
   * Fills the uploads template among the SDK's runtime files.
   *
   * @param model - the SDK model the multipart array format comes from.
   * @param runtimeFiles - the runtime files, renamed for the SDK.
   * @returns the runtime files, `src/internal/uploads.ts` filled and the rest as given.
   * @throws {ClientBaseSlotException} when the template's markers and `UploadsSlot` differ.
   */
  fillUploadsTemplate(model: ISdkModel, runtimeFiles: readonly IOutputFile[]): IOutputFile[] {
    const fills = this.listSlotFills(model);
    return runtimeFiles.map((file) =>
      file.path === uploadsTemplatePath
        ? {
            ...file,
            content: this.clientBaseTemplateService.fillTemplate(
              file.content,
              Object.values(UploadsSlot),
              fills,
            ),
          }
        : file,
    );
  }
}
