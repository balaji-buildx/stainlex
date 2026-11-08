import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { UploadsSlot } from '../enums/uploads-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { ClientBaseTemplateService } from './client-base-template.service.js';

/** The runtime file the uploads template ships as, whose `multipartArrayFormat` is its one slot. */
const uploadsTemplatePath = 'src/internal/uploads.ts';

/**
 * Fills the uploads template, `runtime/src/internal/uploads.ts`, with the SDK's multipart array
 * format (F15 contracts 3 and 4, M2-Q21; ruling 21-a), so no SDK ships its slot marker.
 *
 * @remarks
 * The value is the SDK model's `multipartSettings.arrayFormat`: the configured
 * `multipart_settings.array_format`, else `brackets` (M2-Q44), which is the template's stand-in, so a
 * default config only removes the marker. Unconfirmed name.
 */
export class MultipartFormatFillService implements IClientBaseSlotWriter<UploadsSlot> {
  /**
   * @param clientBaseTemplateService - fills a template's slots from its own slot set.
   */
  constructor(private readonly clientBaseTemplateService: ClientBaseTemplateService) {}

  /**
   * Lists the code of each uploads slot.
   *
   * @param model - the SDK model, whose `multipartSettings.arrayFormat` is written.
   * @returns the multipart array format as a string literal, for example `'brackets'`.
   */
  listSlotFills(model: ISdkModel): ReadonlyArray<IClientBaseSlotFill<UploadsSlot>> {
    return [
      {
        slot: UploadsSlot.multipartArrayFormat,
        code: `'${model.multipartSettings.arrayFormat}'`,
      },
    ];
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
