import type { ISdkModel } from '@stainlex/sdk-model';
import { buildCommentBlock, type IOutputFile } from '@stainlex/writer-kit';

import { renderCiWorkflowLines } from '../constants/ci-workflow.constant.js';
import {
  renderMockScriptLines,
  renderTestPreludeLines,
  pydanticV1UnsupportedMinor,
  renderUvTestRunLines,
  renderValidatorFlags,
  ryeTestRunLines,
} from '../constants/mock-test-scripts.constant.js';
import {
  brewBootstrapLines,
  renderRyeLintLines,
  renderUvLintLines,
  ryeBootstrapLines,
  ryeFormatLines,
  scriptOpeningLines,
  uvBootstrapLines,
  uvFormatLines,
} from '../constants/package-scripts.constant.js';
import { defaultRequiresPython, pythonCommentMarker } from '../constants/python-target.constant.js';
import { ruffenDocsLines } from '../constants/ruffen-docs-script.constant.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { PythonVersionRangeService } from './python-version-range.service.js';

/** The first line of a script that names its interpreter. */
const shebangPrefix = '#!';

/**
 * Writes the Python repository's `scripts/` and `.github/workflows/ci.yml` (F22, M5 task 420).
 *
 * @remarks
 * Observed in I, O and A (`wiki/03-stainless-reference/python-output-observed-v1-2.md`, topic 13), each
 * script written fresh from its behaviour (G20) and cited where its constants are declared:
 * - the Rye form (the default) is O's, the uv form A's, chosen by the SDK model as `pyproject.toml` is;
 * - `scripts/mock` runs Steady `@stdy/cli@0.22.1` with the SDK's query formats as validator flags (D103
 *   item 8); `scripts/test` starts it unless `TEST_API_BASE_URL` is set;
 * - the uv `scripts/test` runs the lowest and the highest supported Python under both Pydantic majors,
 *   skipping Pydantic 1 on the highest when that is 3.14 or later, where it is unsupported
 *   (`A scripts/test:67-69@40155da`);
 * - `settings.file_header` heads every script as `#` comments, after the shebang (as the TypeScript
 *   target's scripts carry it). The observed scripts carry no banner, so the generated-file line is not
 *   written;
 * - the CI file has no hosted step (P8) and is not headed: it is YAML, not a script.
 *
 * The shell scripts are written executable, so the scripts that call one another, and the CI file, run
 * them directly as the references do (`L ci.yml:38,101,104@a345491`, `A scripts/test:33@40155da`). That the
 * references' scripts are mode `100755`, and `scripts/utils/ruffen-docs.py` `100644`, is UNCONFIRMED: the pinned
 * `reference.json` records no file mode, so the behaviour follows the observed calls, not a recorded mode.
 * `format` runs `ruffen-docs.py` through `python`, so it is written non-executable.
 */
export class PythonScriptsService {
  /**
   * @param pythonLayoutService - names the package the lint script imports.
   * @param pythonVersionRangeService - lists the Python minors the test script runs.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly pythonVersionRangeService: PythonVersionRangeService,
  ) {}

  /**
   * Builds the CI file and the scripts.
   *
   * @param model - the SDK model.
   * @returns the files, in path order.
   */
  buildScriptFiles(model: ISdkModel): IOutputFile[] {
    const isUv = model.pythonTarget?.useUv === true;
    const packageName = this.pythonLayoutService.requirePackageName(model);
    const validatorFlags = renderValidatorFlags(
      model.querySettings.arrayFormat,
      model.querySettings.nestedFormat,
    );
    const scripts: IOutputFile[] = [
      this.buildScript('scripts/bootstrap', [
        ...brewBootstrapLines,
        ...(isUv ? uvBootstrapLines : ryeBootstrapLines),
      ]),
      this.buildScript('scripts/format', isUv ? uvFormatLines : ryeFormatLines),
      this.buildScript(
        'scripts/lint',
        isUv ? renderUvLintLines(packageName) : renderRyeLintLines(packageName),
      ),
      this.buildScript('scripts/mock', renderMockScriptLines(validatorFlags)),
      this.buildScript('scripts/test', [
        ...renderTestPreludeLines(validatorFlags),
        ...(isUv ? this.renderUvTestRunLines(model) : ryeTestRunLines),
      ]),
    ].map((file) => this.stampFileHeader(file, model.client.fileHeader));
    const docsFormatter = this.stampFileHeader(
      { path: 'scripts/utils/ruffen-docs.py', content: `${ruffenDocsLines.join('\n')}\n` },
      model.client.fileHeader,
    );
    return [
      { path: '.github/workflows/ci.yml', content: `${renderCiWorkflowLines(isUv).join('\n')}\n` },
      ...scripts,
      docsFormatter,
    ];
  }

  /**
   * A shell script: the opening every script shares, then its own lines.
   */
  private buildScript(path: string, lines: readonly string[]): IOutputFile {
    return {
      path,
      content: `${[...scriptOpeningLines, ...lines].join('\n')}\n`,
      isExecutable: true,
    };
  }

  /**
   * The uv test runs, bounded by the lowest and highest Python minor `python_version_range` admits.
   */
  private renderUvTestRunLines(model: ISdkModel): string[] {
    const range = model.pythonTarget?.pythonVersionRange ?? defaultRequiresPython;
    const lowestMinor = this.pythonVersionRangeService.findLowestMinor(range);
    const highestMinor =
      this.pythonVersionRangeService.listSupportedMinors(range).at(-1) ?? lowestMinor;
    return renderUvTestRunLines(
      `>=3.${lowestMinor}.0`,
      `>=3.${highestMinor}.0`,
      highestMinor >= pydanticV1UnsupportedMinor,
    );
  }

  /**
   * Writes `settings.file_header` at the top of a script as `#` comments.
   *
   * @param file - a script.
   * @param fileHeader - `settings.file_header`, or `null` when the config sets none.
   * @returns the script unchanged when there is no header. Otherwise the header block: after the
   *   shebang when the first line is one, so the interpreter still finds it, else first.
   */
  private stampFileHeader(file: IOutputFile, fileHeader: string | null): IOutputFile {
    const block = buildCommentBlock(fileHeader, pythonCommentMarker);
    if (block === '') {
      return file;
    }
    if (!file.content.startsWith(shebangPrefix)) {
      return { ...file, content: `${block}\n${file.content}` };
    }
    const [shebang = '', ...body] = file.content.split('\n');
    return {
      ...file,
      content: `${shebang}\n\n${block}\n${body.join('\n').replace(/^\n+/, '')}`,
    };
  }
}
