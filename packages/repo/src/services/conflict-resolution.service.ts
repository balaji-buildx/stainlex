import { extname, posix } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import type { IProcessRunner, IToolchain } from '@stainlex/writer-kit';

import type { IAstMergeRequest } from '../interfaces/i-ast-merge-request.js';
import type { IConflictResolution } from '../interfaces/i-conflict-resolution.js';
import type { IConflictResolver } from '../interfaces/i-conflict-resolver.js';
import type { IConflictedFile } from '../interfaces/i-conflicted-file.js';
import type { IConflictedPick } from '../interfaces/i-conflicted-pick.js';
import type { IGoPackageMergeScope } from '../interfaces/i-go-package-merge-scope.js';
import type { IMergeGrammarSource } from '../interfaces/i-merge-grammar-source.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';
import { AstMergeService } from './ast-merge.service.js';
import { DeclarationMergeService } from './declaration-merge.service.js';
import { GoAstMergeService } from './go-ast-merge.service.js';
import { MergeOutlineService } from './merge-outline.service.js';
import { MergePlacementService } from './merge-placement.service.js';
import { MergeSegmentService } from './merge-segment.service.js';

/** The extension of the files task 563's Go merge settles, a package at a time. */
const goExtension = '.go';

/**
 * Settles the files a cherry-pick left unmerged with the AST merge (F37's merge chain, between
 * task 558's conflict and task 564's review), choosing each file's grammar by its extension.
 *
 * @remarks
 * A grammar's WASM is loaded on the first conflict in a file it covers and kept for the process, so
 * a run with no conflict never loads one. A pick is settled all or none: when any file is not
 * covered by a grammar or the AST merge leaves it unresolved, every file goes to the conflict
 * review. The `Repo/SemanticMergeApplied` notes are returned, never recorded here: the merge chain
 * records them only once the pick has landed.
 *
 * Go is not a per-path grammar: the conflicted `.go` files are grouped by package directory, and
 * each package goes to task 563's `GoAstMergeService` in one call, in the pick's checkout, so its
 * gofmt and build checks see the package whole. The Go merge is loaded on the first Go conflict.
 * Its `Toolchain/VersionMismatch` Warning holds whether or not the pick lands, so it goes straight
 * to the run's collector; its notes are returned with the others.
 */
export class ConflictResolutionService {
  /** Merges one file declaration by declaration. */
  private readonly astMerge: AstMergeService;

  /** Each grammar loaded so far, by its source. */
  private readonly grammars = new Map<IMergeGrammarSource, Promise<IMergeGrammar>>();

  /** The Go merge, once a Go conflict loaded it. */
  private goMerge: Promise<GoAstMergeService> | null = null;

  /**
   * @param sources - the grammars, each with the extensions it covers.
   * @param toolchain - resolves the `go` executable the Go merge runs.
   * @param runner - runs `go` and `gofmt` for the Go merge, the one spawn path.
   */
  constructor(
    private readonly sources: readonly IMergeGrammarSource[],
    private readonly toolchain: IToolchain,
    private readonly runner: IProcessRunner,
  ) {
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
   * @param target - the output kind the clone holds, named on each diagnostic.
   * @param collector - receives what holds whether or not a pick lands: the Go merge's
   *   `Toolchain/VersionMismatch` Warning. The notes are never recorded here.
   * @returns the resolver the cherry-pick calls.
   */
  createResolver(target: string, collector: DiagnosticCollector): IConflictResolver {
    return {
      canResolve: (path) => this.isGo(path) || this.findSource(path) !== undefined,
      resolve: (pick) => this.resolvePick(pick, target, collector),
    };
  }

  /**
   * Merges every file of a pick, all or none: each grammar file on its own, then each package's Go
   * files in one Go merge, collecting a note for each file.
   *
   * @param pick - the unmerged files, and the checkout they are in.
   * @param target - the output kind, for each request and diagnostic.
   * @param collector - receives the Go merge's Warning.
   * @returns each file's merged text by path and the notes, unrecorded; `null` when any file is
   *   not covered or stays unresolved.
   */
  private async resolvePick(
    { checkoutDirectory, files }: IConflictedPick,
    target: string,
    collector: DiagnosticCollector,
  ): Promise<IConflictResolution | null> {
    const notes = new DiagnosticCollector(diagnosticCatalogue);
    const grammarFiles = files.filter(({ path }) => !this.isGo(path));
    const mergedByPath = await this.mergeGrammarFiles(grammarFiles, target, notes);
    if (mergedByPath === null) {
      return null;
    }
    const scope: IGoPackageMergeScope = { checkout: checkoutDirectory, target, notes, collector };
    for (const packageFiles of this.groupGoFilesByPackage(files)) {
      const merged = await this.mergeGoPackage(packageFiles, scope);
      if (merged === null) {
        return null;
      }
      merged.forEach((text, path) => mergedByPath.set(path, text));
    }
    return { mergedByPath, notes: notes.list() };
  }

  /**
   * Merges each file a grammar covers, one at a time.
   *
   * @param files - the unmerged files that are not Go.
   * @param target - the output kind, for each request and note.
   * @param notes - receives each file's note.
   * @returns each file's merged text by path; `null` when any file is not covered or stays
   *   unresolved.
   */
  private async mergeGrammarFiles(
    files: readonly IConflictedFile[],
    target: string,
    notes: DiagnosticCollector,
  ): Promise<Map<string, string> | null> {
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
    return mergedByPath;
  }

  /**
   * Merges one package's conflicted Go files in one Go merge. Its diagnostics are its notes when it
   * resolved; otherwise they can only be the Warning (the Go merge raises its notes only once every
   * check passed), which is recorded at once.
   *
   * @param files - the package's conflicted `.go` files.
   * @param scope - the checkout, the target, the pick's notes and the run's collector.
   * @returns each file's merged, formatted text by path; `null` when the Go merge did not resolve.
   * @throws ToolchainNotFoundException when Go is not installed (toolchains are required, D103).
   */
  private async mergeGoPackage(
    files: readonly IConflictedFile[],
    scope: IGoPackageMergeScope,
  ): Promise<ReadonlyMap<string, string> | null> {
    const goMerge = await this.loadGoMerge();
    const diagnostics = new DiagnosticCollector(diagnosticCatalogue);
    const requests = files.map(({ path, base, ours, theirs }): IAstMergeRequest => ({
      path,
      target: scope.target,
      base,
      ours,
      theirs,
    }));
    const { merged } = await goMerge.merge(
      { checkout: scope.checkout, files: requests },
      diagnostics,
    );
    const destination = merged === null ? scope.collector : scope.notes;
    diagnostics.list().forEach((diagnostic) => {
      destination.add(diagnostic);
    });
    return merged;
  }

  /**
   * Groups a pick's conflicted Go files by their package directory.
   *
   * @param files - the pick's unmerged files, in path order.
   * @returns each package's Go files, in path order; the packages in the order of their first file.
   */
  private groupGoFilesByPackage(files: readonly IConflictedFile[]): IConflictedFile[][] {
    const byPackage = new Map<string, IConflictedFile[]>();
    for (const file of files.filter(({ path }) => this.isGo(path))) {
      const directory = posix.dirname(file.path);
      byPackage.set(directory, [...(byPackage.get(directory) ?? []), file]);
    }
    return [...byPackage.values()];
  }

  /**
   * Tells whether a path is a Go file, which the Go merge settles.
   *
   * @param path - the repo-relative path.
   * @returns whether its extension is `.go`, compared lower-case.
   */
  private isGo(path: string): boolean {
    return extname(path).toLowerCase() === goExtension;
  }

  /**
   * Loads the Go merge once and keeps it.
   *
   * @returns the Go merge, its grammar loaded.
   */
  private loadGoMerge(): Promise<GoAstMergeService> {
    this.goMerge ??= GoAstMergeService.load(this.astMerge, this.toolchain, this.runner);
    return this.goMerge;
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
