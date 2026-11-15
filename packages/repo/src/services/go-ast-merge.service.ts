import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, posix } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import {
  FormatterFailedException,
  type IFormatter,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';

import {
  goCheckEnvironment,
  goCheckOutputLimitChars,
  goCheckTimeoutMs,
} from '../constants/go-merge-check.constant.js';
import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IGoBuildOverlay } from '../interfaces/i-go-build-overlay.js';
import type { IGoMergeOutcome } from '../interfaces/i-go-merge-outcome.js';
import type { IGoMergeRequest } from '../interfaces/i-go-merge-request.js';
import type { AstMergeService } from './ast-merge.service.js';
import type { GoMergeGrammar } from './go.merge-grammar.js';

/** The outcome of a Go merge left for the conflict review because a check failed. */
const conflictOutcome: IGoMergeOutcome = { verdict: AstMergeVerdict.conflict, merged: null };

/**
 * The Go AST merge (F37, M6 task 563): the AST merge with the Go grammar, then gofmt, then
 * `go vet`, over the Go files of one cherry-pick, all or none.
 *
 * @remarks
 * - The splice unions the imports each side added without sorting them, so each merged file goes
 *   through the `IFormatter` gofmt adapter afterwards.
 * - A re-parse cannot see an import left unused, or one the other side deleted while custom code
 *   still uses it; both are compile errors. So the merged files are vetted together, in the
 *   checkout, through a build overlay (`go vet -overlay`), which reads them in place of the files on
 *   disk: nothing is written to the checkout (P5), and a conflict marker the pick left there is never
 *   read. A failed vet, or a file gofmt rejects, is a conflict (controller, 2026-11-14).
 * - `Repo/SemanticMergeApplied` is raised for each file only once every file passed both checks.
 */
export class GoAstMergeService {
  /**
   * @param astMerge - merges each file declaration by declaration.
   * @param formatter - the gofmt adapter.
   * @param toolchain - resolves the `go` executable.
   * @param runner - runs `go vet`, the one spawn path.
   */
  constructor(
    private readonly astMerge: AstMergeService,
    private readonly formatter: IFormatter,
    private readonly toolchain: IToolchain,
    private readonly runner: IProcessRunner,
  ) {}

  /**
   * Merges, formats and vets the Go files one cherry-pick left in conflict.
   *
   * @param grammar - the loaded Go grammar.
   * @param request - the checkout and the files, in their three versions.
   * @param collector - receives a `Repo/SemanticMergeApplied` Note per file when all resolve.
   * @returns `resolved` with each file's formatted text; otherwise the first file the AST merge
   *   did not resolve, its verdict, or `conflict` when gofmt or `go vet` failed.
   * @throws ToolchainNotFoundException when Go is not installed (toolchains are required, D103).
   */
  async merge(
    grammar: GoMergeGrammar,
    request: IGoMergeRequest,
    collector: DiagnosticCollector,
  ): Promise<IGoMergeOutcome> {
    const notes = new DiagnosticCollector(diagnosticCatalogue);
    const merged = new Map<string, string>();
    for (const file of request.files) {
      const outcome = this.astMerge.merge(grammar, file, notes);
      if (outcome.merged === null) {
        return { verdict: outcome.verdict, merged: null };
      }
      const formatted = await this.formatOrNull(file.path, outcome.merged);
      if (formatted === null) {
        return conflictOutcome;
      }
      merged.set(file.path, formatted);
    }
    if (!(await this.passesVet(request.checkout, merged))) {
      return conflictOutcome;
    }
    for (const note of notes.list()) {
      collector.add(note);
    }
    return { verdict: AstMergeVerdict.resolved, merged };
  }

  /**
   * Formats one merged file with gofmt.
   *
   * @param path - the file's path.
   * @param content - the merged text.
   * @returns the formatted text; or `null` when gofmt rejects it.
   */
  private async formatOrNull(path: string, content: string): Promise<string | null> {
    try {
      return (await this.formatter.format({ path, content })).content;
    } catch (error) {
      if (error instanceof FormatterFailedException) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Vets the packages that hold the merged files, reading the merged text through an overlay.
   *
   * @param checkout - the checkout holding the module.
   * @param merged - each file's merged text by path relative to `checkout`.
   * @returns whether `go vet` ran to the end and reported nothing.
   */
  private async passesVet(checkout: string, merged: ReadonlyMap<string, string>): Promise<boolean> {
    const overlayDirectory = await mkdtemp(join(tmpdir(), 'stainlex-go-merge-'));
    try {
      const overlayPath = await this.writeOverlay(overlayDirectory, checkout, merged);
      const outcome = await this.runner.run({
        command: this.toolchain.resolve(ToolchainKind.go),
        args: ['vet', `-overlay=${overlayPath}`, ...this.listPackages(merged)],
        cwd: checkout,
        environment: goCheckEnvironment,
        timeoutMs: goCheckTimeoutMs,
        outputLimitChars: goCheckOutputLimitChars,
        isEnvironmentIsolated: false,
      });
      return outcome.exitCode === 0;
    } finally {
      await rm(overlayDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Writes each merged file and the overlay that reads it in place of the checkout's file.
   *
   * @param directory - a scratch directory for the overlay.
   * @param checkout - the checkout holding the module.
   * @param merged - each file's merged text by path relative to `checkout`.
   * @returns the overlay file's path.
   */
  private async writeOverlay(
    directory: string,
    checkout: string,
    merged: ReadonlyMap<string, string>,
  ): Promise<string> {
    const replacements = [...merged].map(([path, content], index): [string, string, string] => [
      join(checkout, path),
      join(directory, `${index}-${basename(path)}`),
      content,
    ]);
    await Promise.all(replacements.map(([, copy, content]) => writeFile(copy, content)));
    const overlay: IGoBuildOverlay = {
      Replace: Object.fromEntries(replacements.map(([original, copy]) => [original, copy])),
    };
    const overlayPath = join(directory, 'overlay.json');
    await writeFile(overlayPath, JSON.stringify(overlay));
    return overlayPath;
  }

  /**
   * Lists the packages that hold the merged files, as `go vet` patterns.
   *
   * @param merged - each file's merged text by POSIX path relative to the checkout.
   * @returns each package directory once, `./`-relative, sorted.
   */
  private listPackages(merged: ReadonlyMap<string, string>): string[] {
    const directories = new Set([...merged.keys()].map((path) => posix.dirname(path)));
    return [...directories].map((directory) => `./${directory}`).sort();
  }
}
