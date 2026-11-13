import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import {
  noxfileLines,
  observedPythonPins,
  ryeBrewfileLines,
  uvBrewfileLines,
} from '../constants/package-tooling.constant.js';
import { defaultRequiresPython } from '../constants/python-target.constant.js';
import type { PythonVersionRangeService } from './python-version-range.service.js';

/**
 * Writes the Python repository's tooling files beside `pyproject.toml` (F22, M5 task 419):
 * `.python-version`, `Brewfile` and, in the Rye form, `noxfile.py`.
 *
 * @remarks
 * Observed in I, O and A (`wiki/03-stainless-reference/python-output-observed-v1.md`, topics 1, 2 and
 * 13). None of the three is Python source, so none carries the generated-file header. The form is the
 * one `PyprojectFileService` writes: uv when the SDK model says so, else Rye. No lock file is written.
 */
export class RepositoryToolingFileService {
  /**
   * @param pythonVersionRangeService - reads the lowest supported Python version.
   */
  constructor(private readonly pythonVersionRangeService: PythonVersionRangeService) {}

  /**
   * Builds the tooling files.
   *
   * @param model - the SDK model.
   * @returns the files, in path order.
   */
  buildToolingFiles(model: ISdkModel): IOutputFile[] {
    const isUv = model.pythonTarget?.useUv === true;
    return [
      { path: '.python-version', content: `${this.resolvePythonVersionPin(model)}\n` },
      { path: 'Brewfile', content: `${(isUv ? uvBrewfileLines : ryeBrewfileLines).join('\n')}\n` },
      ...(isUv ? [] : [{ path: 'noxfile.py', content: `${noxfileLines.join('\n')}\n` }]),
    ];
  }

  /**
   * The interpreter `.python-version` pins: the observed patch release of the lowest supported minor
   * (`3.9.18`, `3.10.16`), else the bare minor.
   */
  private resolvePythonVersionPin(model: ISdkModel): string {
    const range = model.pythonTarget?.pythonVersionRange ?? defaultRequiresPython;
    const lowestMinor = this.pythonVersionRangeService.findLowestMinor(range);
    return observedPythonPins.get(lowestMinor) ?? `3.${lowestMinor}`;
  }
}
