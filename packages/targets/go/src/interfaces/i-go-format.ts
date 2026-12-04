import type { GoSurface } from '../enums/go-surface.enum.js';

/**
 * How Go writes a primitive with one `format`: its Go type, whether its field keeps the format in a
 * `format:"…"` tag, and the surfaces a pin shows it on.
 */
export interface IGoFormat {
  /** The Go type, for example `time.Time` for a `date-time` string. */
  goType: string;
  /** Whether a field keeps a `format:"…"` tag after its `json` (or `query`) and `api` tags. */
  isTagged: boolean;
  /**
   * The surfaces whose fields a pin shows typed by it. Empty for a format whose type another rule
   * writes (a multipart file's `binary`), which keeps only its tag here.
   */
  surfaces: readonly GoSurface[];
}
