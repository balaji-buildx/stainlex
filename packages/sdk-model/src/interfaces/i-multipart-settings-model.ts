import type { ArrayFormat } from '../enums/array-format.enum.js';

/**
 * How the SDK encodes its `multipart/form-data` bodies, from `multipart_settings` with the
 * TypeScript default filled in (F15 contracts 3 and 4, M2-Q21, M2-Q44).
 *
 * @remarks
 * `IMultipartSettingsModel` is an unconfirmed name (M2b task 67).
 */
export interface IMultipartSettingsModel {
  /**
   * How an array is written into a multipart body: `multipart_settings.array_format`, else
   * `brackets`, TypeScript's documented default (F15 contract 4).
   */
  arrayFormat: ArrayFormat;
}
