import type { PrettierFormatter } from '../services/prettier.formatter.js';
import type { TypeScriptWriter } from '../services/typescript.writer.js';

/**
 * The services the target-typescript package wires up, handed to the composition root.
 */
export interface ITypescriptModule {
  /** The `typescript` target writer, to register with the target writer registry. */
  typeScriptWriter: TypeScriptWriter;
  /** The formatter the writer uses, for anything else that writes files in the SDK's layout. */
  prettierFormatter: PrettierFormatter;
}
