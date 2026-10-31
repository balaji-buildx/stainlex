import type { IConfigLocation } from '@stainlex/diagnostics';

/**
 * The config entry that wrote a subtree of the spec: every pointer under `pointerPrefix` was
 * written by the transform at `location` (F5).
 *
 * @remarks
 * The config twin of {@link IPointerOrigin}: the longest prefix that contains a pointer wins, so
 * a later entry that writes inside an earlier one's subtree is the one a finding names.
 */
export interface IConfigOrigin {
  /** The RFC 6901 pointer, in the transformed document, of the written subtree's root. */
  pointerPrefix: string;
  /** The transform entry, at its key path `openapi.transforms[<i>]`. */
  location: IConfigLocation;
}
