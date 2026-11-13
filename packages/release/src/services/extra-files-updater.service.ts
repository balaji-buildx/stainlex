import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IMarkedLinesRewrite } from '../interfaces/i-marked-lines-rewrite.js';
import type { IJsonExtraFile, ReleaseExtraFile } from '../interfaces/i-release-extra-file.js';
import type { ReleaseJsonService } from './release-json.service.js';

/**
 * The first version number in a line or a value: `X.Y.Z` with an optional `-pre.release` and
 * `+build` (`updaters/generic.ts:19-20@ea20bc26`, `updaters/generic-json.ts:21-22@ea20bc26`). Not
 * global: only the first match is replaced, and a `v` before it stays.
 */
const versionPattern = /\d+\.\d+\.\d+(?:-[\w.]+)?(?:\+[-\w.]+)?/;

/** A marker on one line, and its scope (`updaters/generic.ts:23-24@ea20bc26`). */
const inlineMarkerPattern =
  /x-release-please-(?<scope>major|minor|patch|version-date|version|date)/;

/** The line that opens a block, with its scope (`updaters/generic.ts:25-26@ea20bc26`). */
const blockStartPattern =
  /x-release-please-start-(?<scope>major|minor|patch|version-date|version|date)/;

/** The text of the line that closes a block (`updaters/generic.ts:27@ea20bc26`). */
const blockEndMarker = 'x-release-please-end';

/** The one scope whose lines are rewritten: the others are never observed, and two need a clock. */
const versionScope = 'version';

/** A root `version` key of a YAML file, which release-please's YAML updater would also rewrite. */
const yamlRootVersionPattern = /^version\s*:/m;

/**
 * Rewrites the version in a file listed under the config's `extra-files`, in the two forms observed
 * (release workflow observed, §2), the way release-please's updaters do (ON-43).
 *
 * @remarks
 * Pinned at `ea20bc26`; citations are `src/<file>:<line>@ea20bc26`.
 * - **A path (every observed SDK).** release-please sends it to `Generic`
 *   (`strategies/base.ts:513-519`), for a `.yml` path after `GenericYaml` (`:486-494`,
 *   `updaters/composite.ts:36-41`). `Generic` splits the content on `\r?\n` and joins it with `\n`
 *   (`updaters/generic.ts:155`, `:192`), so a CRLF file comes out LF (P3 as well). A line with an
 *   inline `x-release-please-version` marker, or any line from `x-release-please-start-version`
 *   through `x-release-please-end` (the end line included), has its first version number replaced
 *   (`:155-190`). The marker scopes `major`, `minor`, `patch`, `date` and `version-date` are not
 *   observed and are left unchanged. A file with no `version` marker is returned unchanged with no
 *   error (`:99-193`); stainlex does the same and raises `Release/ExtraFileNotUpdated` (Warning).
 *   `GenericYaml` is not implemented: on a `.yml` file with no root `version` string it changes
 *   nothing (`updaters/generic-yaml.ts:63-79`), which is `anthropic-sdk-go`'s workflow; a `.yml` file
 *   with a root `version` key would be reformatted by it, so that one is refused.
 * - **`{type: json, path, jsonpath: $.version}` (`isaacus-typescript`).** `GenericJson`
 *   (`strategies/base.ts:434-439`) parses the file, replaces the first version number inside the root
 *   `version` string, and writes it back with the text before the first `{` and after the last `}`
 *   kept and the body re-indented by `JSON.stringify` (`updaters/generic-json.ts:37-58`,
 *   `util/json-stringify.ts:17-26`): so an inline array is expanded and the key order is kept. A
 *   value that is not a string with a version number is skipped with a log line
 *   (`generic-json.ts:44-51`); stainlex raises `Release/ExtraFileNotUpdated` (Warning) and still
 *   writes the file as release-please does. The indent comes from `detect-indent`, whose source is
 *   not pinned (UNCONFIRMED for a file that is not uniformly indented).
 *
 * Any other form is refused when the config is read (`ReleaseConfigService`), so none reaches here.
 */
export class ExtraFilesUpdaterService {
  /**
   * @param json - reads and writes the JSON layout.
   */
  constructor(private readonly json: ReleaseJsonService) {}

  /**
   * Rewrites the version in one extra file.
   *
   * @param extraFile - the config's entry for the file.
   * @param content - the file's current content.
   * @param version - the new version, without a `v`.
   * @param collector - receives `Release/ExtraFileNotUpdated` (Warning) when the file has nothing
   *   to update.
   * @returns the file's new content.
   * @throws ReleaseFileInvalidException when a JSON entry is not a JSON object, or a `.yml` path has
   *   a root `version` key.
   */
  update(
    extraFile: ReleaseExtraFile,
    content: string,
    version: string,
    collector: DiagnosticCollector,
  ): string {
    if (typeof extraFile === 'string') {
      return this.updateMarkedLines(extraFile, content, version, collector);
    }
    return this.updateJsonVersion(extraFile, content, version, collector);
  }

  private updateMarkedLines(
    file: string,
    content: string,
    version: string,
    collector: DiagnosticCollector,
  ): string {
    if (file.endsWith('.yml') && yamlRootVersionPattern.test(content)) {
      throw new ReleaseFileInvalidException(
        file,
        "it has a root 'version' key, which release-please's YAML updater would rewrite and reformat, and stainlex does not implement that",
      );
    }
    const { text, isRewritten } = this.rewriteMarkedLines(content, version);
    if (!isRewritten) {
      this.warnNotUpdated(
        collector,
        file,
        `has no '${versionScope}' marker line or '${versionScope}' block`,
      );
    }
    return text;
  }

  private rewriteMarkedLines(content: string, version: string): IMarkedLinesRewrite {
    let blockScope: string | undefined;
    let isRewritten = false;
    const lines: string[] = [];
    for (const line of content.split(/\r?\n/)) {
      const inlineScope = inlineMarkerPattern.exec(line)?.groups?.scope;
      const isVersionLine = (inlineScope ?? blockScope) === versionScope;
      isRewritten ||= isVersionLine;
      lines.push(isVersionLine ? line.replace(versionPattern, version) : line);
      if (inlineScope === undefined) {
        blockScope = this.nextBlockScope(line, blockScope);
      }
    }
    return { text: lines.join('\n'), isRewritten };
  }

  /** The block scope after `line`: the open block's, unless this line ends it or opens one. */
  private nextBlockScope(line: string, blockScope: string | undefined): string | undefined {
    if (blockScope !== undefined) {
      return line.includes(blockEndMarker) ? undefined : blockScope;
    }
    return blockStartPattern.exec(line)?.groups?.scope;
  }

  private updateJsonVersion(
    extraFile: IJsonExtraFile,
    content: string,
    version: string,
    collector: DiagnosticCollector,
  ): string {
    const root = this.json.parseObject(content, extraFile.path);
    const current = root.version;
    let next = root;
    if (typeof current === 'string' && versionPattern.test(current)) {
      next = { ...root, version: current.replace(versionPattern, version) };
    } else {
      this.warnNotUpdated(
        collector,
        extraFile.path,
        `has no version number at '${extraFile.jsonpath}'`,
      );
    }
    const { indent } = this.json.detectFormat(content.trim());
    const body = this.json.stringify(next, { indent, trailingNewline: false });
    return (
      content.slice(0, content.indexOf('{')) + body + content.slice(content.lastIndexOf('}') + 1)
    );
  }

  private warnNotUpdated(collector: DiagnosticCollector, file: string, why: string): void {
    collector.add({
      code: 'Release/ExtraFileNotUpdated',
      severity: DiagnosticSeverity.warning,
      message: `'${file}' is listed in extra-files but ${why}, so its version is left unchanged, as release-please does.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: `Make '${file}' carry the version release-please looks for, or remove it from extra-files.`,
    });
  }
}
