import type { IPythonAnnotation } from './i-python-annotation.js';

/** What opens a generated class: its `class` line and its docstring. */
export interface IPythonClassHeader {
  /** The class name. */
  name: string;
  /** What the class extends, such as `BaseModel` (`PythonClassService.toDefaultBase`). */
  base: IPythonAnnotation;
  /** The class docstring's text: the model's or inline object's description, or `null` for none. */
  description: string | null;
}
