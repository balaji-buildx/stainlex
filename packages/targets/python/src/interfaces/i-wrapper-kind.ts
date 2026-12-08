import type { IPythonImport } from './i-python-import.js';
import type { IResourceClassNames } from './i-resource-class-names.js';

/**
 * One of a resource's four wrapper classes: which class it is, which resource class it wraps, and
 * what it assigns a method through. Unconfirmed name.
 */
export interface IWrapperKind {
  /** The wrapper class's name, in the resource's class names. */
  classKey: keyof IResourceClassNames;
  /** The resource class it wraps, in the resource's class names. */
  resourceKey: keyof IResourceClassNames;
  /** What it assigns a method through. */
  wrapper: IPythonImport;
  /** What it assigns a method with a binary response through. */
  customWrapper: IPythonImport;
  /** The concrete response class a binary response is read as. */
  binaryClass: IPythonImport;
}
