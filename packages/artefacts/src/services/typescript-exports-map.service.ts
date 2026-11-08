import type { ISdkExportConditions } from '../interfaces/i-sdk-package-exports.js';
import type { ISdkExportedEntry } from '../interfaces/i-sdk-exported-entry.js';

/** The directory the SDK's published modules are compiled from, as a path prefix. */
const exportedSourcePrefix = 'src/';

/** The directory `scripts/build` compiles into, which every `exports` target names. */
const distDirectory = './dist';

/**
 * The source directory the `exports` map leaves out: `internal`, as AN's does (AN-M2c 6). The
 * SDK's own tests reach its modules through tsconfig `paths`, as AN's do (AN-M2c 4).
 */
const unexportedDirectoryName = 'internal';

/** The extension of a TypeScript module, and of a declaration file, which compiles to nothing. */
const moduleExtension = '.ts';
const declarationExtension = '.d.ts';

/**
 * Builds the `exports` map of a generated TypeScript SDK's `package.json` in AN's shape (AN-M2c 6;
 * F21 acceptance 2, TS-5), from the paths the target writer wrote.
 *
 * @remarks
 * - AN's build lists its `dist` directory and writes the map from what it finds. A generated SDK's
 *   `package.json` is written before anything is compiled, so the map is derived from the source
 *   paths instead: each root module and directory under `src/` is a module or directory in
 *   `dist`, with the same name.
 * - AN publishes from `dist` itself, so its targets read `./index.js`. A generated SDK publishes
 *   from its root with `files: ['dist']`, so each target here starts `./dist/`. The keys are AN's.
 * - `internal` gets no keys, as in AN. AN also exports `.github`, an artefact of copying its logo
 *   into `dist`; a generated SDK copies nothing there, so it has no such key.
 */
export class TypeScriptExportsMapService {
  /**
   * Builds the map.
   *
   * @param sourcePaths - the POSIX paths of the files the target writer wrote.
   * @returns `.` first, then three keys for each root module and directory, in the order a
   *   directory listing of `dist` gives them, as AN's map is ordered:
   *   - `.`: a nested `require` with `types` and `default`, then top-level `types` and `default`,
   *     and no `import` condition;
   *   - a module `<name>`: `./<name>` (`import`, then `require`), `./<name>.js`, `./<name>.mjs`;
   *   - a directory `<name>`: `./<name>/*.mjs`, `./<name>/*.js`, `./<name>/*` (`import`, then
   *     `require`).
   */
  build(sourcePaths: readonly string[]): Record<string, ISdkExportConditions> {
    const exportsMap: Record<string, ISdkExportConditions> = {
      '.': {
        require: { types: `${distDirectory}/index.d.ts`, default: `${distDirectory}/index.js` },
        types: `${distDirectory}/index.d.mts`,
        default: `${distDirectory}/index.mjs`,
      },
    };
    for (const entry of this.listExportedEntries(sourcePaths)) {
      Object.assign(exportsMap, this.buildEntryConditions(entry));
    }
    return exportsMap;
  }

  /**
   * Builds the three keys of one root module or directory.
   *
   * @param entry - the module or directory.
   * @returns the keys, in AN's order: the bare subpath first for a module, last for a directory.
   */
  private buildEntryConditions(entry: ISdkExportedEntry): Record<string, ISdkExportConditions> {
    const bare = entry.isDirectory ? `${entry.name}/*` : entry.name;
    const commonJs = `${bare}.js`;
    const esModule = `${bare}.mjs`;
    const bareConditions = {
      import: `${distDirectory}/${esModule}`,
      require: `${distDirectory}/${commonJs}`,
    };
    const commonJsConditions = { default: `${distDirectory}/${commonJs}` };
    const esModuleConditions = { default: `${distDirectory}/${esModule}` };
    return entry.isDirectory
      ? {
          [`./${esModule}`]: esModuleConditions,
          [`./${commonJs}`]: commonJsConditions,
          [`./${bare}`]: bareConditions,
        }
      : {
          [`./${bare}`]: bareConditions,
          [`./${commonJs}`]: commonJsConditions,
          [`./${esModule}`]: esModuleConditions,
        };
  }

  /**
   * Lists the root modules and directories under `src/` that the map names.
   *
   * @param sourcePaths - the written source paths.
   * @returns each module (a `.ts` file, not a `.d.ts`) and each directory but `internal`, once,
   *   sorted as a directory listing of `dist` sorts them: by the directory's name or the module's
   *   `.js` file name, so `resources` precedes `resources.js` and `client-base.js` precedes
   *   `client.js`.
   */
  private listExportedEntries(sourcePaths: readonly string[]): ISdkExportedEntry[] {
    const entriesBySortKey = new Map<string, ISdkExportedEntry>();
    for (const path of sourcePaths) {
      const entry = this.toExportedEntry(path);
      if (entry !== null) {
        entriesBySortKey.set(entry.isDirectory ? entry.name : `${entry.name}.js`, entry);
      }
    }
    return [...entriesBySortKey.entries()]
      .sort(([first], [second]) => (first < second ? -1 : 1))
      .map(([, entry]) => entry);
  }

  /**
   * Finds the root module or directory a source path belongs to.
   *
   * @param path - a written source path.
   * @returns the module or directory, or `null` for a path outside `src/`, under `internal`, or
   *   any file that is not a TypeScript module: only a `.ts` file (not a `.d.ts`) compiles to
   *   output in `dist`, so only one makes its directory, or itself, an entry.
   */
  private toExportedEntry(path: string): ISdkExportedEntry | null {
    const isModule = path.endsWith(moduleExtension) && !path.endsWith(declarationExtension);
    if (!isModule || !path.startsWith(exportedSourcePrefix)) {
      return null;
    }
    const [name = '', ...rest] = path.slice(exportedSourcePrefix.length).split('/');
    if (rest.length > 0) {
      return name === unexportedDirectoryName ? null : { name, isDirectory: true };
    }
    return { name: name.slice(0, -moduleExtension.length), isDirectory: false };
  }
}
