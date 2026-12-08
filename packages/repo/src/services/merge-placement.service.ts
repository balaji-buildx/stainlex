import type { IMergeInsertions } from '../interfaces/i-merge-insertions.js';
import type { IMergeNode } from '../interfaces/i-merge-node.js';
import type { IMergeScopeSides } from '../interfaces/i-merge-scope-sides.js';
import type { MergeOutlineService } from './merge-outline.service.js';

/**
 * Places the members only the non-skeleton side of an AST merge added (F37). Stainlex's own rule,
 * UNCONFIRMED against Stainless.
 *
 * @remarks
 * A member is placed by its *anchor*: the nearest member before it, in its own side's order, that
 * the skeleton has; or, when there is none, the nearest such member after it. It is placed only
 * when both of these hold:
 * - on its own side, nothing but whitespace and members the skeleton lacks lies between it and its
 *   anchor;
 * - on the skeleton, the text beside the anchor (after it, or before it), up to the next member the
 *   base also has, is the base's text there, so the skeleton added nothing where the member lands.
 *
 * Otherwise it is a conflict (P5). These conditions look only beside the anchor, so they do not see
 * a skeleton that moved the anchor, a statement or a shared sibling across the member; they are a
 * first filter, and `MergeSegmentService` is the guard of record that no member crossed a statement
 * or another member.
 */
export class MergePlacementService {
  /**
   * @param outlines - reads the texts the placement compares.
   */
  constructor(private readonly outlines: MergeOutlineService) {}

  /**
   * Settles the members only the secondary version has: the ones it added are queued by their
   * anchors; the ones the primary side deleted are dropped.
   *
   * @param sides - the three versions, with the skeleton as primary.
   * @param settled - receives the names of the members added or deleted.
   * @returns the queued units; or `null` when the primary side deleted a member the secondary side
   *   edited, or an added member cannot be placed.
   */
  planInsertions(sides: IMergeScopeSides, settled: string[]): IMergeInsertions | null {
    const baseMembers = this.outlines.indexMembers(sides.base);
    const primaryMembers = this.outlines.indexMembers(sides.primary);
    const insertions: IMergeInsertions = { after: new Map(), before: new Map() };
    for (const [index, member] of sides.secondary.children.entries()) {
      const base = baseMembers.get(member.declaration.key);
      if (primaryMembers.has(member.declaration.key)) {
        continue;
      }
      const isSettled =
        base === undefined
          ? this.placeAddition(sides, index, member, insertions)
          : this.outlines.readUnit(base) === this.outlines.readUnit(member);
      if (!isSettled) {
        return null;
      }
      settled.push(member.qualifiedName);
    }
    return insertions;
  }

  /**
   * Queues a member the secondary side added by its anchor, when it can be placed.
   *
   * @param sides - the three versions.
   * @param index - the member's place among the secondary version's members.
   * @param member - the member.
   * @param insertions - receives the unit.
   * @returns whether it was placed.
   */
  private placeAddition(
    sides: IMergeScopeSides,
    index: number,
    member: IMergeNode,
    insertions: IMergeInsertions,
  ): boolean {
    const previous = this.findAnchorIndex(sides, index, -1);
    const isAfter = previous >= 0;
    const anchorIndex = isAfter ? previous : this.findAnchorIndex(sides, index, 1);
    const anchor = sides.secondary.children[anchorIndex];
    if (anchor === undefined || !this.isPlaceable(sides, index, anchor, isAfter)) {
      return false;
    }
    const queue = isAfter ? insertions.after : insertions.before;
    const { key } = anchor.declaration;
    queue.set(key, [...(queue.get(key) ?? []), this.outlines.readUnit(member)]);
    return true;
  }

  /**
   * Checks both placement conditions for a member and its anchor.
   *
   * @param sides - the three versions.
   * @param index - the member's place among the secondary version's members.
   * @param anchor - the anchor, a secondary member the primary version also has.
   * @param isAfter - whether the member goes after the anchor (`false`: before it).
   * @returns whether, on the secondary side, only skipped units lie between the two, and the
   *   skeleton keeps the base's text beside the anchor.
   */
  private isPlaceable(
    sides: IMergeScopeSides,
    index: number,
    anchor: IMergeNode,
    isAfter: boolean,
  ): boolean {
    const anchorIndex = sides.secondary.children.indexOf(anchor);
    const [from, to] = isAfter ? [anchorIndex, index] : [index, anchorIndex];
    return (
      this.outlines.readGapsBetween(sides.secondary, from, to) === '' &&
      this.keepsSkeletonText(sides, anchor.declaration.key, isAfter)
    );
  }

  /**
   * Finds the nearest secondary member, in one direction, that the primary version also has.
   *
   * @param sides - the three versions.
   * @param index - where to start, exclusive.
   * @param step - `-1` to look before, `1` to look after.
   * @returns its index; or `-1` when there is none.
   */
  private findAnchorIndex(sides: IMergeScopeSides, index: number, step: number): number {
    const primaryMembers = this.outlines.indexMembers(sides.primary);
    const siblings = sides.secondary.children;
    for (
      let candidate = index + step;
      candidate >= 0 && candidate < siblings.length;
      candidate += step
    ) {
      const sibling = siblings[candidate];
      if (sibling !== undefined && primaryMembers.has(sibling.declaration.key)) {
        return candidate;
      }
    }
    return -1;
  }

  /**
   * Checks that the skeleton keeps the base's text beside an anchor, so it added nothing there.
   *
   * @param sides - the three versions.
   * @param anchorKey - the anchor's key.
   * @param isAfter - `true` for the text after the anchor, `false` for the text before it.
   * @returns whether the primary and base texts there are the same; `false` when the base lacks
   *   the anchor.
   */
  private keepsSkeletonText(sides: IMergeScopeSides, anchorKey: string, isAfter: boolean): boolean {
    const baseMembers = this.outlines.indexMembers(sides.base);
    const keptKeys = new Set(
      sides.primary.children
        .map((member) => member.declaration.key)
        .filter((key) => baseMembers.has(key)),
    );
    const baseText = this.readTextBeside(sides.base, anchorKey, keptKeys, isAfter);
    return (
      baseText !== null &&
      this.readTextBeside(sides.primary, anchorKey, keptKeys, isAfter) === baseText
    );
  }

  /**
   * Reads the text outside members beside a member, up to the next member in `keptKeys` (or the
   * declaration's own edge), leaving out the units of the members in between.
   *
   * @param node - the declaration.
   * @param key - the member's key.
   * @param keptKeys - the members the reading stops at.
   * @param isAfter - `true` to read after the member, `false` to read before it.
   * @returns the text; or `null` when the declaration lacks the member.
   */
  private readTextBeside(
    node: IMergeNode,
    key: string,
    keptKeys: ReadonlySet<string>,
    isAfter: boolean,
  ): string | null {
    const { children } = node;
    const index = children.findIndex((member) => member.declaration.key === key);
    const isKept = (member: IMergeNode): boolean => keptKeys.has(member.declaration.key);
    if (index < 0) {
      return null;
    }
    if (!isAfter) {
      return this.outlines.readGapsBetween(
        node,
        children.slice(0, index).findLastIndex(isKept),
        index,
      );
    }
    const offset = children.slice(index + 1).findIndex(isKept);
    return this.outlines.readGapsBetween(
      node,
      index,
      offset < 0 ? children.length : index + 1 + offset,
    );
  }
}
