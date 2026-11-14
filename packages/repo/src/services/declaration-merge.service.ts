import type { IMergeNode } from '../interfaces/i-merge-node.js';
import type { IMergeScopePlan } from '../interfaces/i-merge-scope-plan.js';
import type { IMergeScopeSides } from '../interfaces/i-merge-scope-sides.js';
import type { MergeOutlineService } from './merge-outline.service.js';

/**
 * Settles one declaration, or the whole file, 3-way, member by member, and splices the result from
 * the original text (F37, the AST merge). Stainlex's own rules, UNCONFIRMED against Stainless,
 * whose semantic merge publishes no method.
 *
 * @remarks
 * - **Per member**, compared by unit (its text and the whitespace before it), byte for byte: a
 *   side that alone changed it wins; an identical change is taken once; a member one side deleted
 *   and the other left alone is deleted; a member deleted on one side and edited on the other, or
 *   added on both with different text, is a conflict. A member both sides changed differently is
 *   settled the same way one level down, which for a member with no members of its own is a
 *   conflict.
 * - **The text outside the members** (a class's own header and braces, the file's statements and
 *   comments) and the order of the members both versions kept are compared together, with imports
 *   left out, because imports are a set. A side that alone changed them gives the skeleton the
 *   other side's changes are spliced into; when both changed them differently, it is a conflict.
 * - **Placement.** A member only the other side added goes right after the nearest member before
 *   it, in that side's order, that the skeleton has; when nothing comes before it, before the
 *   skeleton's first member. It is placed only when, on its own side, nothing but whitespace lies
 *   between it and the neighbour it is placed by; otherwise it is a conflict, because placing it
 *   would move it across a statement or comment.
 * - Any conflict leaves the whole file unresolved, never guessed (P5).
 */
export class DeclarationMergeService {
  /**
   * @param outlines - reads the texts the merge compares.
   */
  constructor(private readonly outlines: MergeOutlineService) {}

  /**
   * Settles a declaration, or the whole file, from its three versions.
   *
   * @param base - the version on the previous generated commit.
   * @param ours - the version on the integrated branch; it wins the skeleton when neither side's
   *   text outside the members changed.
   * @param theirs - the version on the new generated commit.
   * @param settled - receives the qualified name of each declaration a side changed, in the order
   *   settled.
   * @returns the merged text of the declaration, from its start to its end; or `null` on a
   *   conflict.
   */
  mergeScope(
    base: IMergeNode,
    ours: IMergeNode,
    theirs: IMergeNode,
    settled: string[],
  ): string | null {
    const sides = this.chooseSkeleton(base, ours, theirs);
    const plan = sides === null ? null : this.planScope(sides, settled);
    return sides === null || plan === null ? null : this.splice(sides.primary, plan);
  }

  /**
   * Chooses the version whose text outside the members, and order of shared members, the result
   * keeps.
   *
   * @param base - the base version.
   * @param ours - our version, preferred.
   * @param theirs - their version.
   * @returns the sides, with the skeleton as primary; or `null` when both changed it differently.
   */
  private chooseSkeleton(
    base: IMergeNode,
    ours: IMergeNode,
    theirs: IMergeNode,
  ): IMergeScopeSides | null {
    const baseMembers = this.outlines.indexMembers(base);
    const theirMembers = this.outlines.indexMembers(theirs);
    const sharedKeys = new Set(
      ours.children
        .filter((member) => !member.isImport)
        .map((member) => member.declaration.key)
        .filter((key) => baseMembers.has(key) && theirMembers.has(key)),
    );
    const [baseSignature, ourSignature, theirSignature] = [base, ours, theirs].map((node) =>
      this.outlines.readSignature(node, sharedKeys),
    );
    if (ourSignature === theirSignature || theirSignature === baseSignature) {
      return { base, primary: ours, secondary: theirs };
    }
    return ourSignature === baseSignature ? { base, primary: theirs, secondary: ours } : null;
  }

  /**
   * Settles every member of the scope.
   *
   * @param sides - the three versions, with the skeleton as primary.
   * @param settled - receives the names of the members a side changed.
   * @returns what to splice into the primary version; or `null` on a conflict.
   */
  private planScope(sides: IMergeScopeSides, settled: string[]): IMergeScopePlan | null {
    const baseMembers = this.outlines.indexMembers(sides.base);
    const secondaryMembers = this.outlines.indexMembers(sides.secondary);
    const units = new Map<string, string>();
    for (const member of sides.primary.children) {
      const { key } = member.declaration;
      const unit = this.settleMember(
        baseMembers.get(key),
        member,
        secondaryMembers.get(key),
        settled,
      );
      if (unit === null) {
        return null;
      }
      units.set(key, unit);
    }
    const insertions = this.planInsertions(sides, settled);
    return insertions === null ? null : { units, insertions };
  }

  /**
   * Settles one member the primary version has.
   *
   * @param base - the base version's member, if it has one.
   * @param primary - the primary version's member.
   * @param secondary - the secondary version's member, if it has one.
   * @param settled - receives the member's name when a side changed it.
   * @returns the unit it becomes, empty when the secondary side deleted it; or `null` on a conflict.
   */
  private settleMember(
    base: IMergeNode | undefined,
    primary: IMergeNode,
    secondary: IMergeNode | undefined,
    settled: string[],
  ): string | null {
    const unit = this.outlines.readUnit(primary);
    const baseUnit = base === undefined ? undefined : this.outlines.readUnit(base);
    const secondaryUnit = secondary === undefined ? undefined : this.outlines.readUnit(secondary);
    if (baseUnit === unit && secondaryUnit === unit) {
      return unit;
    }
    settled.push(primary.qualifiedName);
    if (base === undefined || secondary === undefined) {
      return this.settleAddOrDelete(unit, baseUnit, secondaryUnit);
    }
    return (
      this.pickChanged(this.outlines.readUnit(base), unit, this.outlines.readUnit(secondary)) ??
      this.mergeMember(base, primary, secondary, settled)
    );
  }

  /**
   * Settles a member missing from the base or the secondary version.
   *
   * @param unit - the primary version's unit.
   * @param baseUnit - the base version's unit, if it has the member.
   * @param secondaryUnit - the secondary version's unit, if it has the member.
   * @returns the primary unit when it alone added the member or both added it identically; empty
   *   when the secondary side deleted it unedited; otherwise `null`.
   */
  private settleAddOrDelete(
    unit: string,
    baseUnit: string | undefined,
    secondaryUnit: string | undefined,
  ): string | null {
    if (baseUnit === undefined) {
      return secondaryUnit === undefined || secondaryUnit === unit ? unit : null;
    }
    return baseUnit === unit ? '' : null;
  }

  /**
   * Settles a member both sides changed differently, one level down, keeping the whitespace before
   * it from the side that alone changed it.
   *
   * @param base - the base version's member.
   * @param primary - the primary version's member.
   * @param secondary - the secondary version's member.
   * @param settled - receives the names of its members a side changed.
   * @returns the merged unit; or `null` on a conflict.
   */
  private mergeMember(
    base: IMergeNode,
    primary: IMergeNode,
    secondary: IMergeNode,
    settled: string[],
  ): string | null {
    const lead = this.pickChanged(
      this.outlines.readLead(base),
      this.outlines.readLead(primary),
      this.outlines.readLead(secondary),
    );
    const text = lead === null ? null : this.mergeScope(base, primary, secondary, settled);
    return lead === null || text === null ? null : lead + text;
  }

  /**
   * Places the members only the secondary version has.
   *
   * @param sides - the three versions.
   * @param settled - receives the names of the members added or deleted.
   * @returns the units to insert, by the primary member they follow; or `null` when the primary
   *   side deleted a member the secondary side edited, or an added member cannot be placed without
   *   moving it across text outside the members.
   */
  private planInsertions(sides: IMergeScopeSides, settled: string[]): Map<string, string[]> | null {
    const baseMembers = this.outlines.indexMembers(sides.base);
    const primaryMembers = this.outlines.indexMembers(sides.primary);
    const insertions = new Map<string, string[]>();
    let anchor = '';
    for (const [index, member] of sides.secondary.children.entries()) {
      const base = baseMembers.get(member.declaration.key);
      if (primaryMembers.has(member.declaration.key)) {
        anchor = member.declaration.key;
        continue;
      }
      const unit =
        base === undefined
          ? this.readAttachedUnit(sides.secondary.children, index, member, anchor)
          : this.readDeletedUnit(base, member);
      if (unit === null) {
        return null;
      }
      settled.push(member.qualifiedName);
      this.addInsertion(insertions, anchor, unit);
    }
    return insertions;
  }

  /**
   * Settles a member the primary side deleted.
   *
   * @param base - the base version's member.
   * @param member - the secondary version's member.
   * @returns empty (nothing to insert) when the secondary side left it as the base had it;
   *   otherwise `null`, a delete versus an edit.
   */
  private readDeletedUnit(base: IMergeNode, member: IMergeNode): string | null {
    return this.outlines.readUnit(base) === this.outlines.readUnit(member) ? '' : null;
  }

  /**
   * Reads the unit of a member only the secondary side added, when it can be placed by its anchor:
   * in the secondary version, nothing but whitespace lies between it and the neighbour it is placed
   * by (the previous sibling, or for a member placed first, the next one). Otherwise placing it
   * would move it across a statement or comment, which can change what the code does.
   *
   * @param siblings - the secondary version's members.
   * @param index - the member's place among them.
   * @param member - the member.
   * @param anchor - the primary member it follows; empty for before the first.
   * @returns the unit; or `null` when it cannot be placed.
   */
  private readAttachedUnit(
    siblings: readonly IMergeNode[],
    index: number,
    member: IMergeNode,
    anchor: string,
  ): string | null {
    const isPlacedFirst = anchor === '';
    const neighbour = siblings[isPlacedFirst ? index + 1 : index - 1];
    if (neighbour === undefined) {
      return null;
    }
    const between = isPlacedFirst
      ? member.source.slice(member.declaration.end, neighbour.unitStart)
      : member.source.slice(neighbour.declaration.end, member.unitStart);
    return between === '' ? this.outlines.readUnit(member) : null;
  }

  /**
   * Queues a unit after an anchor; an empty unit (a member the primary side deleted) adds nothing.
   *
   * @param insertions - the queue, by anchor.
   * @param anchor - the primary member the unit follows; empty for before the first.
   * @param unit - the unit.
   */
  private addInsertion(insertions: Map<string, string[]>, anchor: string, unit: string): void {
    if (unit !== '') {
      insertions.set(anchor, [...(insertions.get(anchor) ?? []), unit]);
    }
  }

  /**
   * Splices the settled members into the primary version's text.
   *
   * @param primary - the skeleton.
   * @param plan - each member's unit and the insertions.
   * @returns the merged text; or `null` when there is something to insert but no member to place it
   *   by.
   */
  private splice(primary: IMergeNode, plan: IMergeScopePlan): string | null {
    const { source, declaration, children } = primary;
    if (children.length === 0) {
      return plan.insertions.size === 0 ? this.outlines.readText(primary) : null;
    }
    let text = '';
    let cursor = declaration.start;
    for (const [index, member] of children.entries()) {
      const { key } = member.declaration;
      text += source.slice(cursor, member.unitStart);
      text += (index === 0 ? (plan.insertions.get('') ?? []) : []).join('');
      text += (plan.units.get(key) ?? '') + (plan.insertions.get(key) ?? []).join('');
      cursor = member.declaration.end;
    }
    return text + source.slice(cursor, declaration.end);
  }

  /**
   * Applies "a side that alone changed it wins" to one text.
   *
   * @param base - the base text.
   * @param primary - the primary text.
   * @param secondary - the secondary text.
   * @returns the text the rule picks; or `null` when both changed it differently.
   */
  private pickChanged(base: string, primary: string, secondary: string): string | null {
    if (secondary === base || secondary === primary) {
      return primary;
    }
    return primary === base ? secondary : null;
  }
}
