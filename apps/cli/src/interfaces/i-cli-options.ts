import type { FailOnThreshold } from '@stainlex/diagnostics';

import type { OutputFormat } from '../enums/output-format.enum.js';

/**
 * The global flags, as commander parses them (F42).
 */
export interface ICliOptions {
  /** Every `--spec` given, in order. Empty when none was. */
  spec: string[];
  /** The `--config` path, when given. */
  config?: string;
  /** `--format`; commander has already checked it is one of the choices. */
  format: OutputFormat;
  /** `--fail-on`; commander has already checked it is one of the choices (ruling G5). */
  failOn: FailOnThreshold;
  /** `--debug`: print the stack trace of an internal fault. */
  debug: boolean;
}
