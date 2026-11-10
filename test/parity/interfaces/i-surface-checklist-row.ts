import type { SurfaceChecklistItem } from '../enums/surface-checklist-item.enum.js';

/** One row of the structural checklist, as the generated SDK meets it against the reference. */
export interface ISurfaceChecklistRow {
  /** Which row. */
  item: SurfaceChecklistItem;
  /** Whether the generated SDK meets it wherever the reference does. */
  holds: boolean;
  /** What was checked, and each shortfall by name. */
  detail: string;
}
