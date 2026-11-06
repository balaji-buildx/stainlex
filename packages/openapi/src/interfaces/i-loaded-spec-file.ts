import type { JsonValue } from '@stainlex/config';

import type { IPointerPositionIndex } from './i-pointer-position-index.js';

/**
 * A spec file the bundler has read and parsed, kept so a second reference to it reads nothing.
 */
export interface ILoadedSpecFile {
  /** The file's identity: its real path, lower-cased on Windows, so two spellings are one file. */
  key: string;
  /**
   * The path it was read from, which relative references in it resolve against. For a remote
   * document, the URL it was finally served from after any redirects.
   */
  path: string;
  /**
   * The same path with `/` separators, as every location names it. For a remote document, the URL
   * that was asked for.
   */
  file: string;
  /** The parsed file as plain JSON data, narrowed when it was parsed. */
  data: JsonValue;
  /** The position of every node in the file. */
  positions: IPointerPositionIndex;
  /** Each mapping's keys in source order, by the mapping's pointer. */
  keyOrder: ReadonlyMap<string, readonly string[]>;
}
