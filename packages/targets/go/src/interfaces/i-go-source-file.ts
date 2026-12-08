/**
 * One Go file for the renderer to lay out: its package, its imports and its top-level declarations.
 */
export interface IGoSourceFile {
  /** The package clause's name, for example `sdk`. */
  packageName: string;
  /** The imported paths, each once; the renderer groups and sorts them. */
  imports: readonly string[];
  /** The declarations in file order, each already rendered, such as a struct or a value block. */
  declarations: readonly string[];
}
