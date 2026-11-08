/**
 * The named slots of the uploads template, `runtime/src/internal/uploads.ts`: its own slot set, apart
 * from `ClientBaseSlot` (ruling 21-a). Filled by `MultipartFormatFillService`. Unconfirmed name.
 */
export enum UploadsSlot {
  /**
   * Value: `multipartArrayFormat`, how a multipart body writes an array: the SDK's
   * `multipart_settings.array_format`, else `brackets` (F15 contracts 3 and 4, M2-Q21). The stand-in
   * is `'brackets'`.
   */
  multipartArrayFormat = 'multipartArrayFormat',
}
