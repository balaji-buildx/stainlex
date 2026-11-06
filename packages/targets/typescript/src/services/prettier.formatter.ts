import { fileURLToPath } from 'node:url';

import {
  type IFormatter,
  type IOutputFile,
  OutputWriteFailedException,
} from '@stainlex/writer-kit';
import { format, type Options, resolveConfig } from 'prettier';

/**
 * The runtime's `.prettierrc.json`, which is lithic-node v0.143.0's, so generated files and runtime
 * files are laid out the way a Stainless SDK lays them out.
 */
const defaultConfigPath = fileURLToPath(new URL('../../runtime/.prettierrc.json', import.meta.url));

/**
 * Formats generated TypeScript in-process with Prettier 3, at the version pinned in this package's
 * `package.json`: the formatter Stainless's own TypeScript SDKs use (F21, D24).
 *
 * @remarks
 * The parser is chosen from the file's path, so the same formatter serves any file type Prettier
 * knows. Line endings are always LF, whatever the platform, so output is byte-identical everywhere
 * (P3). The configuration is read once, on first use.
 *
 * Prettier prints recursively, so a file nested deep enough exhausts the call stack. The unwritable
 * shape finder refuses such types first (`typeNestingLimit`); should one still get through, the
 * failure is an `OutputWriteFailedException` naming the file rather than an internal error. Any
 * other failure means stainlex wrote invalid code, which is its own fault, and is let through.
 */
export class PrettierFormatter implements IFormatter {
  private config: Promise<Options | null> | null = null;

  /**
   * @param configPath - the Prettier configuration file; the runtime's `.prettierrc.json` by default.
   */
  constructor(private readonly configPath: string = defaultConfigPath) {}

  /**
   * Formats one file.
   *
   * @param file - the file to format; its path selects the parser.
   * @returns the same path with formatted content.
   * @throws OutputWriteFailedException when the file is nested too deep for Prettier's call stack.
   */
  async format(file: IOutputFile): Promise<IOutputFile> {
    this.config ??= resolveConfig(this.configPath, {
      config: this.configPath,
      editorconfig: false,
    });
    const config = await this.config;
    try {
      const content = await format(file.content, {
        ...config,
        filepath: file.path,
        endOfLine: 'lf',
      });
      return { path: file.path, content };
    } catch (error) {
      if (!(error instanceof RangeError)) {
        throw error;
      }
      throw new OutputWriteFailedException(
        file.path,
        `the formatter ran out of stack on its nested types (${error.message})`,
      );
    }
  }
}
