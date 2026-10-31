import { isDeepStrictEqual } from 'node:util';

import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

import { pathItemMethods } from '../constants/path-item-method.constant.js';
import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { ICombineRun } from '../interfaces/i-combine-run.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { ISpecCombinerParts } from '../interfaces/i-spec-combiner-parts.js';
import type { IRootMerge } from '../interfaces/i-root-merge.js';

/** The top-level keys a later root may not set differently from the first (P6). */
const sharedTopLevelKeys: readonly string[] = ['servers', 'security'];

/**
 * Combines several bundled root specs into one, in the order the user named them (F1).
 *
 * @remarks
 * - Paths merge in root order and operations in source order. The same `method + path` in two
 *   roots is `OAS/DuplicateOperation` naming both locations; the first is kept.
 * - A component name with deep-equal content appears once. Different content is
 *   `OAS/ConflictingComponent` naming both locations, and the first root's copy is used.
 * - `info` comes from the first root. A later root whose `servers` or top-level `security` is set
 *   and differs from the first's is `OAS/ConflictingComponent` at that key, because keeping one
 *   without a word would be silent (P6). A root that does not set the key has no opinion.
 * - Each later root's kept subtrees keep their own origin, so a finding points at the file and
 *   line the node was written in. A file two roots reach is one source file.
 * - Path-item keys other than the operations (shared `parameters`, `summary`), and top-level keys
 *   other than the above (`tags`, `webhooks`, `x-` extensions), are the first root's.
 */
export class SpecCombinerService {
  /**
   * @param parts - the pointer writer, the diagnostic and component services, the file identity
   *   and the position mapper that combining runs.
   */
  constructor(private readonly parts: ISpecCombinerParts) {}

  /**
   * Combines the roots.
   *
   * @param roots - the bundled roots in the order the user named them. At least one.
   * @param collector - receives every conflict.
   * @returns the combined spec: the first root's document with the other roots' paths and
   *   components added, each subtree's origin, every file once and every file's positions. One
   *   root is returned as it is.
   * @throws Error when no root is given, which the loader rules out.
   */
  combine(roots: readonly IBundledSpec[], collector: DiagnosticCollector): IBundledSpec {
    const [first, ...later] = roots;
    if (first === undefined) {
      throw new Error('there is no root spec to combine');
    }
    if (later.length === 0) {
      return first;
    }
    const run: ICombineRun = {
      collector,
      firstData: first.data,
      paths: new Map(Object.entries(this.toObject(first.data.paths))),
      components: new Map(Object.entries(this.toObject(first.data.components))),
      origins: [...first.origins],
      sourceFiles: [],
      sourceFileKeys: new Set(),
      positionsByFile: new Map(),
    };
    for (const root of roots) {
      this.addFiles(root, run);
    }
    for (const root of later) {
      this.addRoot(root, run);
    }
    return {
      data: {
        ...first.data,
        ...(run.paths.size > 0 ? { paths: Object.fromEntries(run.paths) } : {}),
        ...(run.components.size > 0 ? { components: Object.fromEntries(run.components) } : {}),
      },
      origins: run.origins,
      sourceFiles: run.sourceFiles,
      positionsByFile: run.positionsByFile,
    };
  }

  /**
   * Records a root's source files and positions, skipping a file an earlier root already read.
   */
  private addFiles(root: IBundledSpec, run: ICombineRun): void {
    for (const file of root.sourceFiles) {
      const key = this.parts.referenceTargetService.toFileKey(file.path);
      if (!run.sourceFileKeys.has(key)) {
        run.sourceFileKeys.add(key);
        run.sourceFiles.push(file);
      }
    }
    for (const [file, positions] of root.positionsByFile) {
      if (!run.positionsByFile.has(file)) {
        run.positionsByFile.set(file, positions);
      }
    }
  }

  /**
   * Adds one later root: its new paths and operations, its new components, and the origins of
   * everything kept.
   */
  private addRoot(root: IBundledSpec, run: ICombineRun): void {
    const merge: IRootMerge = {
      root,
      run,
      earlier: this.parts.originMappedPositionIndexService.build({
        data: run.firstData,
        origins: run.origins,
        sourceFiles: run.sourceFiles,
        positionsByFile: run.positionsByFile,
      }),
      own: this.parts.originMappedPositionIndexService.build(root),
      keptPointers: [],
    };
    this.addPaths(merge);
    this.addComponents(merge);
    this.checkSharedKeys(merge);
    for (const pointer of merge.keptPointers) {
      this.addOrigins(root, pointer, run);
    }
  }

  /**
   * Adds the paths the merged document lacks, and the operations of those it has.
   */
  private addPaths(merge: IRootMerge): void {
    const { run, keptPointers } = merge;
    for (const [path, item] of Object.entries(this.toObject(merge.root.data.paths))) {
      const pathPointer = this.parts.specPointerService.format(['paths', path]);
      const existing = run.paths.get(path);
      if (existing === undefined) {
        run.paths.set(path, item);
        keptPointers.push(pathPointer);
      } else if (this.parts.componentPlacementService.isJsonObject(existing)) {
        run.paths.set(path, this.addOperations(merge, path, existing, this.toObject(item)));
      }
    }
  }

  /**
   * Adds the operations a later root's path item has that the merged one lacks; an operation it
   * has too is a duplicate.
   */
  private addOperations(
    merge: IRootMerge,
    path: string,
    existing: IJsonObject,
    item: IJsonObject,
  ): IJsonObject {
    const merged = new Map(Object.entries(existing));
    const pathPointer = this.parts.specPointerService.format(['paths', path]);
    for (const method of Object.keys(item).filter((key) => pathItemMethods.includes(key))) {
      const pointer = `${pathPointer}/${method}`;
      if (!merged.has(method)) {
        merged.set(method, item[method] ?? null);
        merge.keptPointers.push(pointer);
      } else {
        this.reportDuplicate(merge, `${method} ${path}`, pointer);
      }
    }
    return Object.fromEntries(merged);
  }

  private reportDuplicate(merge: IRootMerge, operation: string, pointer: string): void {
    const { componentPlacementService } = this.parts;
    const secondLocation = merge.own.positionOf(pointer);
    this.parts.specDiagnosticService.reportDuplicateOperation(
      merge.run.collector,
      secondLocation,
      `The operation '${operation}' is defined at ${componentPlacementService.describeLocation(merge.earlier.positionOf(pointer))} and again at ${componentPlacementService.describeLocation(secondLocation)}. One root spec may define each method and path.`,
    );
  }

  /**
   * Adds the components the merged document lacks; a name it has with different content is a
   * conflict and the first definition stays.
   */
  private addComponents(merge: IRootMerge): void {
    const { run, keptPointers } = merge;
    for (const [section, entries] of Object.entries(this.toObject(merge.root.data.components))) {
      const current = run.components.get(section);
      if (current === undefined) {
        run.components.set(section, entries);
        keptPointers.push(this.parts.specPointerService.format(['components', section]));
      } else if (this.parts.componentPlacementService.isJsonObject(current)) {
        run.components.set(
          section,
          this.addEntries(merge, section, current, this.toObject(entries)),
        );
      }
    }
  }

  private addEntries(
    merge: IRootMerge,
    section: string,
    current: IJsonObject,
    entries: IJsonObject,
  ): IJsonObject {
    const merged = new Map(Object.entries(current));
    for (const [name, content] of Object.entries(entries)) {
      const pointer = this.parts.specPointerService.format(['components', section, name]);
      if (!merged.has(name)) {
        merged.set(name, content);
        merge.keptPointers.push(pointer);
      } else if (!isDeepStrictEqual(merged.get(name), content)) {
        const secondLocation = merge.own.positionOf(pointer);
        this.parts.componentPlacementService.reportConflictingDefinitions(
          pointer,
          {
            first: merge.earlier.positionOf(pointer),
            second: secondLocation,
            reported: secondLocation,
          },
          merge.run.collector,
        );
      }
    }
    return Object.fromEntries(merged);
  }

  /**
   * Reports a later root whose `servers` or `security` is set and differs from the first's.
   */
  private checkSharedKeys(merge: IRootMerge): void {
    const { componentPlacementService } = this.parts;
    for (const key of sharedTopLevelKeys) {
      const value = merge.root.data[key];
      if (value === undefined || isDeepStrictEqual(value, merge.run.firstData[key])) {
        continue;
      }
      const pointer = this.parts.specPointerService.format([key]);
      const secondLocation = merge.own.positionOf(pointer);
      this.parts.specDiagnosticService.reportConflictingComponent(
        merge.run.collector,
        secondLocation,
        `The top-level '${key}' is set at ${componentPlacementService.describeLocation(merge.earlier.positionOf(pointer))} and differently at ${componentPlacementService.describeLocation(secondLocation)}. The first root's is used.`,
      );
    }
  }

  /**
   * Records where a kept subtree of a later root came from, and the origins nested in it.
   *
   * @remarks
   * The root's own `''` origin would claim everything, so each kept subtree gets the origin that
   * covers it in its root, at the same pointer in the combined document.
   */
  private addOrigins(root: IBundledSpec, pointer: string, run: ICombineRun): void {
    const covering = root.origins
      .filter(
        ({ pointerPrefix }) => pointer === pointerPrefix || pointer.startsWith(`${pointerPrefix}/`),
      )
      .reduce<IPointerOrigin | null>(
        (longest, origin) =>
          longest === null || origin.pointerPrefix.length > longest.pointerPrefix.length
            ? origin
            : longest,
        null,
      );
    if (covering !== null) {
      run.origins.push({
        pointerPrefix: pointer,
        file: covering.file,
        sourcePointer: `${covering.sourcePointer}${pointer.slice(covering.pointerPrefix.length)}`,
      });
    }
    run.origins.push(
      ...root.origins.filter((origin) => origin.pointerPrefix.startsWith(`${pointer}/`)),
    );
  }

  private toObject(value: JsonValue | undefined): IJsonObject {
    return this.parts.componentPlacementService.isJsonObject(value) ? value : {};
  }
}
