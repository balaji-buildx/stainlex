import type { YAMLMap } from 'yaml';

/**
 * One spec operation a config method binds (task 641's adoption spec patches).
 */
export interface IBoundOperation {
  /** The spec operation. */
  operation: YAMLMap;
  /** The config resource whose method binds it. */
  resource: YAMLMap;
  /** The operation's path, such as `/health`. */
  path: string;
}
