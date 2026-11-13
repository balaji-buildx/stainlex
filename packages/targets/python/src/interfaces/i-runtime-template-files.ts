import type { IOutputFile } from '@stainlex/writer-kit';

/** The Python runtime templates, read with the client's and the package's names filled in. */
export interface IRuntimeTemplateFiles {
  /** The templates that carry the generated-file banner, as their observed files do. */
  bannered: IOutputFile[];
  /**
   * The bannerless templates, runtime core whose code varies per SDK through its slots
   * (`_response.py`, `_streaming.py`). They still hold their slot markers.
   */
  slotted: IOutputFile[];
}
