import type { IJsonObject } from '@stainlex/config';

/**
 * One Swagger 2 response and where it sits before and after the upgrade.
 */
export interface ISwagger2ResponseSite {
  /** The response object, or `null` when the entry is not an object. */
  response: IJsonObject | null;
  /** The response's pointer in the upgraded document, as segments. */
  outputSegments: readonly string[];
  /** The response's pointer in the Swagger document, as segments. */
  sourceSegments: readonly string[];
}
