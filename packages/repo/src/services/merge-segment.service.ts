import type { IMergeNode } from '../interfaces/i-merge-node.js';
import type { IMergeScopeSides } from '../interfaces/i-merge-scope-sides.js';
import type { MergeOutlineService } from './merge-outline.service.js';

/** Separates the parts of a segment's or a sequence's identity; NUL never occurs in an outlined file. */
const partSeparator = '\u0000';

/**
 * The AST merge's guard of record for position (F37, P5): no declaration or import crosses a
 * statement, and no statement is reordered, unless the side that made that change is the one the
 * result follows. Stainlex's own rule, UNCONFIRMED against Stainless.
 *
 * @remarks
 * Within each scope (the file, or a declaration with members), every run of text outside the
 * members that holds more than whitespace is a *statement*, known by its text and how many equal
 * texts come before it in that scope. A member's *segment* is the pair of statements around it: the
 * nearest before and the nearest after (or the scope's edge). A container's leading gap (its header
 * and any statements before its first member) and trailing gap (any statements after its last member
 * and its footer) are statements too, each known by its whole text: the port gives no boundary
 * between a header and the body statements after it, and treating the gap as one statement is the
 * only split that can never hide a body statement. The cost: when one side changes a container's
 * header or footer, a member the other side added beside that edge is refused (a review, never
 * lost code).
 *
 * The result is accepted only when, in every scope it has:
 * - every member sits in the segment both sides agree on: the side that alone changed it against the
 *   base (or alone added the member) decides, and a segment both changed differently is refused;
 * - the statements come in the order the side that alone changed it gave, by the same rule.
 *
 * It is checked on the result alone, after any rule produced it, so a gap in the placement rules
 * costs a review, never a silent move of custom code.
 */
export class MergeSegmentService {
  /**
   * @param outlines - reads the text outside members.
   */
  constructor(private readonly outlines: MergeOutlineService) {}

  /**
   * Checks the invariant on a merged file, scope by scope.
   *
   * @param sides - the base, ours (as primary) and theirs (as secondary), each the whole file.
   * @param result - the merged file's outline.
   * @returns whether every member and statement of the result sits where the sides agree.
   */
  keepsSegments(sides: IMergeScopeSides, result: IMergeNode): boolean {
    return this.keepsScope(sides.base, sides.primary, sides.secondary, result);
  }

  /**
   * Checks one scope and, recursively, its members.
   *
   * @param base - the base's version of the scope, if it has one.
   * @param ours - our version, if we have one.
   * @param theirs - their version, if they have one.
   * @param result - the result's version.
   * @returns whether the scope and every scope inside it pass.
   */
  private keepsScope(
    base: IMergeNode | undefined,
    ours: IMergeNode | undefined,
    theirs: IMergeNode | undefined,
    result: IMergeNode,
  ): boolean {
    const [baseSegments, ourSegments, theirSegments, resultSegments] = [
      base,
      ours,
      theirs,
      result,
    ].map((node) => this.readSegments(node));
    const [baseOrder, ourOrder, theirOrder] = [base, ours, theirs].map((node) =>
      node === undefined ? undefined : this.readStatements(node).join(partSeparator),
    );
    const membersAgree = result.children.every(({ declaration: { key } }) => {
      const agreed = this.pickAgreed(
        baseSegments?.get(key),
        ourSegments?.get(key),
        theirSegments?.get(key),
      );
      return agreed !== null && agreed === resultSegments?.get(key);
    });
    const statementsAgree =
      this.pickAgreed(baseOrder, ourOrder, theirOrder) ===
      this.readStatements(result).join(partSeparator);
    return membersAgree && statementsAgree && this.keepsMembers(base, ours, theirs, result);
  }

  /**
   * Checks every member of the result that is itself a scope.
   *
   * @param base - the base's version of the enclosing scope, if it has one.
   * @param ours - our version, if we have one.
   * @param theirs - their version, if they have one.
   * @param result - the result's version.
   * @returns whether every member scope passes.
   */
  private keepsMembers(
    base: IMergeNode | undefined,
    ours: IMergeNode | undefined,
    theirs: IMergeNode | undefined,
    result: IMergeNode,
  ): boolean {
    const [baseMembers, ourMembers, theirMembers] = [base, ours, theirs].map((node) =>
      this.outlines.indexMembers(node),
    );
    return result.children.every((member) => {
      const { key } = member.declaration;
      return (
        member.children.length === 0 ||
        this.keepsScope(baseMembers?.get(key), ourMembers?.get(key), theirMembers?.get(key), member)
      );
    });
  }

  /**
   * Reads each member's segment in a scope.
   *
   * @param node - the scope, if the side has it.
   * @returns the segment of each member, by key; `undefined` when the side lacks the scope.
   */
  private readSegments(node: IMergeNode | undefined): ReadonlyMap<string, string> | undefined {
    if (node === undefined) {
      return undefined;
    }
    const statements = this.readGapStatements(node);
    return new Map(
      node.children.map(({ declaration }, index) => {
        const before =
          statements.slice(0, index + 1).findLast((statement) => statement !== '') ?? '';
        const after = statements.slice(index + 1).find((statement) => statement !== '') ?? '';
        return [declaration.key, `${before}${partSeparator}${after}`];
      }),
    );
  }

  /**
   * Reads a scope's statements in order.
   *
   * @param node - the scope.
   * @returns each statement's identity.
   */
  private readStatements(node: IMergeNode): string[] {
    return this.readGapStatements(node).filter((statement) => statement !== '');
  }

  /**
   * Reads the identity of the statement in each gap of a scope: gap `g` lies before member `g`, and
   * the last one after the last member.
   *
   * @param node - the scope.
   * @returns one entry per gap: the statement's text and its occurrence among equal texts, or empty
   *   where the gap is only whitespace.
   */
  private readGapStatements(node: IMergeNode): string[] {
    const seen = new Map<string, number>();
    return Array.from({ length: node.children.length + 1 }, (_, gap) => {
      const text = this.outlines.readGapsBetween(node, gap - 1, gap).trim();
      if (text === '') {
        return '';
      }
      const occurrence = seen.get(text) ?? 0;
      seen.set(text, occurrence + 1);
      return `${text}${partSeparator}${String(occurrence)}`;
    });
  }

  /**
   * Applies "a side that alone changed it decides" to one value, where an absent value means the
   * side left it as the base had it (or, with no base, that the side does not have it).
   *
   * @param base - the base's value, if it has one.
   * @param ours - our value, if we have one.
   * @param theirs - their value, if they have one.
   * @returns the agreed value; or `null` when both changed it differently.
   */
  private pickAgreed(
    base: string | undefined,
    ours: string | undefined,
    theirs: string | undefined,
  ): string | null | undefined {
    const ourValue = ours ?? base;
    const theirValue = theirs ?? base;
    if (ourValue === theirValue || theirValue === base) {
      return ourValue;
    }
    return ourValue === base ? theirValue : null;
  }
}
