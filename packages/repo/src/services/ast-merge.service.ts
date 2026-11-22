import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IAstMergeOutcome } from '../interfaces/i-ast-merge-outcome.js';
import type { IAstMergeRequest } from '../interfaces/i-ast-merge-request.js';
import type { IMergeNode } from '../interfaces/i-merge-node.js';
import type { IMergeScopeSides } from '../interfaces/i-merge-scope-sides.js';
import type { ITree } from '../interfaces/i-tree.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';
import { DeclarationMergeService } from './declaration-merge.service.js';
import { MergeOutlineService } from './merge-outline.service.js';
import { MergePlacementService } from './merge-placement.service.js';
import { MergeSegmentService } from './merge-segment.service.js';

/** Nothing marked: an order signature reduced to the text outside the members. */
const noMarkers: ReadonlyMap<string, string> = new Map();

/**
 * The AST merge (F37's merge chain, step 2): settles a file the cherry-pick left in conflict
 * declaration by declaration, or leaves it for the conflict review.
 *
 * @remarks
 * The rules are {@link DeclarationMergeService}'s. Whatever they produce must then pass the safety
 * rule, checked on the result alone: it re-parses with no `ERROR` node, and it keeps every
 * declaration either side changed, with that side's text, drops every declaration either side
 * deleted, and keeps every declaration both sides agree on; and every declaration, import and
 * statement sits where the sides agree relative to the statements, and every pair of declarations
 * comes in the order the sides agree on ({@link MergeSegmentService}, the guard of record for
 * position). Otherwise the file is returned
 * unresolved, so a gap in the rules costs a review, never custom code (P5). The rules and the
 * safety rule's checks beyond the `ERROR` re-parse are stainlex's own, UNCONFIRMED against
 * Stainless.
 */
export class AstMergeService {
  /**
   * @param outlines - parses each version into declarations.
   * @param declarations - settles the declarations 3-way.
   * @param segments - checks that nothing crossed a statement or a declaration against the sides'
   *   agreement.
   */
  constructor(
    private readonly outlines: MergeOutlineService,
    private readonly declarations: DeclarationMergeService,
    private readonly segments: MergeSegmentService,
  ) {}

  /**
   * Builds the AST merge with its rules, its placement and its position invariant, sharing one
   * outline service: the graph the merge chain's conflict resolution uses.
   *
   * @returns the AST merge, ready for any grammar.
   */
  static create(): AstMergeService {
    const outlines = new MergeOutlineService();
    return new AstMergeService(
      outlines,
      new DeclarationMergeService(outlines, new MergePlacementService(outlines)),
      new MergeSegmentService(outlines),
    );
  }

  /**
   * Merges one conflicted file and, when it is resolved, raises `Repo/SemanticMergeApplied`.
   *
   * @param grammar - the file's language.
   * @param request - the file's path, its target and its three versions.
   * @param collector - receives the Note naming the file and the declarations settled.
   * @returns the verdict, and the merged text when it is `resolved`: otherwise a version could not
   *   be outlined, the rules found a conflict, or the result failed the safety rule, and the file is
   *   left for the conflict review.
   */
  merge<TTree extends ITree>(
    grammar: IMergeGrammar<TTree>,
    request: IAstMergeRequest,
    collector: DiagnosticCollector,
  ): IAstMergeOutcome {
    const base = this.outlines.buildOutline(grammar, request.base);
    const ours = this.outlines.buildOutline(grammar, request.ours);
    const theirs = this.outlines.buildOutline(grammar, request.theirs);
    if (base === null || ours === null || theirs === null) {
      return { verdict: AstMergeVerdict.inputRejected, merged: null };
    }
    const settled: string[] = [];
    const merged = this.declarations.mergeScope(base, ours, theirs, settled);
    if (merged === null) {
      return { verdict: AstMergeVerdict.conflict, merged: null };
    }
    if (!this.passesSafetyRule(grammar, merged, { base, primary: ours, secondary: theirs })) {
      return { verdict: AstMergeVerdict.unsafeResult, merged: null };
    }
    const settledText =
      settled.length === 0
        ? 'in its text outside declarations'
        : `by declaration: ${settled.join(', ')}`;
    collector.add({
      code: 'Repo/SemanticMergeApplied',
      severity: DiagnosticSeverity.note,
      message: `The ${grammar.language} AST merge resolved the conflict in '${request.path}' ${settledText}.`,
      location: { spec: null, config: null, surface: null },
      target: request.target,
      fix: null,
    });
    return { verdict: AstMergeVerdict.resolved, merged };
  }

  /**
   * Checks the safety rule, the position invariant included, on a text a caller derived from a
   * resolved merge, such as the merged file after a formatter ran over it (the Go merge, task 563).
   *
   * @param grammar - the file's language.
   * @param request - the file's three versions.
   * @param result - the derived text.
   * @returns whether every version outlines and the text passes the rule as `merge`'s result must.
   */
  isSafeResult<TTree extends ITree>(
    grammar: IMergeGrammar<TTree>,
    request: IAstMergeRequest,
    result: string,
  ): boolean {
    const base = this.outlines.buildOutline(grammar, request.base);
    const primary = this.outlines.buildOutline(grammar, request.ours);
    const secondary = this.outlines.buildOutline(grammar, request.theirs);
    return (
      base !== null &&
      primary !== null &&
      secondary !== null &&
      this.passesSafetyRule(grammar, result, { base, primary, secondary })
    );
  }

  /**
   * Checks the safety rule on a merged file.
   *
   * @param grammar - the file's language.
   * @param merged - the merged text.
   * @param sides - the base, ours (as primary) and theirs (as secondary).
   * @returns whether the result parses cleanly, keeps both sides' changes, and keeps every member
   *   and statement where the sides agree.
   */
  private passesSafetyRule<TTree extends ITree>(
    grammar: IMergeGrammar<TTree>,
    merged: string,
    sides: IMergeScopeSides,
  ): boolean {
    const result = this.outlines.buildOutline(grammar, merged);
    return (
      result !== null &&
      this.keepsSide(sides.base, sides.primary, sides.secondary, result) &&
      this.keepsSide(sides.base, sides.secondary, sides.primary, result) &&
      this.segments.keepsSegments(sides, result)
    );
  }

  /**
   * Checks that the result keeps one side's version of a declaration where it must.
   *
   * @param base - the base version, if it has the declaration.
   * @param side - the side's version.
   * @param other - the other side's version, if it has the declaration.
   * @param result - the result's version, if it has the declaration.
   * @returns `true` when the side left the declaration as the base had it and the other side does
   *   not agree with it; otherwise whether the result holds the side's text (for a declaration
   *   with members: its own text, and recursively its members).
   */
  private keepsSide(
    base: IMergeNode | undefined,
    side: IMergeNode,
    other: IMergeNode | undefined,
    result: IMergeNode | undefined,
  ): boolean {
    const text = this.outlines.readText(side);
    const isAgreed = this.readsAs(other, text);
    if (!isAgreed && this.readsAs(base, text)) {
      return true;
    }
    if (result === undefined) {
      return false;
    }
    if (isAgreed || side.children.length === 0) {
      return this.outlines.readText(result) === text;
    }
    return this.keepsOwnText(base, side, result) && this.keepsMembers(base, side, other, result);
  }

  /**
   * Checks a declaration's text outside its members.
   *
   * @param base - the base version, if it has the declaration.
   * @param side - the side's version.
   * @param result - the result's version.
   * @returns whether the side left it as the base had it, or the result has the side's.
   */
  private keepsOwnText(
    base: IMergeNode | undefined,
    side: IMergeNode,
    result: IMergeNode,
  ): boolean {
    const ownText = this.outlines.readSignature(side, noMarkers);
    return (
      (base !== undefined && this.outlines.readSignature(base, noMarkers) === ownText) ||
      this.outlines.readSignature(result, noMarkers) === ownText
    );
  }

  /**
   * Checks a declaration's members: each is kept, and none the side deleted is left in.
   *
   * @param base - the base version, if it has the declaration.
   * @param side - the side's version.
   * @param other - the other side's version, if it has the declaration.
   * @param result - the result's version.
   * @returns whether every member passes.
   */
  private keepsMembers(
    base: IMergeNode | undefined,
    side: IMergeNode,
    other: IMergeNode | undefined,
    result: IMergeNode,
  ): boolean {
    const baseMembers = this.outlines.indexMembers(base);
    const sideMembers = this.outlines.indexMembers(side);
    const otherMembers = this.outlines.indexMembers(other);
    const resultMembers = this.outlines.indexMembers(result);
    const deletedKeys = [...baseMembers.keys()].filter((key) => !sideMembers.has(key));
    return (
      side.children.every((member) => {
        const { key } = member.declaration;
        return this.keepsSide(
          baseMembers.get(key),
          member,
          otherMembers.get(key),
          resultMembers.get(key),
        );
      }) && deletedKeys.every((key) => !resultMembers.has(key))
    );
  }

  /**
   * Tells whether a version of a declaration exists and has a given text.
   *
   * @param node - the version, if there is one.
   * @param text - the text.
   * @returns whether the version exists with exactly that text.
   */
  private readsAs(node: IMergeNode | undefined, text: string): boolean {
    return node !== undefined && this.outlines.readText(node) === text;
  }
}
