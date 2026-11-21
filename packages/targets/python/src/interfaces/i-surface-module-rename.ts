/**
 * A module stainlex writes under another name than the pinned SDK does, because of a writer gap a
 * later task owns (test support, M5 task 475), so the module-name check names the gap rather than
 * hiding it.
 */
export interface ISurfaceModuleRename {
  /** The pinned SDK's module, below `src/<pkg>/`, such as `types/ilgs/v1/id_number.py`. */
  readonly pinned: string;
  /** The module stainlex writes in its place, below `src/<pkg>/`. */
  readonly written: string;
}
