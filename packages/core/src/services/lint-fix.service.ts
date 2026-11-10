import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { IFixPatch } from '@stainlex/diagnostics';

import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { ILintFixParts } from '../interfaces/i-lint-fix-parts.js';
import type { ILintWithInputs } from '../interfaces/i-lint-with-inputs.js';

/**
 * Runs `lint --fix` (F42, M5c task 502): lints, applies every machine-applicable patch to the
 * config file it was raised on, and lints again.
 *
 * @remarks
 * - It reuses F4's patches and `ConfigFixPatchService`; it builds no patcher of its own.
 * - Only a diagnostic's config location is ever written. A spec file is never edited (F4, OM-4),
 *   since a patch is raised only on a diagnostic with a config location.
 * - A file is written only when its text changed, so a patch already applied costs no write and a
 *   `lint --watch --fix` run that fixes nothing does not wake the watch it is running in.
 * - The run it returns is the last one: when something was fixed, the re-lint, so a fixed finding
 *   is not reported again and what remains is.
 */
export class LintFixService {
  /**
   * @param parts - the lint run and the patch applier.
   */
  constructor(private readonly parts: ILintFixParts) {}

  /**
   * Lints, fixes the config, and lints again when the config changed.
   *
   * @param request - what each lint run reads.
   * @returns the first run when no patch changed the config, otherwise the re-lint.
   */
  async lintAndFix(request: IBuildRequest): Promise<ILintWithInputs> {
    const firstRun = await this.parts.lint(request);
    const isConfigChanged = this.fixConfig(firstRun);
    return isConfigChanged ? this.parts.lint(request) : firstRun;
  }

  /**
   * Applies the patches of a run's diagnostics, file by file.
   *
   * @returns whether any file's text changed.
   */
  private fixConfig(run: ILintWithInputs): boolean {
    let isChanged = false;
    for (const [path, patches] of this.groupPatchesByFile(run)) {
      const before = readFileSync(path, 'utf8');
      const after = patches.reduce(
        (text, patch) => this.parts.configFixPatchService.applyFixPatch(text, patch),
        before,
      );
      if (after !== before) {
        writeFileSync(path, after);
        isChanged = true;
      }
    }
    return isChanged;
  }

  /**
   * Groups the patches of a run's diagnostics by the config file they were raised on.
   *
   * @returns each file's absolute path with its patches, in diagnostic order.
   */
  private groupPatchesByFile(run: ILintWithInputs): Map<string, IFixPatch[]> {
    const patchesByFile = new Map<string, IFixPatch[]>();
    for (const { location, patch } of run.outcome.diagnostics) {
      const file = location.config?.file ?? null;
      if (file !== null && patch !== undefined) {
        const path = resolve(run.rootDirectory, file);
        patchesByFile.set(path, [...(patchesByFile.get(path) ?? []), patch]);
      }
    }
    return patchesByFile;
  }
}
