import type { ISdkModel } from '@stainlex/sdk-model';

import { readmeUnitDirectory } from '../constants/readme-check.constant.js';
import { closingFence, typeScriptFence } from '../constants/readme-fence.constant.js';
import type { IReadmeBlockUnit } from '../interfaces/i-readme-block-unit.js';
import type { IReadmeBlock } from '../interfaces/i-readme-block.js';
import type { TypeScriptPackageFilesService } from './typescript-package-files.service.js';

/** A Markdown heading of any level: its text is the first group. */
const headingPattern = /^#{1,6} (.+)$/;

/** The line that ends each unit, so it is a module: its names stay its own and `await` is allowed. */
const moduleMarker = 'export {};';

/**
 * Turns a generated README's TypeScript blocks into compile units, one per block, so each block is
 * type-checked against the SDK on its own and a failure names the block that caused it (F34,
 * Gate TS-6, OD-61).
 *
 * @remarks
 * - It reads the README text the SDK ships, so it checks exactly what a reader copies, not a
 *   second rendering of it.
 * - README blocks are snippets: most use `client` without creating it, and only the usage block
 *   imports the package. Each unit therefore starts with a preamble written in one place: the
 *   package's default import when the block does not import the client's class itself (a block
 *   that imports only a helper still gets it), and
 *   `declare const <client>: <Class>;` when the block does not create the client itself.
 */
export class ReadmeBlockUnitService {
  /**
   * @param typeScriptPackageFilesService - reads the package name the preamble imports.
   */
  constructor(private readonly typeScriptPackageFilesService: TypeScriptPackageFilesService) {}

  /**
   * Finds every TypeScript block of a README, in order.
   *
   * @param readme - the README's text, LF only.
   * @returns each block with its index, nearest heading, first README line and code lines. Blocks
   *   in other languages (`sh`) are skipped, and so are their lines when looking for headings.
   */
  extractBlocks(readme: string): readonly IReadmeBlock[] {
    const lines = readme.split('\n');
    const blocks: IReadmeBlock[] = [];
    let heading: string | null = null;
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const line = lines[lineIndex] ?? '';
      heading = headingPattern.exec(line)?.[1] ?? heading;
      // Every fence, whatever its language, starts with the closing fence's backticks.
      if (!line.startsWith(closingFence)) {
        continue;
      }
      const closingIndex = lines.indexOf(closingFence, lineIndex + 1);
      const endIndex = closingIndex === -1 ? lines.length : closingIndex;
      if (line === typeScriptFence) {
        blocks.push({
          index: blocks.length + 1,
          heading,
          startLine: lineIndex + 2,
          lines: lines.slice(lineIndex + 1, endIndex),
        });
      }
      lineIndex = endIndex;
    }
    return blocks;
  }

  /**
   * Builds one compile unit per TypeScript block of a README.
   *
   * @param model - the SDK model: the client's class and variable names, and the package name.
   * @param readme - the README's text, LF only.
   * @returns the units, in block order, at `readme/<n>.ts`.
   * @throws MissingPackageNameException when the model names no TypeScript package.
   */
  buildUnits(model: ISdkModel, readme: string): readonly IReadmeBlockUnit[] {
    const packageName = this.typeScriptPackageFilesService.requirePackageName(model);
    const { className } = model.client;
    const variable = model.readme.clientVariableName;
    return this.extractBlocks(readme).map((block) => {
      // `import Acme from` alone, or `import Acme, { toFile } from` beside named imports.
      const importsClass = block.lines.some(
        (line) =>
          line.startsWith(`import ${className} `) || line.startsWith(`import ${className},`),
      );
      const createsClient = block.lines.some((line) => line.startsWith(`const ${variable} =`));
      const preamble = [
        ...(importsClass ? [] : [`import ${className} from '${packageName}';`]),
        ...(createsClient ? [] : [`declare const ${variable}: ${className};`]),
      ];
      return {
        block,
        file: {
          path: `${readmeUnitDirectory}/${block.index}.ts`,
          content: [...preamble, ...block.lines, moduleMarker, ''].join('\n'),
        },
        preambleLineCount: preamble.length,
      };
    });
  }
}
