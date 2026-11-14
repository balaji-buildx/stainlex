import type { IMergeNode } from '../interfaces/i-merge-node.js';
import type { IMergeScopePlan } from '../interfaces/i-merge-scope-plan.js';
import type { IMergeScopeSides } from '../interfaces/i-merge-scope-sides.js';
import type { MergeOutlineService } from './merge-outline.service.js';
import type { MergePlacementService } from './merge-placement.service.js';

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
 *   comments) and the place of every member all three versions have are compared together. A side
 *   that alone changed them gives the skeleton the other side's changes are spliced into; when both
 *   changed them differently, it is a conflict. Imports are a set: each shared import counts there
 *   by its place among the other text, not by which import it is, so a reorder within a run of
 *   imports leaves that comparison alone. The skeleton keeps its import order, so the other side's
 *   import order must be the base's or the skeleton's, or it is a conflict.
 * - **Placement** of a member only the non-skeleton side added is {@link MergePlacementService}'s.
 * - Any conflict leaves the whole file unresolved, never guessed (P5).
 */
export class DeclarationMergeService {
  /**
   * @param outlines - reads the texts the merge compares.
   * @param placements - places the members only the non-skeleton side added.
   */
  constructor(
    private readonly outlines: MergeOutlineService,
    private readonly placements: MergePlacementService,
  ) {}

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
    const markers = new Map(
      ours.children
        .filter(
          ({ declaration }) =>
            baseMembers.has(declaration.key) && theirMembers.has(declaration.key),
        )
        .map(({ declaration, isImport }) => [declaration.key, isImport ? '' : declaration.key]),
    );
    const [baseSignature, ourSignature, theirSignature] = [base, ours, theirs].map((node) =>
      this.outlines.readSignature(node, markers),
    );
    let sides: IMergeScopeSides | null = null;
    if (ourSignature === theirSignature || theirSignature === baseSignature) {
      sides = { base, primary: ours, secondary: theirs };
    } else if (ourSignature === baseSignature) {
      sides = { base, primary: theirs, secondary: ours };
    }
    return sides !== null && this.keepsImportOrder(sides, markers) ? sides : null;
  }

  /**
   * Checks that the skeleton's order of the shared imports loses no change: the other side's order
   * is the base's or the skeleton's.
   *
   * @param sides - the three versions, with the skeleton as primary.
   * @param markers - the shared members' markers, by key; an import's is empty.
   * @returns whether the skeleton's import order can stand.
   */
  private keepsImportOrder(sides: IMergeScopeSides, markers: ReadonlyMap<string, string>): boolean {
    const [baseOrder, primaryOrder, secondaryOrder] = [
      sides.base,
      sides.primary,
      sides.secondary,
    ].map((node) =>
      JSON.stringify(
        node.children
          .map(({ declaration }) => declaration.key)
          .filter((key) => markers.get(key) === ''),
      ),
    );
    return secondaryOrder === baseOrder || secondaryOrder === primaryOrder;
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
    const insertions = this.placements.planInsertions(sides, settled);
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
   * Splices the settled members and the queued insertions into the primary version's text.
   *
   * @param primary - the skeleton.
   * @param plan - each member's unit and the insertions.
   * @returns the merged text, from the declaration's start to its end.
   */
  private splice(primary: IMergeNode, plan: IMergeScopePlan): string {
    const { source, declaration, children } = primary;
    let text = '';
    let cursor = declaration.start;
    for (const member of children) {
      const { key } = member.declaration;
      text += source.slice(cursor, member.unitStart);
      text += (plan.insertions.before.get(key) ?? []).join('');
      text += (plan.units.get(key) ?? '') + (plan.insertions.after.get(key) ?? []).join('');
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
