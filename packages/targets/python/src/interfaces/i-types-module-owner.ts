import type { IShapeSubject } from './i-shape-subject.js';

/**
 * A subject the Python writer writes `types/` modules for, with those modules: a declared model (its
 * model module and params twin) or a method (its params module and response alias).
 */
export interface ITypesModuleOwner {
  /** The model or method, as a refusal names it. */
  subject: IShapeSubject;
  /** Its modules, each as segments from the package root, such as `types`, `accounts`, `card`. */
  modulePaths: ReadonlyArray<readonly string[]>;
}
