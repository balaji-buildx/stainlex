import { isDeepStrictEqual } from 'node:util';

import type { JsonValue } from '@stainlex/config';

import type { IKeyPointers } from '../interfaces/i-key-pointers.js';
import type { IRootMerge } from '../interfaces/i-root-merge.js';
import type { ComponentPlacementService } from './component-placement.service.js';
import type { ReferenceTargetService } from './reference-target.service.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/** The top-level keys that merge on their own terms, or come from the first root alone. */
const handledTopLevelKeys: readonly string[] = [
  'openapi',
  'info',
  'paths',
  'webhooks',
  'components',
  'tags',
  'servers',
  'security',
];

/** The top-level keys that apply to every operation, so a root that sets one differently conflicts. */
const sharedTopLevelKeys: readonly string[] = ['servers', 'security'];

/**
 * Merges the top-level keys of later roots that are neither path items nor components (F1).
 *
 * @remarks
 * Nothing from a later root is dropped silently (P1):
 * - `openapi`: a later root of another major.minor version conflicts; the first's is kept.
 * - `servers` and `security`: set and different from the first's conflicts, and the first's is
 *   kept. A root that does not set the key has no opinion.
 * - `tags`: merged by `name` in root order; a deep-equal tag appears once, and the same name with
 *   different content conflicts.
 * - Every other key (`x-` extensions, `externalDocs`, `jsonSchemaDialect`): kept when no earlier
 *   root has it, merged once when deep-equal, and a conflict when different.
 * - `info` is the first root's, as pinned.
 *
 * A conflict is `OAS/ConflictingComponent` at the later root's key, naming both locations.
 */
export class SpecTopLevelMergeService {
  /**
   * @param specPointerService - writes JSON pointers.
   * @param specDiagnosticService - records the conflicts.
   * @param componentPlacementService - names locations and narrows objects.
   * @param referenceTargetService - narrows arrays.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly specDiagnosticService: SpecDiagnosticService,
    private readonly componentPlacementService: ComponentPlacementService,
    private readonly referenceTargetService: ReferenceTargetService,
  ) {}

  /**
   * Merges one later root's top-level keys into the combine.
   *
   * @param merge - the later root and the combine; receives the findings and the kept subtrees.
   */
  merge(merge: IRootMerge): void {
    this.checkVersion(merge);
    this.checkSharedKeys(merge);
    this.mergeTags(merge);
    this.mergeExtraKeys(merge);
  }

  /**
   * Records a key that two roots set differently. The first root's value is used.
   *
   * @param merge - the later root and the combine.
   * @param pointers - where the key sits in the roots before and in the later root.
   * @param label - what the key is, for the message.
   */
  reportDifferingValue(merge: IRootMerge, pointers: IKeyPointers, label: string): void {
    const { componentPlacementService } = this;
    const secondLocation = merge.own.positionOf(pointers.second);
    this.specDiagnosticService.reportConflictingComponent(
      merge.run.collector,
      secondLocation,
      `The ${label} is set at ${componentPlacementService.describeLocation(merge.earlier.positionOf(pointers.first))} and differently at ${componentPlacementService.describeLocation(secondLocation)}. The first root's is used.`,
    );
  }

  /**
   * Whether a top-level key is merged by this service's own rules or by the combiner, rather than
   * being one of the other keys kept when the first root lacks it.
   *
   * @param key - the top-level key.
   * @returns `true` for `openapi`, `info`, `paths`, `webhooks`, `components`, `tags`, `servers`
   *   and `security`.
   */
  isHandledKey(key: string): boolean {
    return handledTopLevelKeys.includes(key);
  }

  private checkVersion(merge: IRootMerge): void {
    const firstVersion = this.toMinorVersion(merge.run.firstData.openapi);
    if (this.toMinorVersion(merge.root.data.openapi) !== firstVersion) {
      const pointer = this.specPointerService.format(['openapi']);
      this.reportDifferingValue(
        merge,
        { first: pointer, second: pointer },
        "top-level 'openapi' version",
      );
    }
  }

  private checkSharedKeys(merge: IRootMerge): void {
    for (const key of sharedTopLevelKeys) {
      const value = merge.root.data[key];
      if (value !== undefined && !isDeepStrictEqual(value, merge.run.firstData[key])) {
        const pointer = this.specPointerService.format([key]);
        this.reportDifferingValue(merge, { first: pointer, second: pointer }, `top-level '${key}'`);
      }
    }
  }

  /**
   * Adds the tags the combine lacks, by name; a name it has with different content conflicts.
   */
  private mergeTags(merge: IRootMerge): void {
    const { tags } = merge.run;
    const rootTags = merge.root.data.tags;
    if (rootTags === undefined || !this.referenceTargetService.isJsonArray(rootTags)) {
      return;
    }
    rootTags.forEach((tag, index) => {
      const rootPointer = this.specPointerService.format(['tags', String(index)]);
      const firstIndex = tags.findIndex((known) => this.hasSameName(known, tag));
      if (firstIndex === -1) {
        tags.push(tag);
        merge.keptSubtrees.push({
          rootPointer,
          combinedPointer: this.specPointerService.format(['tags', String(tags.length - 1)]),
        });
      } else if (!isDeepStrictEqual(tags[firstIndex], tag)) {
        const first = this.specPointerService.format(['tags', String(firstIndex)]);
        this.reportDifferingValue(merge, { first, second: rootPointer }, `tag at '${rootPointer}'`);
      }
    });
  }

  /**
   * Adds the other top-level keys the combine lacks; a key it has with a different value
   * conflicts.
   */
  private mergeExtraKeys(merge: IRootMerge): void {
    const { extraKeys } = merge.run;
    for (const [key, value] of Object.entries(merge.root.data)) {
      if (this.isHandledKey(key)) {
        continue;
      }
      const pointer = this.specPointerService.format([key]);
      if (!extraKeys.has(key)) {
        extraKeys.set(key, value);
        merge.keptSubtrees.push({ rootPointer: pointer, combinedPointer: pointer });
      } else if (!isDeepStrictEqual(extraKeys.get(key), value)) {
        this.reportDifferingValue(merge, { first: pointer, second: pointer }, `top-level '${key}'`);
      }
    }
  }

  /**
   * The `major.minor` of an `openapi` value, so `3.0.1` and `3.0.3` are one version.
   */
  private toMinorVersion(value: JsonValue | undefined): string {
    return typeof value === 'string' ? value.slice(0, 3) : '';
  }

  private hasSameName(known: JsonValue, tag: JsonValue): boolean {
    const { componentPlacementService } = this;
    return (
      componentPlacementService.isJsonObject(known) &&
      componentPlacementService.isJsonObject(tag) &&
      typeof tag.name === 'string' &&
      known.name === tag.name
    );
  }
}
