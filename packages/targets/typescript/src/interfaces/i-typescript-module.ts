import type { PrettierFormatter } from '../services/prettier.formatter.js';
import type { TypeScriptNamingService } from '../services/typescript-naming.service.js';
import type { TypeScriptWriter } from '../services/typescript.writer.js';

/**
 * The services the target-typescript package wires up, handed to the composition root.
 */
export interface ITypescriptModule {
  /** The `typescript` target writer, to register with the target writer registry. */
  typeScriptWriter: TypeScriptWriter;
  /** The formatter the writer uses, for anything else that writes files in the SDK's layout. */
  prettierFormatter: PrettierFormatter;
  /**
   * The naming service the writer cases names with, for the README, which must case them the same
   * way.
   */
  typeScriptNamingService: TypeScriptNamingService;
}
