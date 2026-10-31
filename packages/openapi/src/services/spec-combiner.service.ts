import { isDeepStrictEqual } from 'node:util';

import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

import { pathItemMethods, pathItemSections } from '../constants/path-item-method.constant.js';
import type { IBundledSpec } from '../interfaces/i-bundled-spec.js';
import type { ICombineRun } from '../interfaces/i-combine-run.js';
import type { IKeptSubtree } from '../interfaces/i-kept-subtree.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { IRootMerge } from '../interfaces/i-root-merge.js';
import type { ISpecCombinerParts } from '../interfaces/i-spec-combiner-parts.js';

/**
 * Combines several bundled root specs into one, in the order the user named them (F1).
 *
 * @remarks
 * Nothing from a later root is dropped silently (P1):
 * - `paths` and `webhooks` merge in root order and operations in source order. A path that only a
 *   later root has keeps its whole path item. For a path two roots have, operations merge and the
 *   same `method + path` is `OAS/DuplicateOperation` naming both locations; a path-level key
 *   (`parameters`, `summary`, `servers`, `x-`) is added when the first lacks it, merged once when
 *   deep-equal, and `OAS/ConflictingComponent` when different.
 * - A component name with deep-equal content appears once. Different content is
 *   `OAS/ConflictingComponent` naming both locations, and the first root's copy is used.
 * - `info` comes from the first root. `openapi`, `servers`, `security`, `tags` and every other
 *   top-level key follow {@link SpecTopLevelMergeService}.
 * - Each later root's kept subtrees keep their own origin, so a finding points at the file and
 *   line the node was written in. A file two roots reach is one source file.
 */
export class SpecCombinerService {
  /**
   * @param parts - the pointer writer, the diagnostic, component and top-level services, the
   *   file identity and the position mapper that combining runs.
   */
  constructor(private readonly parts: ISpecCombinerParts) {}

  /**
   * Combines the roots.
   *
   * @param roots - the bundled roots in the order the user named them. At least one.
   * @param collector - receives every conflict.
   * @returns the combined spec: the first root's document with the other roots' content added,
   *   each subtree's origin, every file once and every file's positions. One root is returned as
   *   it is.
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
    const run = this.startRun(first, collector);
    for (const root of roots) {
      this.addFiles(root, run);
    }
    for (const root of later) {
      this.addRoot(root, run);
    }
    return {
      data: this.assemble(first.data, run),
      origins: run.origins,
      sourceFiles: run.sourceFiles,
      positionsByFile: run.positionsByFile,
    };
  }

  private startRun(first: IBundledSpec, collector: DiagnosticCollector): ICombineRun {
    const { data } = first;
    return {
      collector,
      firstData: data,
      pathSections: new Map(
        pathItemSections.map((section) => [
          section,
          new Map(Object.entries(this.toObject(data[section]))),
        ]),
      ),
      components: new Map(Object.entries(this.toObject(data.components))),
      tags: this.listTags(data.tags),
      extraKeys: new Map(
        Object.entries(data).filter(
          ([key]) => !this.parts.specTopLevelMergeService.isHandledKey(key),
        ),
      ),
      origins: [...first.origins],
      sourceFiles: [],
      sourceFileKeys: new Set(),
      positionsByFile: new Map(),
      canonicalFiles: new Map(),
      fileAliases: new Map(),
    };
  }

  /**
   * The first root's document with the merged sections laid over it, so a key keeps its place.
   */
  private assemble(firstData: IJsonObject, run: ICombineRun): IJsonObject {
    const sections = pathItemSections
      .map((section): [string, Map<string, JsonValue> | undefined] => [
        section,
        run.pathSections.get(section),
      ])
      .filter(([, items]) => items !== undefined && items.size > 0)
      .map(([section, items]): [string, JsonValue] => [section, Object.fromEntries(items ?? [])]);
    return {
      ...firstData,
      ...Object.fromEntries(sections),
      ...(run.components.size > 0 ? { components: Object.fromEntries(run.components) } : {}),
      ...(run.tags.length > 0 ? { tags: run.tags } : {}),
      ...Object.fromEntries(run.extraKeys),
    };
  }

  /**
   * Records a root's source files and positions, skipping a file an earlier root already read,
   * whatever the spelling of its path: the first spelling is the one every origin names.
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
      const key = this.parts.referenceTargetService.toFileKey(file);
      const canonical = run.canonicalFiles.get(key);
      if (canonical === undefined) {
        run.canonicalFiles.set(key, file);
        run.positionsByFile.set(file, positions);
      } else if (canonical !== file) {
        run.fileAliases.set(file, canonical);
      }
    }
  }

  /**
   * Adds one later root: its new path items and operations, its new components, its top-level
   * keys, and the origins of everything kept.
   */
  private addRoot(root: IBundledSpec, run: ICombineRun): void {
    const { originMappedPositionIndexService } = this.parts;
    const merge: IRootMerge = {
      root,
      run,
      earlier: originMappedPositionIndexService.build({
        data: run.firstData,
        origins: run.origins,
        sourceFiles: run.sourceFiles,
        positionsByFile: run.positionsByFile,
      }),
      own: originMappedPositionIndexService.build(root),
      keptSubtrees: [],
    };
    for (const section of pathItemSections) {
      this.addPathItems(merge, section);
    }
    this.addComponents(merge);
    this.parts.specTopLevelMergeService.merge(merge);
    for (const kept of merge.keptSubtrees) {
      this.addOrigins(root, kept, run);
    }
  }

  /**
   * Adds the path items of `paths` or `webhooks` the combine lacks, whole, and merges the items
   * of those it has.
   */
  private addPathItems(merge: IRootMerge, section: string): void {
    const placement = this.parts.componentPlacementService;
    const items = merge.run.pathSections.get(section) ?? new Map<string, JsonValue>();
    merge.run.pathSections.set(section, items);
    for (const [name, item] of Object.entries(this.toObject(merge.root.data[section]))) {
      const existing = items.get(name);
      if (existing === undefined) {
        items.set(name, item);
        const pointer = this.parts.specPointerService.format([section, name]);
        merge.keptSubtrees.push({ rootPointer: pointer, combinedPointer: pointer });
      } else if (placement.isJsonObject(existing) && placement.isJsonObject(item)) {
        items.set(name, this.mergePathItem(merge, [section, name], existing, item));
      } else if (!isDeepStrictEqual(existing, item)) {
        const pointer = this.parts.specPointerService.format([section, name]);
        this.parts.specTopLevelMergeService.reportDifferingValue(
          merge,
          { first: pointer, second: pointer },
          `${section} entry '${name}'`,
        );
      }
    }
  }

  /**
   * Adds the keys a later root's path item has that the merged one lacks. An operation it has
   * too is a duplicate; a path-level key it has too must be deep-equal.
   */
  private mergePathItem(
    merge: IRootMerge,
    segments: readonly string[],
    existing: IJsonObject,
    item: IJsonObject,
  ): IJsonObject {
    const merged = new Map(Object.entries(existing));
    for (const [key, value] of Object.entries(item)) {
      const pointer = this.parts.specPointerService.format([...segments, key]);
      if (!merged.has(key)) {
        merged.set(key, value);
        merge.keptSubtrees.push({ rootPointer: pointer, combinedPointer: pointer });
      } else if (pathItemMethods.includes(key)) {
        this.reportDuplicate(merge, `${key} ${segments[1] ?? ''}`, pointer);
      } else if (!isDeepStrictEqual(merged.get(key), value)) {
        this.parts.specTopLevelMergeService.reportDifferingValue(
          merge,
          { first: pointer, second: pointer },
          `path-level key '${key}' of '${segments[1] ?? ''}'`,
        );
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
   * Adds the components the combine lacks; a name it has with different content is a conflict
   * and the first definition stays.
   */
  private addComponents(merge: IRootMerge): void {
    const { run } = merge;
    const placement = this.parts.componentPlacementService;
    for (const [section, entries] of Object.entries(this.toObject(merge.root.data.components))) {
      const current = run.components.get(section);
      if (current === undefined) {
        run.components.set(section, entries);
        const pointer = this.parts.specPointerService.format(['components', section]);
        merge.keptSubtrees.push({ rootPointer: pointer, combinedPointer: pointer });
      } else if (placement.isJsonObject(current) && placement.isJsonObject(entries)) {
        run.components.set(section, this.addEntries(merge, section, current, entries));
      } else if (!isDeepStrictEqual(current, entries)) {
        const pointer = this.parts.specPointerService.format(['components', section]);
        this.parts.specTopLevelMergeService.reportDifferingValue(
          merge,
          { first: pointer, second: pointer },
          `components section '${section}'`,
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
        merge.keptSubtrees.push({ rootPointer: pointer, combinedPointer: pointer });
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
   * Records where a kept subtree of a later root came from, and the origins nested in it.
   *
   * @remarks
   * The root's own `''` origin would claim everything, so each kept subtree gets the origin that
   * covers it in its root, moved to its pointer in the combined document.
   */
  private addOrigins(root: IBundledSpec, kept: IKeptSubtree, run: ICombineRun): void {
    const { rootPointer, combinedPointer } = kept;
    const covering = root.origins
      .filter(
        ({ pointerPrefix }) =>
          rootPointer === pointerPrefix || rootPointer.startsWith(`${pointerPrefix}/`),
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
        pointerPrefix: combinedPointer,
        file: run.fileAliases.get(covering.file) ?? covering.file,
        sourcePointer: `${covering.sourcePointer}${rootPointer.slice(covering.pointerPrefix.length)}`,
      });
    }
    run.origins.push(
      ...root.origins
        .filter((origin) => origin.pointerPrefix.startsWith(`${rootPointer}/`))
        .map((origin) => ({
          ...origin,
          file: run.fileAliases.get(origin.file) ?? origin.file,
          pointerPrefix: `${combinedPointer}${origin.pointerPrefix.slice(rootPointer.length)}`,
        })),
    );
  }

  private listTags(tags: JsonValue | undefined): JsonValue[] {
    return tags !== undefined && this.parts.referenceTargetService.isJsonArray(tags)
      ? [...tags]
      : [];
  }

  private toObject(value: JsonValue | undefined): IJsonObject {
    return this.parts.componentPlacementService.isJsonObject(value) ? value : {};
  }
}
