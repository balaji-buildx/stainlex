import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, posix, resolve } from 'node:path';

import {
  DiagnosticCollector,
  diagnosticCatalogue,
  DiagnosticSeverity,
} from '@stainlex/diagnostics';
import {
  goGoldenToolchainVersion,
  type IProcessRunner,
  type IToolchain,
} from '@stainlex/writer-kit';

import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IAstMergeOutcome } from '../interfaces/i-ast-merge-outcome.js';
import type { IAstMergeRequest } from '../interfaces/i-ast-merge-request.js';
import type { IGoBuildOverlay } from '../interfaces/i-go-build-overlay.js';
import type { IGoMergeOutcome } from '../interfaces/i-go-merge-outcome.js';
import type { IGoMergeRequest } from '../interfaces/i-go-merge-request.js';
import type { IGoOverlayFile } from '../interfaces/i-go-overlay-file.js';
import type { AstMergeService } from './ast-merge.service.js';
import { GoCommandService } from './go-command.service.js';
import { GoMergeGrammar } from './go.merge-grammar.js';

/** The outcome of a Go merge left for the conflict review because a check failed. */
const conflictOutcome: IGoMergeOutcome = { verdict: AstMergeVerdict.conflict, merged: null };

/** The outcome of one file whose check failed. */
const fileConflictOutcome: IAstMergeOutcome = { verdict: AstMergeVerdict.conflict, merged: null };

/**
 * The Go AST merge (F37, M6 task 563): the AST merge with the Go grammar, then gofmt, then the
 * build checks, over every conflicted Go file of one cherry-pick, all or none.
 *
 * @remarks
 * - **The toolchain.** Every check runs on `goGoldenToolchainVersion` alone, so gofmt's bytes never
 *   depend on the machine (P3); another `go` raises `Toolchain/VersionMismatch` and is a conflict.
 * - **gofmt.** The splice unions imports without sorting them, so each merged file is formatted. So
 *   that gofmt touches only what the splice brought in, a custom version (`ours`) gofmt would
 *   change, a CRLF one included, is a conflict; and the safety rule and the position invariant run
 *   again on the formatted text, where any rejection is a conflict (controller ruling C1).
 * - **The build checks.** A re-parse cannot see an import left unused, or one the other side
 *   deleted while custom code still uses it. So the merged files are read through a build overlay
 *   (nothing is written to the checkout, P5, and a conflict marker the pick left there is never
 *   read): `go list` must build every merged file on the pinned platform (ruling C2), then `go vet`
 *   must pass. Either failing is a conflict.
 * - `Repo/SemanticMergeApplied` is raised for each file only once every check passed.
 * - The grammar is the service's own, so no Go file can be merged around these checks.
 */
export class GoAstMergeService {
  /**
   * @param astMerge - merges each file declaration by declaration.
   * @param grammar - the loaded Go grammar.
   * @param commands - runs `go` and `gofmt`.
   */
  private constructor(
    private readonly astMerge: AstMergeService,
    private readonly grammar: GoMergeGrammar,
    private readonly commands: GoCommandService,
  ) {}

  /**
   * Loads the pinned Go grammar WASM and builds the merge.
   *
   * @param astMerge - the AST merge.
   * @param toolchain - resolves the `go` executable.
   * @param runner - runs `go` and `gofmt`, the one spawn path.
   * @returns the Go merge.
   */
  static async load(
    astMerge: AstMergeService,
    toolchain: IToolchain,
    runner: IProcessRunner,
  ): Promise<GoAstMergeService> {
    const grammar = await GoMergeGrammar.load();
    return new GoAstMergeService(astMerge, grammar, new GoCommandService(toolchain, runner));
  }

  /**
   * Merges, formats and checks the Go files one cherry-pick left in conflict. The caller passes
   * every conflicted `.go` file of each package in one call: a sibling left out is read from disk.
   *
   * @param request - the checkout and the files, in their three versions.
   * @param collector - receives a `Repo/SemanticMergeApplied` Note per file when all resolve.
   * @returns `resolved` with each file's formatted text (an empty map for no files); otherwise the
   *   verdict of the first file the AST merge did not resolve, or `conflict` when a check failed.
   * @throws ToolchainNotFoundException when Go is not installed (toolchains are required, D103).
   */
  async merge(request: IGoMergeRequest, collector: DiagnosticCollector): Promise<IGoMergeOutcome> {
    if (request.files.length === 0) {
      return { verdict: AstMergeVerdict.resolved, merged: new Map() };
    }
    if (!(await this.runsGoldenToolchain(request, collector))) {
      return conflictOutcome;
    }
    const notes = new DiagnosticCollector(diagnosticCatalogue);
    const merged = new Map<string, string>();
    for (const file of request.files) {
      const outcome = await this.mergeFile(file, notes);
      if (outcome.merged === null) {
        return { verdict: outcome.verdict, merged: null };
      }
      merged.set(file.path, outcome.merged);
    }
    if (!(await this.passesBuildChecks(request.checkout, merged))) {
      return conflictOutcome;
    }
    notes.list().forEach((note) => {
      collector.add(note);
    });
    return { verdict: AstMergeVerdict.resolved, merged };
  }

  /**
   * Checks that the installed Go is the pinned one and ships `gofmt`, raising
   * `Toolchain/VersionMismatch` when it does not (phase 2 plan decision 11): gofmt's bytes and vet's
   * verdict hold only for that version, so no case falls back to a conflict silently.
   *
   * @param request - the checkout, and the files whose target the Warning names.
   * @param collector - receives the Warning.
   * @returns whether the toolchain is the pinned one, complete.
   */
  private async runsGoldenToolchain(
    request: IGoMergeRequest,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const problem = await this.findToolchainProblem(request.checkout);
    if (problem !== null) {
      collector.add({
        code: 'Toolchain/VersionMismatch',
        severity: DiagnosticSeverity.warning,
        message: `The Go AST merge needs ${goGoldenToolchainVersion} with gofmt, but ${problem}, so the conflicted Go files are left for the conflict review.`,
        location: { spec: null, config: null, surface: null },
        target: request.files[0]?.target ?? null,
        fix: null,
      });
    }
    return problem === null;
  }

  /**
   * Finds what keeps the installed Go from being the pinned, complete toolchain.
   *
   * @param checkout - the directory `go env` runs in.
   * @returns what is wrong, as the Warning words it; or `null` when nothing is.
   */
  private async findToolchainProblem(checkout: string): Promise<string | null> {
    const installedVersion = await this.commands.readVersion(checkout);
    if (installedVersion === null) {
      return 'the installed version is unreadable (`go env GOVERSION` failed)';
    }
    if (installedVersion !== goGoldenToolchainVersion) {
      return `${installedVersion} is installed`;
    }
    return this.commands.hasGofmt() ? null : '`gofmt` is missing beside the installed `go`';
  }

  /**
   * Merges one file and formats it, checking the custom version before and the result after.
   *
   * @param file - the file's path and three versions.
   * @param notes - receives the AST merge's Note.
   * @returns the formatted text; or the AST merge's verdict, or `conflict` when a check failed.
   */
  private async mergeFile(
    file: IAstMergeRequest,
    notes: DiagnosticCollector,
  ): Promise<IAstMergeOutcome> {
    if ((await this.commands.format(file.ours)) !== file.ours) {
      return fileConflictOutcome;
    }
    const outcome = this.astMerge.merge(this.grammar, file, notes);
    if (outcome.merged === null) {
      return outcome;
    }
    const formatted = await this.commands.format(outcome.merged);
    if (formatted === null || !this.astMerge.isSafeResult(this.grammar, file, formatted)) {
      return fileConflictOutcome;
    }
    return { verdict: AstMergeVerdict.resolved, merged: formatted };
  }

  /**
   * Checks that every merged file builds on the pinned platform and that its packages vet, reading
   * the merged text through an overlay.
   *
   * @param checkout - the checkout holding the module.
   * @param merged - each file's merged text by path relative to `checkout`.
   * @returns whether both checks passed.
   */
  private async passesBuildChecks(
    checkout: string,
    merged: ReadonlyMap<string, string>,
  ): Promise<boolean> {
    const overlayDirectory = await mkdtemp(join(tmpdir(), 'stainlex-go-merge-'));
    try {
      const files = [...merged].map(([path, content], index): IGoOverlayFile => ({
        original: resolve(checkout, path),
        copy: join(overlayDirectory, `${index}-${basename(path)}`),
        content,
      }));
      const overlayPath = await this.writeOverlay(overlayDirectory, files);
      const packages = this.listPackages(merged);
      const built = await this.commands.listBuiltFiles(checkout, overlayPath, packages);
      const isEveryFileBuilt = built !== null && files.every(({ original }) => built.has(original));
      return isEveryFileBuilt && (await this.commands.vet(checkout, overlayPath, packages));
    } finally {
      await rm(overlayDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Writes each merged file and the overlay that reads it in place of the checkout's file.
   *
   * @param directory - a scratch directory for the overlay.
   * @param files - each merged file, with the path it replaces and the path it is copied to.
   * @returns the overlay file's path.
   */
  private async writeOverlay(directory: string, files: readonly IGoOverlayFile[]): Promise<string> {
    await Promise.all(files.map(({ copy, content }) => writeFile(copy, content)));
    const overlay: IGoBuildOverlay = {
      Replace: Object.fromEntries(files.map(({ original, copy }) => [original, copy])),
    };
    const overlayPath = join(directory, 'overlay.json');
    await writeFile(overlayPath, JSON.stringify(overlay));
    return overlayPath;
  }

  /**
   * Lists the packages that hold the merged files, as `go` patterns.
   *
   * @param merged - each file's merged text by POSIX path relative to the checkout.
   * @returns each package directory once, `./`-relative, sorted.
   */
  private listPackages(merged: ReadonlyMap<string, string>): string[] {
    const directories = new Set([...merged.keys()].map((path) => posix.dirname(path)));
    return [...directories].map((directory) => `./${directory}`).sort();
  }
}
