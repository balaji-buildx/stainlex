import { readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { toPosixPath } from '@stainlex/config';

import { lintFixMaxConsecutiveFixes } from '../constants/lint-fix-max-consecutive-fixes.constant.js';
import { LintFixConfigIoException } from '../exceptions/lint-fix-config-io.exception.js';
import { LintFixNotConvergingException } from '../exceptions/lint-fix-not-converging.exception.js';
import { LintFixTargetNotConfigException } from '../exceptions/lint-fix-target-not-config.exception.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IConfigFileWrite } from '../interfaces/i-config-file-write.js';
import type { ILintFixParts } from '../interfaces/i-lint-fix-parts.js';
import type { ILintWithInputs } from '../interfaces/i-lint-with-inputs.js';
import type { IPatchedConfigFile } from '../interfaces/i-patched-config-file.js';

/**
 * Runs `lint --fix` (F42, M5c task 502): lints, applies every machine-applicable patch to the
 * config file it was raised on, and lints again.
 *
 * @remarks
 * - It reuses F4's patches and `ConfigFixPatchService`; it builds no patcher of its own.
 * - Only the run's discovered config is ever written. A patch aimed at any other file, a spec file
 *   above all (F4, OM-4), is refused with `LintFixTargetNotConfigException` before anything is
 *   written.
 * - A file is written only when its text changed, so a patch already applied costs no write and a
 *   `lint --watch --fix` run that fixes nothing does not wake the watch it is running in.
 * - The write is atomic: a temporary file in the same directory, with the original's mode, renamed
 *   over the config, so a kill never leaves a truncated config. The YAML printer's own formatting
 *   changes stay (F42 lists them); the file's line endings (LF or CRLF) are kept.
 * - One instance is one watch session, because it counts consecutive config-changing runs: after
 *   `lintFixMaxConsecutiveFixes` of them it refuses to write again (`LintFixNotConvergingException`).
 * - The run it returns is the last one: when something was fixed, the re-lint, so a fixed finding
 *   is not reported again and what remains is.
 */
export class LintFixService {
  private consecutiveFixRuns = 0;

  /**
   * @param parts - the lint run and the patch applier.
   */
  constructor(private readonly parts: ILintFixParts) {}

  /**
   * Lints, fixes the config, and lints again when the config changed.
   *
   * @param request - what each lint run reads.
   * @returns the first run when no patch changed the config, otherwise the re-lint.
   * @throws LintFixTargetNotConfigException when a patch targets a file other than the config.
   * @throws LintFixNotConvergingException when the config changed on every one of the last runs.
   * @throws LintFixConfigIoException when the config cannot be read or written.
   */
  async lintAndFix(request: IBuildRequest): Promise<ILintWithInputs> {
    const firstRun = await this.parts.lint(request);
    const writes = this.planWrites(this.groupPatchesByFile(firstRun));
    const [firstWrite] = writes;
    if (firstWrite === undefined) {
      this.consecutiveFixRuns = 0;
      return firstRun;
    }
    if (this.consecutiveFixRuns >= lintFixMaxConsecutiveFixes) {
      this.consecutiveFixRuns = 0;
      throw new LintFixNotConvergingException(firstWrite.file, lintFixMaxConsecutiveFixes);
    }
    this.consecutiveFixRuns += 1;
    writes.forEach((write) => this.writeAtomically(write));
    return this.parts.lint(request);
  }

  /**
   * Groups the patches of a run's diagnostics by the config file they were raised on.
   *
   * @throws LintFixTargetNotConfigException when a patch's file is not the run's config.
   */
  private groupPatchesByFile(run: ILintWithInputs): IPatchedConfigFile[] {
    const patchedByPath = new Map<string, IPatchedConfigFile>();
    for (const { location, patch } of run.outcome.diagnostics) {
      const file = location.config?.file ?? null;
      if (file === null || patch === undefined) {
        continue;
      }
      const path = toPosixPath(resolve(run.rootDirectory, file));
      if (path !== run.configPath) {
        throw new LintFixTargetNotConfigException(file);
      }
      const patched = patchedByPath.get(path) ?? { path, file, patches: [] };
      patchedByPath.set(path, { ...patched, patches: [...patched.patches, patch] });
    }
    return [...patchedByPath.values()];
  }

  /**
   * Applies each file's patches to its text, working on LF so CRLF files patch like any other.
   *
   * @returns the files whose text changed, with their new text in the original line endings.
   * @throws LintFixConfigIoException when a file cannot be read.
   */
  private planWrites(patchedFiles: readonly IPatchedConfigFile[]): IConfigFileWrite[] {
    const writes: IConfigFileWrite[] = [];
    for (const { path, file, patches } of patchedFiles) {
      const original = this.readConfig(path, file);
      const before = original.replaceAll('\r\n', '\n');
      const after = patches.reduce(
        (text, patch) => this.parts.configFixPatchService.applyFixPatch(text, patch),
        before,
      );
      if (after !== before) {
        const text = original.includes('\r\n') ? after.replaceAll('\n', '\r\n') : after;
        writes.push({ path, file, text });
      }
    }
    return writes;
  }

  /** Reads the config, mapping an operating-system failure to a typed exception. */
  private readConfig(path: string, file: string): string {
    try {
      return readFileSync(path, 'utf8');
    } catch (error) {
      throw new LintFixConfigIoException(file, 'read', this.describe(error));
    }
  }

  /** Writes a temporary file beside the config and renames it over the config. */
  private writeAtomically({ path, file, text }: IConfigFileWrite): void {
    const temporaryPath = join(dirname(path), `.${basename(path)}.stainlex-fix.tmp`);
    try {
      writeFileSync(temporaryPath, text, { mode: statSync(path).mode });
      renameSync(temporaryPath, path);
    } catch (error) {
      rmSync(temporaryPath, { force: true });
      throw new LintFixConfigIoException(file, 'write', this.describe(error));
    }
  }

  /** The message of a thrown value. */
  private describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
