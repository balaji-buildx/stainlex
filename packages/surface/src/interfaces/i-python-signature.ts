import type { IPythonParameter } from './i-python-parameter.js';

/** One Python signature read back from its type text, as the reader's `ast.unparse` writes it. */
export interface IPythonSignature {
  /** Whether the text starts with `async`, so a caller must await the result. */
  isAsync: boolean;
  /** The parameters in declaration order, the `/` and `*` markers left out. */
  parameters: IPythonParameter[];
  /** The return type text; empty for an overload's implementation, which the reader writes bare. */
  returnTypeText: string;
}
