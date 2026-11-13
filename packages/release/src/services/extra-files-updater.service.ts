import {
  blockEndMarker,
  blockStartMarker,
  lineVersionMarker,
} from '../constants/release-files.constant.js';
import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { ReleaseExtraFile } from '../interfaces/i-release-extra-file.js';
import type { ReleaseJsonService } from './release-json.service.js';

/**
 * A version number in a line: `X.Y.Z` with an optional `-pre.release` and `+build`. Any `v` before
 * it is left alone, so `@v1.5.0` becomes `@v1.6.0`.
 */
const versionPattern =
  /\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?/g;

/** One JSON token: a string, a structural character, or a bare literal. */
const jsonTokenPattern = /"(?:[^"\\]|\\.)*"|[{}[\]:,]|[^\s"{}[\]:,]+/g;

/**
 * Rewrites the version in a file listed under the config's `extra-files`, in the two forms observed
 * (release workflow observed, §2).
 *
 * @remarks
 * - **A path (every observed SDK).** The version is on a line carrying `x-release-please-version`
 *   (`_version.py:4`, `internal/version.go:5` in the pinned SDKs), or on any line between
 *   `x-release-please-start-version` and `x-release-please-end` (`README.md`, and `create-releases.yml`
 *   of `anthropic-sdk-go`). Every version number on such a line is replaced; all other bytes stay.
 *   release-please sends such a path to its `Generic` updater (`strategies/base.ts:513-519@ea20bc26`),
 *   whose source is not pinned, so the matching above is stainlex's reading of the observed files and
 *   UNCONFIRMED against it. A file with none of the markers raises, where release-please would leave
 *   it unchanged: a listed file that cannot be bumped is a mistake to surface.
 * - **`{type: json, path, jsonpath: $.version}` (`isaacus-typescript`).** The root `version` property
 *   is set and every other byte of the file stays as it was. release-please's
 *   `GenericJson` updater (`strategies/base.ts:434-439@ea20bc26`) is not pinned, so how it lays the
 *   file out is UNCONFIRMED.
 *
 * Any other form is refused when the config is read ({@link ReleaseConfigService}), so none reaches
 * here.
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
   * @returns the file's new content.
   * @throws ReleaseFileInvalidException when a path entry has no marker, or a JSON entry is not a
   *   JSON object with a string `version`.
   */
  update(extraFile: ReleaseExtraFile, content: string, version: string): string {
    if (typeof extraFile === 'string') {
      return this.updateMarkedLines(extraFile, content, version);
    }
    return this.updateJsonVersion(extraFile.path, content, version);
  }

  private updateMarkedLines(file: string, content: string, version: string): string {
    let isInBlock = false;
    let hasMarker = false;
    const lines: string[] = [];
    for (const line of content.split('\n')) {
      const isStart = line.includes(blockStartMarker);
      lines.push(
        this.isVersionLine(line, isInBlock) ? line.replace(versionPattern, version) : line,
      );
      hasMarker ||= isStart || line.includes(lineVersionMarker);
      if (isStart) {
        isInBlock = true;
      } else if (line.includes(blockEndMarker)) {
        isInBlock = false;
      }
    }
    if (!hasMarker) {
      throw new ReleaseFileInvalidException(
        file,
        `it has no '${lineVersionMarker}' line and no '${blockStartMarker}' block, so its version cannot be updated`,
      );
    }
    return lines.join('\n');
  }

  /** Whether a line carries the package's version: marked, or inside a block and not a marker line. */
  private isVersionLine(line: string, isInBlock: boolean): boolean {
    const isBoundary = line.includes(blockStartMarker) || line.includes(blockEndMarker);
    return !isBoundary && (isInBlock || line.includes(lineVersionMarker));
  }

  private updateJsonVersion(file: string, content: string, version: string): string {
    const [start, end] = this.findRootVersionRange(content, file);
    return content.slice(0, start) + JSON.stringify(version) + content.slice(end);
  }

  /**
   * Finds the string value of the root object's `version` key by tokenising the text, so only that
   * value changes: nested `version` keys, other values and all spacing stay as they are.
   */
  private findRootVersionRange(content: string, file: string): [number, number] {
    this.json.parseObject(content, file);
    const tokens = [...content.matchAll(jsonTokenPattern)];
    let depth = 0;
    for (const [index, token] of tokens.entries()) {
      const range =
        depth === 1 && this.isVersionKey(tokens, index)
          ? this.stringRange(tokens[index + 2])
          : null;
      if (range !== null) {
        return range;
      }
      depth += this.depthChange(token[0]);
    }
    throw new ReleaseFileInvalidException(file, "its root has no string 'version' property");
  }

  /** Whether the token at `index` is a `"version"` key: after `{` or `,`, before `:`. */
  private isVersionKey(tokens: readonly RegExpExecArray[], index: number): boolean {
    const previous = tokens[index - 1]?.[0];
    const isAfterKeyStart = previous === '{' || previous === ',';
    return tokens[index]?.[0] === '"version"' && tokens[index + 1]?.[0] === ':' && isAfterKeyStart;
  }

  /** Where a string token sits in the text; `null` for any other token or none. */
  private stringRange(token: RegExpExecArray | undefined): [number, number] | null {
    if (token === undefined) {
      return null;
    }
    return token[0].startsWith('"') ? [token.index, token.index + token[0].length] : null;
  }

  private depthChange(token: string): number {
    if (token === '{' || token === '[') {
      return 1;
    }
    return token === '}' || token === ']' ? -1 : 0;
  }
}
