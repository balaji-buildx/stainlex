import type { ITypeScriptImport } from './i-typescript-import.js';

/** One WebSocket class to write: its file, its name and how it opens a socket. */
export interface IWebSocketClassFile {
  /** The file's path. */
  path: string;
  /** The class name. */
  className: string;
  /** What the class's doc comment says about where it runs. */
  runtimeNote: string;
  /** The imports of the runtime's socket opener, and of `ws` for the Node class. */
  socketImports: readonly ITypeScriptImport[];
  /** The `openSocket` override's parameter list. */
  openSocketParameters: string;
  /** The `openSocket` override's return statement. */
  openSocketReturn: string;
}
