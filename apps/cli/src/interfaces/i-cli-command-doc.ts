import type { ICliArgumentDoc } from './i-cli-argument-doc.js';
import type { ICliOptionDoc } from './i-cli-option-doc.js';

/**
 * One documented `stainlex` command, read from the commander program the CLI builds.
 */
export interface ICliCommandDoc {
  /** The full command path, space-joined and without the program name, for example `monitor import runscope`. */
  path: string;
  /** The command's one-sentence description. */
  description: string;
  /** The command's positional arguments, in order. */
  arguments: readonly ICliArgumentDoc[];
  /** The command's own options, in registration order, without the global flags and `--help`. */
  options: readonly ICliOptionDoc[];
  /** The full paths of its direct subcommands, in registration order. */
  subcommands: readonly string[];
}
