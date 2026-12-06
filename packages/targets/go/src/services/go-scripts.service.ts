import type { ISdkModel } from '@stainlex/sdk-model';
import {
  brewBootstrapLines,
  buildShellScript,
  type IOutputFile,
  renderMockScriptLines,
  renderMockTestPreludeLines,
  renderValidatorFlags,
  stampScriptFileHeader,
} from '@stainlex/writer-kit';

import {
  goBootstrapLines,
  goFormatLines,
  goLintLines,
  goTestRunLines,
  renderGoCiWorkflowLines,
} from '../constants/go-scripts.constant.js';

/**
 * Writes the Go repository's `scripts/` and `.github/workflows/ci.yml` (F23, M5b task 466).
 *
 * @remarks
 * Observed in A, K and O (go-output-observed-v1, "Repository layout"), each script written fresh from
 * O's template (`O scripts/*@f279718`), the newest v1 vintage, and cited where its lines are declared:
 * - `bootstrap` runs the optional Homebrew step, then `go mod tidy -e`;
 * - `format` is `gofmt -s -w .`; `lint` is `go build ./...`, then a test compile;
 * - `mock` runs Steady `@stdy/cli@0.22.1` with the SDK's query formats as validator flags, as O does
 *   (D103 item 8); its omissions are writer-kit's `renderMockScriptLines`';
 * - `test` starts the mock unless `TEST_API_BASE_URL` is set, then runs `go test ./...`.
 * `scripts/utils/upload-artifact.sh` (A, H, O) uploads to the hosted service, so it is not written (P8).
 * `settings.file_header` heads every script as `#` comments, as the other targets' scripts carry it.
 * The CI file is not headed: it is YAML, not a script.
 */
export class GoScriptsService {
  /**
   * Builds the CI file and the scripts.
   *
   * @param model - the SDK model.
   * @returns the files, in path order.
   */
  buildScriptFiles(model: ISdkModel): IOutputFile[] {
    const validatorFlags = renderValidatorFlags(
      model.querySettings.arrayFormat,
      model.querySettings.nestedFormat,
    );
    const scripts = [
      buildShellScript('scripts/bootstrap', [...brewBootstrapLines, ...goBootstrapLines]),
      buildShellScript('scripts/format', goFormatLines),
      buildShellScript('scripts/lint', goLintLines),
      buildShellScript('scripts/mock', renderMockScriptLines(validatorFlags)),
      buildShellScript('scripts/test', [
        ...renderMockTestPreludeLines(validatorFlags),
        ...goTestRunLines,
      ]),
    ].map((file) => stampScriptFileHeader(file, model.client.fileHeader));
    return [
      { path: '.github/workflows/ci.yml', content: `${renderGoCiWorkflowLines().join('\n')}\n` },
      ...scripts,
    ];
  }
}
