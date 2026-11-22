/**
 * One name a generated Python module imports.
 */
export interface IPythonImport {
  /**
   * The module the name comes from: a library module (`typing`, `pydantic`), or, when
   * {@link isPackageModule} is set, a module of the SDK package as a dotted path from the package
   * root (`_models`, `types.shared.references`), which the module importing it writes relatively.
   * Empty for a whole library module, `import <name>` (`import datetime`,
   * `O types/schedule_for_stop_retrieve_params.py:5@b90fe1f`).
   */
  module: string;
  /** What is imported, as the `import` clause writes it: `List`, or `Field as FieldInfo`. */
  name: string;
  /** Whether {@link module} is a module of the SDK package rather than a library. */
  isPackageModule: boolean;
}
