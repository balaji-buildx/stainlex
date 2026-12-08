/**
 * One module of the SDK's `types/` package, written but not yet formatted or given its header.
 */
export interface IPythonTypeModule {
  /** The module's dotted path from the package root, as segments: `['types', 'shared', 'references']`. */
  modulePath: readonly string[];
  /** The one name `types/__init__.py` (or `types/shared/__init__.py`) re-exports from it. */
  exportedName: string;
  /** The module's source, unformatted and without its header. */
  content: string;
}
