import { extname } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';

import type { IConflictResolver } from '../interfaces/i-conflict-resolver.js';
import type { IConflictedPick } from '../interfaces/i-conflicted-pick.js';
import type { IMergeGrammarSource } from '../interfaces/i-merge-grammar-source.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';
import { AstMergeService } from './ast-merge.service.js';
import { DeclarationMergeService } from './declaration-merge.service.js';
import { MergeOutlineService } from './merge-outline.service.js';
import { MergePlacementService } from './merge-placement.service.js';
import { MergeSegmentService } from './merge-segment.service.js';

/**
 * Settles the files a cherry-pick left unmerged with the AST merge (F37's merge chain, between
 * task 558's conflict and task 564's review), choosing each file's grammar by its extension.
 *
 * @remarks
 * A grammar's WASM is loaded on the first conflict in a file it covers and kept for the process, so
 * a run with no conflict never loads one. A pick is settled all or none: when any file is not
 * covered by a grammar or the AST merge leaves it unresolved, every file goes to the conflict
 * review, and no `Repo/SemanticMergeApplied` is raised for the files that did merge.
 *
 * Go is not a per-path grammar: task 563's batch merge settles every conflicted `.go` file of a
 * package in one call, in the pick's checkout. Until it is wired here, no source covers `.go`, so
 * `canResolve` refuses it and a pick with an unmerged Go file goes to the review unchanged (P5).
 * The seam is {@link ConflictResolutionService.resolvePick}, which receives the whole pick and its
 * checkout directory.
 */
export class ConflictResolutionService {
  /** Merges one file declaration by declaration. */
  private readonly astMerge: AstMergeService;

  /** Each grammar loaded so far, by its source. */
  private readonly grammars = new Map<IMergeGrammarSource, Promise<IMergeGrammar>>();

  /**
   * @param sources - the grammars, each with the extensions it covers.
   */
  constructor(private readonly sources: readonly IMergeGrammarSource[]) {
    const outlines = new MergeOutlineService();
    this.astMerge = new AstMergeService(
      outlines,
      new DeclarationMergeService(outlines, new MergePlacementService(outlines)),
      new MergeSegmentService(outlines),
    );
  }

  /**
   * Makes the resolver for one target's integration.
   *
   * @param target - the output kind the clone holds, named on each note.
   * @param collector - receives `Repo/SemanticMergeApplied` for each file of a settled pick.
   * @returns the resolver the cherry-pick calls.
   */
  createResolver(target: string, collector: DiagnosticCollector): IConflictResolver {
    return {
      canResolve: (path) => this.findSource(path) !== undefined,
      resolve: (pick) => this.resolvePick(pick, target, collector),
    };
  }

  /**
   * Merges every file of a pick, raising the notes only when all of them merged.
   *
   * @param pick - the unmerged files, and the checkout they are in.
   * @param target - the output kind, for each request and note.
   * @param collector - receives the notes.
   * @returns each file's merged text by path; `null` when any file is not covered or stays
   *   unresolved.
   */
  private async resolvePick(
    { files }: IConflictedPick,
    target: string,
    collector: DiagnosticCollector,
  ): Promise<ReadonlyMap<string, string> | null> {
    const notes = new DiagnosticCollector(diagnosticCatalogue);
    const mergedByPath = new Map<string, string>();
    for (const { path, base, ours, theirs } of files) {
      const source = this.findSource(path);
      const grammar = source === undefined ? null : await this.loadGrammar(source);
      const merged =
        grammar === null
          ? null
          : this.astMerge.merge(grammar, { path, target, base, ours, theirs }, notes).merged;
      if (merged === null) {
        return null;
      }
      mergedByPath.set(path, merged);
    }
    for (const note of notes.list()) {
      collector.add(note);
    }
    return mergedByPath;
  }

  /**
   * Finds the grammar that covers a path.
   *
   * @param path - the repo-relative path.
   * @returns the source whose extensions hold the path's, compared lower-case; `undefined` when
   *   none does.
   */
  private findSource(path: string): IMergeGrammarSource | undefined {
    const extension = extname(path).toLowerCase();
    return this.sources.find((source) => source.extensions.includes(extension));
  }

  /**
   * Loads a grammar once and keeps it.
   *
   * @param source - the grammar's source.
   * @returns the grammar, ready to parse.
   */
  private loadGrammar(source: IMergeGrammarSource): Promise<IMergeGrammar> {
    const loaded = this.grammars.get(source) ?? source.load();
    this.grammars.set(source, loaded);
    return loaded;
  }
}
