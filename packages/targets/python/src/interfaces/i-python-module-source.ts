import type { IPythonModuleBody } from './i-python-module-body.js';

/**
 * What a `types/` module is assembled from: its body and where it goes.
 */
export interface IPythonModuleSource extends IPythonModuleBody {
  /** The module's dotted path from the package root, as segments. */
  modulePath: readonly string[];
  /** Whether the module starts with `from __future__ import annotations`. */
  hasFutureAnnotations: boolean;
}
