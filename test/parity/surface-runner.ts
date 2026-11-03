import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { expect, type TestContext } from 'vitest';

import { SurfaceCheck } from './enums/surface-check.enum.js';
import type { IApiMdSurface } from './interfaces/i-api-md-surface.js';
import type { ISurfaceCase } from './interfaces/i-surface-case.js';
import type { ParityWorkspace } from './parity-workspace.js';

/** An `api.md` heading line: its depth in `#`s, then its title. */
const headingPattern = /^(#+) (.+)$/;

/** One `Types:` entry of `api.md`: a code span holding a link whose text is the type name. */
const typeEntryPattern = /^- <code><a href="[^"]*">([^<]+)<\/a><\/code>$/;

/** A run of two or more capitals: an initialism Stainless writes upper-case (`PDF`, `URL`). */
const capitalRunPattern = /[A-Z]{2,}/;

/** How the titles of nested `api.md` headings are joined into a heading path. */
const headingPathSeparator = ' > ';

/**
 * Lists the type names `api.md` gives under each heading, keyed by the heading's full path.
 *
 * @param apiMd - the text of `api.md`.
 * @returns each heading path with its names, in order, repeats included.
 */
function listTypeNamesByHeading(apiMd: string): Map<string, string[]> {
  const namesByHeading = new Map<string, string[]>();
  let headingPath: string[] = [];
  for (const line of apiMd.split('\n')) {
    const heading = headingPattern.exec(line);
    if (heading?.[1] !== undefined && heading[2] !== undefined) {
      const depth = heading[1].length;
      headingPath = [...headingPath.slice(0, depth - 1), heading[2]];
      continue;
    }
    const typeName = typeEntryPattern.exec(line)?.[1];
    if (typeName !== undefined) {
      const key = headingPath.join(headingPathSeparator);
      namesByHeading.set(key, [...(namesByHeading.get(key) ?? []), typeName]);
    }
  }
  return namesByHeading;
}

/**
 * Lists every TypeScript file below a directory, in a stable order.
 *
 * @param directory - the directory.
 * @returns the files' paths.
 */
function listTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return listTypeScriptFiles(path);
      }
      return entry.name.endsWith('.ts') ? [path] : [];
    });
}

/**
 * Says whether a top-level statement is an exported type alias or interface.
 *
 * @param statement - the statement.
 * @returns `true` for `export type X = …` and `export interface X {…}`.
 */
function isExportedTypeDeclaration(
  statement: ts.Statement,
): statement is ts.TypeAliasDeclaration | ts.InterfaceDeclaration {
  const isTypeDeclaration =
    ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement);
  return (
    isTypeDeclaration &&
    (ts.getModifiers(statement) ?? []).some(
      (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
    )
  );
}

/**
 * Checks the generated SDK's exported type names against the real SDK's `api.md` (parity gate plan
 * §5, M1).
 *
 * @remarks
 * Each generated `src/resources/**\/*.ts` file is parsed with `ts.createSourceFile`, with no type
 * check, and only its top-level exported type aliases and interfaces count. A namespace member
 * (`Message.Content`) never stands in for a top-level `api.md` name.
 */
export class SurfaceRunner {
  /**
   * @param workspace - gives the cached `api.md` and spec, and the generated SDK.
   */
  constructor(private readonly workspace: ParityWorkspace) {}

  /**
   * Runs one surface case.
   *
   * @param surfaceCase - the case.
   * @param annotate - records the case's counts on its test, where the verbose report prints them.
   * @throws an assertion error listing each name that is missing or re-cased, or an error when the
   *   adapted build wrote no resources or a heading lists no type names.
   */
  async run(surfaceCase: ISurfaceCase, annotate: TestContext['annotate']): Promise<void> {
    const surface = this.readApiMdSurface(surfaceCase.headings);
    // Review Focus 1: the names only the real config could produce are counted, never failed.
    await annotate(
      `${String(surface.checkedNames.length)} api.md names have a spec component and are checked; ${String(surface.excludedNames.length)} have none (needsRealConfig) and are excluded.`,
    );
    const exportedNames = this.listExportedTypeNames();
    if (surfaceCase.check === SurfaceCheck.apiMdTypeNames) {
      const missing = surface.checkedNames.filter((name) => !exportedNames.has(name));
      expect(missing, 'api.md type names the generated SDK does not export').toEqual([]);
      return;
    }
    const initialismNames = surface.checkedNames.filter((name) => capitalRunPattern.test(name));
    expect({
      missing: initialismNames.filter((name) => !exportedNames.has(name)),
      recased: [...exportedNames].filter((exported) =>
        initialismNames.some(
          (name) => exported !== name && exported.toLowerCase() === name.toLowerCase(),
        ),
      ),
    }).toEqual({ missing: [], recased: [] });
  }

  /**
   * Reads the `api.md` type names under the given headings and splits them by whether the spec has a
   * component of that name. A name listed twice is kept once.
   *
   * @param headings - the heading paths in scope.
   * @returns the checked and the excluded names.
   * @throws Error when a heading in scope lists no type names, so a change in `api.md`'s format can
   *   never pass the case by checking nothing.
   */
  private readApiMdSurface(headings: readonly string[]): IApiMdSurface {
    const namesByHeading = listTypeNamesByHeading(this.workspace.readApiMd());
    const listedNames = headings.flatMap((heading) => {
      const names = namesByHeading.get(heading) ?? [];
      if (names.length === 0) {
        throw new Error(`api.md lists no type names under the heading "${heading}".`);
      }
      return names;
    });
    const uniqueNames = [...new Set(listedNames)];
    const componentNames = this.listComponentNames();
    return {
      checkedNames: uniqueNames.filter((name) => componentNames.has(name)),
      excludedNames: uniqueNames.filter((name) => !componentNames.has(name)),
    };
  }

  /**
   * Lists the schema component names of the unadapted reference spec.
   *
   * @returns the names.
   */
  private listComponentNames(): Set<string> {
    const spec: unknown = JSON.parse(this.workspace.readReferenceSpec().toString('utf8'));
    const components =
      typeof spec === 'object' && spec !== null && 'components' in spec
        ? spec.components
        : undefined;
    const schemas =
      typeof components === 'object' && components !== null && 'schemas' in components
        ? components.schemas
        : undefined;
    if (typeof schemas !== 'object' || schemas === null) {
      throw new Error('The reference spec has no components.schemas mapping.');
    }
    return new Set(Object.keys(schemas));
  }

  /**
   * Lists the type names the generated resource files export at their top level.
   *
   * @returns the names.
   * @throws Error when the adapted build wrote no `src/resources`.
   */
  private listExportedTypeNames(): Set<string> {
    const resourcesPath = this.workspace.generatedResourcesPath;
    if (!existsSync(resourcesPath)) {
      throw new Error(`The adapted build wrote no ${resourcesPath}; see its build-report.json.`);
    }
    return new Set(
      listTypeScriptFiles(resourcesPath).flatMap((path) =>
        ts
          .createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
          .statements.filter(isExportedTypeDeclaration)
          .map((declaration) => declaration.name.text),
      ),
    );
  }
}
