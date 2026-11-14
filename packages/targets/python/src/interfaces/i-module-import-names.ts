/** The names a module is imported for, under the module's written path. */
export interface IModuleImportNames {
  /** The module, as written in the import statement. */
  module: string;
  /** The imported names, each once, in first-use order. */
  names: string[];
}
