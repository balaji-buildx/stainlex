import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import ts from 'typescript';
import { expect } from 'vitest';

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

/** Every run of two or more capitals in a name, each with its position. */
const capitalRunsPattern = /[A-Z]{2,}/g;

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
 * Says whether a spec component names an `api.md` type: the same name, or one that differs from it
 * only in the case of letters inside the `api.md` name's runs of capitals. `JsonOutputFormat` names
 * `JSONOutputFormat`, because that difference is an initialism a `custom_casings` entry declares
 * (D53). `ToolSearchToolBM25_20251119` does not name `ToolSearchToolBm25_20251119`: `api.md` shows no
 * run of capitals there.
 *
 * @param apiMdName - the `api.md` type name.
 * @param componentName - the component name.
 * @returns `true` when the component names it.
 */
function isComponentFor(apiMdName: string, componentName: string): boolean {
  if (componentName.toLowerCase() !== apiMdName.toLowerCase()) {
    return false;
  }
  const runIndices = new Set(
    [...apiMdName.matchAll(capitalRunsPattern)].flatMap((run) =>
      [...run[0]].map((_letter, offset) => run.index + offset),
    ),
  );
  return [...apiMdName].every(
    (letter, index) => letter === componentName[index] || runIndices.has(index),
  );
}

/**
 * Finds every type name `api.md` gives, under any heading, that no spec component names
 * ({@link isComponentFor}): names only a Stainless config's models can give.
 *
 * @param apiMd - the text of `api.md`.
 * @param componentNames - the spec's schema component names.
 * @returns the names.
 */
export function findApiMdNamesWithoutComponent(
  apiMd: string,
  componentNames: Iterable<string>,
): ReadonlySet<string> {
  const components = [...componentNames];
  const apiMdNames = [...listTypeNamesByHeading(apiMd).values()].flat();
  return new Set(
    apiMdNames.filter(
      (name) => !components.some((componentName) => isComponentFor(name, componentName)),
    ),
  );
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
  /** The unadapted spec's component names, read once. */
  private componentNames: ReadonlySet<string> | null = null;

  /** The generated SDK's top-level exported type names, read once. */
  private exportedNames: ReadonlySet<string> | null = null;

  /**
   * @param workspace - gives the cached `api.md` and spec, and the generated SDK.
   */
  constructor(private readonly workspace: ParityWorkspace) {}

  /**
   * Runs one surface case.
   *
   * @param surfaceCase - the case.
   * @returns a line counting the checked and the excluded names, for the case's test to record.
   * @throws an assertion error when the headings do not yield the case's expected counts and names,
   *   or listing each name that is missing or re-cased; or an error when the adapted build wrote no
   *   resources or a heading lists no type names.
   */
  run(surfaceCase: ISurfaceCase): string {
    const surface = this.readApiMdSurface(surfaceCase.headings);
    const initialismNames = surface.checkedNames.filter((name) => capitalRunPattern.test(name));
    expect({
      checkedNameCount: surface.checkedNames.length,
      excludedNameCount: surface.excludedNames.length,
      initialismNames,
    }).toEqual(surfaceCase.expected);
    const exportedNames = this.listExportedTypeNames();
    if (surfaceCase.check === SurfaceCheck.apiMdTypeNames) {
      const missing = surface.checkedNames.filter((name) => !exportedNames.has(name));
      expect(missing, 'api.md type names the generated SDK does not export').toEqual([]);
    } else {
      expect({
        missing: initialismNames.filter((name) => !exportedNames.has(name)),
        recased: [...exportedNames].filter((exported) =>
          initialismNames.some(
            (name) => exported !== name && exported.toLowerCase() === name.toLowerCase(),
          ),
        ),
      }).toEqual({ missing: [], recased: [] });
    }
    // Review Focus 1: the names only the real config could produce are counted, never failed.
    return `${String(surface.checkedNames.length)} api.md names have a spec component and are checked; ${String(surface.excludedNames.length)} have none (needsRealConfig) and are excluded.`;
  }

  /**
   * Lists every type name `api.md` gives, under any heading, that no spec component names
   * ({@link isComponentFor}): names only the real Stainless config could produce.
   *
   * @returns the names.
   */
  listApiMdNamesWithoutComponent(): ReadonlySet<string> {
    return findApiMdNamesWithoutComponent(this.workspace.readApiMd(), this.listComponentNames());
  }

  /**
   * Reads the `api.md` type names under the given headings and splits them by whether a spec
   * component names them ({@link isComponentFor}). A name listed twice is kept once.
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
    const componentNames = [...this.listComponentNames()];
    const hasComponent = (name: string): boolean =>
      componentNames.some((componentName) => isComponentFor(name, componentName));
    const uniqueNames = [...new Set(listedNames)];
    return {
      checkedNames: uniqueNames.filter(hasComponent),
      excludedNames: uniqueNames.filter((name) => !hasComponent(name)),
    };
  }

  /**
   * Lists the schema component names of the unadapted reference spec.
   *
   * @returns the names.
   */
  private listComponentNames(): ReadonlySet<string> {
    if (this.componentNames !== null) {
      return this.componentNames;
    }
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
    this.componentNames = new Set(Object.keys(schemas));
    return this.componentNames;
  }

  /**
   * Lists the type names the generated resource files export at their top level.
   *
   * @returns the names.
   * @throws Error when the adapted build wrote no `src/resources`.
   */
  private listExportedTypeNames(): ReadonlySet<string> {
    if (this.exportedNames !== null) {
      return this.exportedNames;
    }
    const resourcesPath = this.workspace.generatedResourcesPath;
    if (!existsSync(resourcesPath)) {
      throw new Error(`The adapted build wrote no ${resourcesPath}; see its build-report.json.`);
    }
    this.exportedNames = new Set(
      listTypeScriptFiles(resourcesPath).flatMap((path) =>
        ts
          .createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest)
          .statements.filter(isExportedTypeDeclaration)
          .map((declaration) => declaration.name.text),
      ),
    );
    return this.exportedNames;
  }
}
