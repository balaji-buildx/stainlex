import { posix, win32 } from 'node:path';

import { type IJsonObject, isJsonArray, isJsonObject, type JsonValue } from '@stainlex/config';
import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { YamlSourceService } from '@stainlex/source-positions';

import {
  changelogSectionKeys,
  jsonExtraFileKeys,
  supportedConfigKeys,
} from '../constants/release-config-keys.constant.js';
import {
  jsonExtraFileType,
  rootPackagePath,
  structuredExtraFileExtensions,
  supportedReleaseTypes,
  supportedVersioning,
  tomlExtraFileType,
  tomlVersionPath,
  versionJsonPath,
} from '../constants/release-files.constant.js';
import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IChangelogSection } from '../interfaces/i-changelog-section.js';
import type { IFindingTarget } from '../interfaces/i-finding-target.js';
import type { IReleaseConfig } from '../interfaces/i-release-config.js';
import type { ReleaseExtraFile } from '../interfaces/i-release-extra-file.js';
import type { ReleaseJsonService } from './release-json.service.js';

/** A Windows drive prefix such as `C:`, which names a place outside any repository. */
const drivePrefixPattern = /^[A-Za-z]:/;

/**
 * Reads and writes `release-please-config.json` for the fields stainlex supports (F38, M6 design
 * §3.2.7), and raises `Release/UnsupportedOption` (Error) for anything else.
 *
 * @remarks
 * The supported set is what the eight pinned Stainless SDKs use (release workflow observed, §2), and
 * the values accepted are the observed ones: the config is read with no diagnostic when it is one of
 * those files. A value or shape that is not observed is refused, never guessed: more than one
 * package, a `release-type` other than `python`, `node` or `go`, `versioning` other than
 * `prerelease`, an `extra-files` object that is not `{type: json, path, jsonpath: $.version}` or `{type: toml, path, jsonpath: $.project.version}` (task 597-P), and a
 * string entry that names a structured file. `bump-patch-for-minor-pre-major` is accepted as `true`
 * or `false` (F38 lists it, release workflow observed §2 records both, and `VersionRulesService`
 * implements both). An unsupported field or entry is left out of the result, so a write never carries
 * it on silently; a refused `versioning` value reads as `prerelease`, the only one the type can hold,
 * and the Error stops the run before any write.
 * A missing required field is a {@link ReleaseFileInvalidException}: no default is invented for it.
 */
export class ReleaseConfigService {
  /**
   * @param json - reads and writes the JSON layout.
   * @param sources - finds the line and column of a key.
   */
  constructor(
    private readonly json: ReleaseJsonService,
    private readonly sources: YamlSourceService,
  ) {}

  /**
   * Reads a config.
   *
   * @param text - the file's content.
   * @param file - the file's path, named in findings and errors.
   * @param collector - receives one `Release/UnsupportedOption` (Error) per unsupported field,
   *   value or entry, naming it and located at its key in the file.
   * @returns the supported content and the file's layout.
   * @throws ReleaseFileInvalidException when the text is not a JSON object, or a required field is
   *   missing or of the wrong type.
   */
  read(text: string, file: string, collector: DiagnosticCollector): IReleaseConfig {
    const root = this.json.parseObject(text, file);
    const source = this.sources.parse(file, new TextEncoder().encode(text));
    const target: IFindingTarget = { file, source, collector };
    this.refuseUnknownKeys(root, supportedConfigKeys, [], target);
    this.checkPackages(root, target);
    return {
      schema: this.requireString(root, '$schema', file),
      includeVInTag: this.requireBoolean(root, 'include-v-in-tag', file),
      includeComponentInTag: this.requireBoolean(root, 'include-component-in-tag', file),
      versioning: this.readVersioning(root, target),
      prerelease: this.requireBoolean(root, 'prerelease', file),
      bumpMinorPreMajor: this.requireBoolean(root, 'bump-minor-pre-major', file),
      bumpPatchForMinorPreMajor: this.requireBoolean(root, 'bump-patch-for-minor-pre-major', file),
      pullRequestHeader: this.requireString(root, 'pull-request-header', file),
      pullRequestTitlePattern: this.requireString(root, 'pull-request-title-pattern', file),
      changelogSections: this.readChangelogSections(root, target),
      releaseType: this.readReleaseType(root, target),
      extraFiles: this.readExtraFiles(root, target),
      format: this.json.detectFormat(text),
    };
  }

  /**
   * Writes a config in the observed key order and the config's own layout.
   *
   * @param config - what {@link read} returned, or a new config.
   * @returns the file's content; byte-identical to the file read when the file had no unsupported
   *   content.
   */
  write(config: IReleaseConfig): string {
    const sections = config.changelogSections.map((section): IJsonObject =>
      section.hidden
        ? { type: section.type, section: section.section, hidden: true }
        : { type: section.type, section: section.section },
    );
    return this.json.stringify(
      {
        packages: { [rootPackagePath]: {} },
        $schema: config.schema,
        'include-v-in-tag': config.includeVInTag,
        'include-component-in-tag': config.includeComponentInTag,
        versioning: config.versioning,
        prerelease: config.prerelease,
        'bump-minor-pre-major': config.bumpMinorPreMajor,
        'bump-patch-for-minor-pre-major': config.bumpPatchForMinorPreMajor,
        'pull-request-header': config.pullRequestHeader,
        'pull-request-title-pattern': config.pullRequestTitlePattern,
        'changelog-sections': sections,
        'release-type': config.releaseType,
        'extra-files': config.extraFiles.map((extraFile): JsonValue =>
          typeof extraFile === 'string'
            ? extraFile
            : { type: extraFile.type, path: extraFile.path, jsonpath: extraFile.jsonpath },
        ),
      },
      config.format,
    );
  }

  private checkPackages(root: IJsonObject, target: IFindingTarget): void {
    const packages = root.packages;
    if (!isJsonObject(packages)) {
      throw new ReleaseFileInvalidException(target.file, "'packages' is missing or not an object");
    }
    const rootPackage = packages[rootPackagePath];
    const isSingleRoot =
      Object.keys(packages).length === 1 &&
      isJsonObject(rootPackage) &&
      Object.keys(rootPackage).length === 0;
    if (!isSingleRoot) {
      this.refuse(
        target,
        ['packages'],
        `only one root package with no settings, {"${rootPackagePath}": {}}, is observed`,
      );
    }
  }

  private readVersioning(root: IJsonObject, target: IFindingTarget): VersioningStrategy {
    const value = this.requireString(root, 'versioning', target.file);
    if (value !== supportedVersioning) {
      this.refuse(target, ['versioning'], `only '${supportedVersioning}' is observed`);
    }
    return VersioningStrategy.prerelease;
  }

  private readReleaseType(root: IJsonObject, target: IFindingTarget): string {
    const value = this.requireString(root, 'release-type', target.file);
    if (!supportedReleaseTypes.includes(value)) {
      this.refuse(
        target,
        ['release-type'],
        `only ${supportedReleaseTypes.map((type) => `'${type}'`).join(', ')} are observed`,
      );
    }
    return value;
  }

  private readChangelogSections(
    root: IJsonObject,
    target: IFindingTarget,
  ): readonly IChangelogSection[] {
    return this.requireArray(root, 'changelog-sections', target.file).map((entry, index) => {
      const path: readonly string[] = ['changelog-sections', String(index)];
      if (!isJsonObject(entry)) {
        throw new ReleaseFileInvalidException(
          target.file,
          `'${this.json.formatPath(path)}' is not an object`,
        );
      }
      this.refuseUnknownKeys(entry, changelogSectionKeys, path, target);
      const hidden = entry.hidden;
      if (hidden !== undefined && typeof hidden !== 'boolean') {
        throw new ReleaseFileInvalidException(
          target.file,
          `'${this.json.formatPath([...path, 'hidden'])}' is not a boolean`,
        );
      }
      return {
        type: this.requireString(entry, 'type', target.file, path),
        section: this.requireString(entry, 'section', target.file, path),
        hidden: hidden === true,
      };
    });
  }

  private readExtraFiles(root: IJsonObject, target: IFindingTarget): readonly ReleaseExtraFile[] {
    const kept: ReleaseExtraFile[] = [];
    this.requireArray(root, 'extra-files', target.file).forEach((entry, index) => {
      const path: readonly string[] = ['extra-files', String(index)];
      const extraFile =
        typeof entry === 'string'
          ? this.readStringEntry(entry, path, target)
          : this.readJsonEntry(entry, path, target);
      if (extraFile !== null) {
        this.assertInsideRepository(
          typeof extraFile === 'string' ? extraFile : extraFile.path,
          path,
          target.file,
        );
        kept.push(extraFile);
      }
    });
    return kept;
  }

  /**
   * Refuses an `extra-files` path that leaves the repository: one that climbs out with `..`, is
   * absolute, or names a drive; and one that is not a file of its tree: the repository's own
   * directory (`.`, an empty path, `a/..`) or anything under `.git`. release-please reads each
   * entry relative to the package (`strategies/base.ts:514-520@ea20bc26`); one that leaves it is
   * never a file stainlex may write.
   *
   * @param filePath - the entry's path.
   * @param path - the entry's position in the file, for the message.
   * @param file - the config's path, named in the error.
   * @throws ReleaseFileInvalidException naming the entry when the path leaves the repository or is
   *   not a file of its tree.
   */
  private assertInsideRepository(filePath: string, path: readonly string[], file: string): void {
    const normalised = posix.normalize(filePath.replaceAll('\\', '/'));
    const [firstSegment = ''] = normalised.split('/');
    const entry = `'${this.json.formatPath(path)}' (${filePath})`;
    if (this.isLeavingRepository(filePath, normalised)) {
      throw new ReleaseFileInvalidException(file, `${entry} leaves the repository`);
    }
    if (normalised === '.' || firstSegment.toLowerCase() === '.git') {
      throw new ReleaseFileInvalidException(
        file,
        `${entry} is not a file of the repository's tree`,
      );
    }
  }

  /**
   * Tells whether an `extra-files` path leaves the repository.
   *
   * @param filePath - the entry's path as written.
   * @param normalised - the path with `\` read as `/`, normalised.
   * @returns whether it climbs out with `..`, is absolute, or names a drive.
   */
  private isLeavingRepository(filePath: string, normalised: string): boolean {
    return (
      normalised === '..' ||
      normalised.startsWith('../') ||
      posix.isAbsolute(normalised) ||
      win32.isAbsolute(filePath) ||
      drivePrefixPattern.test(filePath)
    );
  }

  private readStringEntry(
    entry: string,
    path: readonly string[],
    target: IFindingTarget,
  ): string | null {
    if (structuredExtraFileExtensions.some((extension) => entry.endsWith(extension))) {
      this.refuse(
        target,
        path,
        `release-please also rewrites a 'version' property in '${entry}', and no observed SDK lists such a file`,
      );
      return null;
    }
    return entry;
  }

  private readJsonEntry(
    entry: JsonValue,
    path: readonly string[],
    target: IFindingTarget,
  ): ReleaseExtraFile | null {
    if (!isJsonObject(entry)) {
      throw new ReleaseFileInvalidException(
        target.file,
        `'${this.json.formatPath(path)}' is neither a string nor an object`,
      );
    }
    const hasUnknownKeys = this.refuseUnknownKeys(entry, jsonExtraFileKeys, path, target);
    const isToml = entry.type === tomlExtraFileType;
    const isSupported = this.checkObjectEntry(entry, isToml, path, target);
    if (hasUnknownKeys || !isSupported) {
      return null;
    }
    const filePath = this.requireString(entry, 'path', target.file, path);
    return isToml
      ? { type: tomlExtraFileType, path: filePath, jsonpath: tomlVersionPath }
      : { type: jsonExtraFileType, path: filePath, jsonpath: versionJsonPath };
  }

  /**
   * Refuses an object entry whose `type` is neither `json` nor `toml`, or whose `jsonpath` is not the
   * one supported for its type.
   *
   * @returns whether the entry's `type` and `jsonpath` are supported.
   */
  private checkObjectEntry(
    entry: IJsonObject,
    isToml: boolean,
    path: readonly string[],
    target: IFindingTarget,
  ): boolean {
    if (!isToml && entry.type !== jsonExtraFileType) {
      this.refuse(target, [...path, 'type'], "only 'json' and 'toml' are supported");
      return false;
    }
    const versionPath = isToml ? tomlVersionPath : versionJsonPath;
    if (entry.jsonpath !== versionPath) {
      this.refuse(target, [...path, 'jsonpath'], `only '${versionPath}' is supported here`);
      return false;
    }
    return true;
  }

  /** Refuses each key of `entry` not in `allowed`; reports whether there was one. */
  private refuseUnknownKeys(
    entry: IJsonObject,
    allowed: readonly string[],
    parent: readonly string[],
    target: IFindingTarget,
  ): boolean {
    const unknownKeys = Object.keys(entry).filter((key) => !allowed.includes(key));
    for (const key of unknownKeys) {
      this.refuse(target, [...parent, key], 'stainlex does not implement it');
    }
    return unknownKeys.length > 0;
  }

  /** Raises `Release/UnsupportedOption` for the key (or element) at `path`, located in the file. */
  private refuse(target: IFindingTarget, path: readonly string[], reason: string): void {
    const keyPath = this.json.formatPath(path);
    const { line, column } = target.source.positionOf(path) ?? { line: 1, column: 1 };
    target.collector.add({
      code: 'Release/UnsupportedOption',
      severity: DiagnosticSeverity.error,
      message: `'${keyPath}' in ${target.file} is not supported: ${reason}.`,
      location: { spec: null, config: { file: target.file, line, column, keyPath }, surface: null },
      target: null,
      fix: `Remove '${keyPath}' from ${target.file}, or change it to a value stainlex implements.`,
    });
  }

  private requireString(
    object: IJsonObject,
    key: string,
    file: string,
    parent: readonly string[] = [],
  ): string {
    const value = object[key];
    if (typeof value !== 'string') {
      throw new ReleaseFileInvalidException(
        file,
        `'${this.json.formatPath([...parent, key])}' is missing or not a string`,
      );
    }
    return value;
  }

  private requireBoolean(object: IJsonObject, key: string, file: string): boolean {
    const value = object[key];
    if (typeof value !== 'boolean') {
      throw new ReleaseFileInvalidException(file, `'${key}' is missing or not a boolean`);
    }
    return value;
  }

  private requireArray(object: IJsonObject, key: string, file: string): readonly JsonValue[] {
    const value = object[key];
    if (!isJsonArray(value)) {
      throw new ReleaseFileInvalidException(file, `'${key}' is missing or not an array`);
    }
    return value;
  }
}
