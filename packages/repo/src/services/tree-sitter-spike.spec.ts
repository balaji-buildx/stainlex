import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { describe, expect, it } from 'vitest';
import { Language, LANGUAGE_VERSION, MIN_COMPATIBLE_VERSION, Parser } from 'web-tree-sitter';

/**
 * Throwaway spike (M6 task 552): web-tree-sitter and the TypeScript, Python and Go grammar WASMs load at an
 * ABI the runtime accepts, and each parses one file with no `ERROR` node. Task 560 replaces it with the
 * real merge core's specs.
 */

interface IGrammarCase {
  readonly packageName: string;
  readonly wasmFile: string;
  readonly abiVersion: number;
  readonly source: string;
}

const grammarCases: readonly IGrammarCase[] = [
  {
    packageName: 'tree-sitter-typescript',
    wasmFile: 'tree-sitter-typescript.wasm',
    abiVersion: 14,
    source:
      'export interface IWidget { readonly id: string }\nexport class Widget implements IWidget {\n  constructor(readonly id: string) {}\n  label<T extends string>(prefix: T): string { return prefix + this.id; }\n}\n',
  },
  {
    packageName: 'tree-sitter-python',
    wasmFile: 'tree-sitter-python.wasm',
    abiVersion: 15,
    source:
      'from dataclasses import dataclass\n\n\n@dataclass\nclass Widget:\n    id: str\n\n    def label(self, prefix: str) -> str:\n        return f"{prefix}:{self.id}"\n',
  },
  {
    packageName: 'tree-sitter-go',
    wasmFile: 'tree-sitter-go.wasm',
    abiVersion: 15,
    source:
      'package widget\n\nimport "fmt"\n\ntype Widget struct{ ID string }\n\nfunc (w Widget) Label(prefix string) string {\n\treturn fmt.Sprintf("%s:%s", prefix, w.ID)\n}\n',
  },
];

const requireFromHere = createRequire(import.meta.url);

describe('web-tree-sitter grammar spike', () => {
  it.each(grammarCases)(
    'parses a $packageName file with no ERROR node at an accepted ABI',
    async ({ packageName, wasmFile, abiVersion, source }) => {
      await Parser.init();
      const wasmPath = join(
        dirname(requireFromHere.resolve(`${packageName}/package.json`)),
        wasmFile,
      );
      const language = await Language.load(await readFile(wasmPath));
      expect(language.abiVersion).toBe(abiVersion);
      expect(language.abiVersion).toBeGreaterThanOrEqual(MIN_COMPATIBLE_VERSION);
      expect(language.abiVersion).toBeLessThanOrEqual(LANGUAGE_VERSION);
      const parser = new Parser();
      parser.setLanguage(language);
      const tree = parser.parse(source);
      expect(tree?.rootNode.hasError).toBe(false);
      expect(tree?.rootNode.childCount).toBeGreaterThan(0);
    },
  );
});
