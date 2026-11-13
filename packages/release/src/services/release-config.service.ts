import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';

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
  versionJsonPath,
} from '../constants/release-files.constant.js';
import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import { ReleaseFileInvalidException } from '../exceptions/release-file-invalid.exception.js';
import type { IChangelogSection } from '../interfaces/i-changelog-section.js';
import type { IFindingTarget } from '../interfaces/i-finding-target.js';
import type { IReleaseConfig } from '../interfaces/i-release-config.js';
import type { ReleaseExtraFile } from '../interfaces/i-release-extra-file.js';
import type { IReleaseJsonObject, ReleaseJsonValue } from '../interfaces/i-release-json.js';
import type { ReleaseJsonService } from './release-json.service.js';

/**
 * Reads and writes `release-please-config.json` for the fields stainlex supports (F38, M6 design
 * §3.2.7), and raises `Release/UnsupportedOption` (Error) for anything else.
 *
 * @remarks
 * The supported set is what the eight pinned Stainless SDKs use (release workflow observed, §2), and
 * the values accepted are the observed ones: the config is read with no diagnostic when it is one of
 * those files. A value or shape that is not observed is refused, never guessed: more than one
 * package, a `release-type` other than `python`, `node` or `go`, `versioning` other than
 * `prerelease`, `bump-patch-for-minor-pre-major` other than `false`, an `extra-files` object that is
 * not `{type: json, path, jsonpath: $.version}`, and a string entry that names a structured file.
 * An unsupported field or entry is left out of the result, so a write never carries it on silently.
 * A missing required field is a {@link ReleaseFileInvalidException}: no default is invented for it.
 */
export class ReleaseConfigService {
  /**
   * @param json - reads and writes the JSON layout.
   */
  constructor(private readonly json: ReleaseJsonService) {}

  /**
   * Reads a config.
   *
   * @param text - the file's content.
   * @param file - the file's path, named in findings and errors.
   * @param collector - receives one `Release/UnsupportedOption` (Error) per unsupported field,
   *   value or entry, naming it.
   * @returns the supported content and the file's layout.
   * @throws ReleaseFileInvalidException when the text is not a JSON object, or a required field is
   *   missing or of the wrong type.
   */
  read(text: string, file: string, collector: DiagnosticCollector): IReleaseConfig {
    const root = this.json.parseObject(text, file);
    const target: IFindingTarget = { file, collector };
    this.refuseUnknownKeys(root, supportedConfigKeys, '', target);
    this.checkPackages(root, target);
    return {
      schema: this.requireString(root, '$schema', file),
      includeVInTag: this.requireBoolean(root, 'include-v-in-tag', file),
      includeComponentInTag: this.requireBoolean(root, 'include-component-in-tag', file),
      versioning: this.readVersioning(root, target),
      prerelease: this.requireBoolean(root, 'prerelease', file),
      bumpMinorPreMajor: this.requireBoolean(root, 'bump-minor-pre-major', file),
      bumpPatchForMinorPreMajor: this.readBumpPatch(root, target),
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
    const sections = config.changelogSections.map((section): IReleaseJsonObject =>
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
        'extra-files': config.extraFiles.map((extraFile): ReleaseJsonValue =>
          typeof extraFile === 'string'
            ? extraFile
            : { type: extraFile.type, path: extraFile.path, jsonpath: extraFile.jsonpath },
        ),
      },
      config.format,
    );
  }

  private checkPackages(root: IReleaseJsonObject, target: IFindingTarget): void {
    const packages = root.packages;
    if (!this.json.isObject(packages)) {
      throw new ReleaseFileInvalidException(target.file, "'packages' is missing or not an object");
    }
    const names = Object.keys(packages);
    const rootPackage = packages[rootPackagePath];
    const isSingleRoot =
      names.length === 1 &&
      this.json.isObject(rootPackage) &&
      Object.keys(rootPackage).length === 0;
    if (!isSingleRoot) {
      this.refuse(
        target,
        'packages',
        `only one root package with no settings, {"${rootPackagePath}": {}}, is observed`,
      );
    }
  }

  private readVersioning(root: IReleaseJsonObject, target: IFindingTarget): VersioningStrategy {
    const value = this.requireString(root, 'versioning', target.file);
    if (value !== supportedVersioning) {
      this.refuse(target, 'versioning', `only '${supportedVersioning}' is observed`);
    }
    return VersioningStrategy.prerelease;
  }

  private readBumpPatch(root: IReleaseJsonObject, target: IFindingTarget): boolean {
    const value = this.requireBoolean(root, 'bump-patch-for-minor-pre-major', target.file);
    if (value) {
      this.refuse(target, 'bump-patch-for-minor-pre-major', "only 'false' is observed at a pin");
    }
    return false;
  }

  private readReleaseType(root: IReleaseJsonObject, target: IFindingTarget): string {
    const value = this.requireString(root, 'release-type', target.file);
    if (!supportedReleaseTypes.includes(value)) {
      this.refuse(
        target,
        'release-type',
        `only ${supportedReleaseTypes.map((type) => `'${type}'`).join(', ')} are observed`,
      );
    }
    return value;
  }

  private readChangelogSections(
    root: IReleaseJsonObject,
    target: IFindingTarget,
  ): readonly IChangelogSection[] {
    return this.requireArray(root, 'changelog-sections', target.file).map((entry, index) => {
      const path = `changelog-sections[${index}]`;
      if (!this.json.isObject(entry)) {
        throw new ReleaseFileInvalidException(target.file, `'${path}' is not an object`);
      }
      this.refuseUnknownKeys(entry, changelogSectionKeys, `${path}.`, target);
      const hidden = entry.hidden;
      if (hidden !== undefined && typeof hidden !== 'boolean') {
        throw new ReleaseFileInvalidException(target.file, `'${path}.hidden' is not a boolean`);
      }
      return {
        type: this.requireString(entry, 'type', target.file, path),
        section: this.requireString(entry, 'section', target.file, path),
        hidden: hidden === true,
      };
    });
  }

  private readExtraFiles(
    root: IReleaseJsonObject,
    target: IFindingTarget,
  ): readonly ReleaseExtraFile[] {
    const kept: ReleaseExtraFile[] = [];
    this.requireArray(root, 'extra-files', target.file).forEach((entry, index) => {
      const path = `extra-files[${index}]`;
      const extraFile =
        typeof entry === 'string'
          ? this.readStringEntry(entry, path, target)
          : this.readJsonEntry(entry, path, target);
      if (extraFile !== null) {
        kept.push(extraFile);
      }
    });
    return kept;
  }

  private readStringEntry(entry: string, path: string, target: IFindingTarget): string | null {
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
    entry: ReleaseJsonValue,
    path: string,
    target: IFindingTarget,
  ): ReleaseExtraFile | null {
    if (!this.json.isObject(entry)) {
      throw new ReleaseFileInvalidException(
        target.file,
        `'${path}' is neither a string nor an object`,
      );
    }
    const hasUnknownKeys = this.refuseUnknownKeys(entry, jsonExtraFileKeys, `${path}.`, target);
    const isJson = entry.type === jsonExtraFileType;
    const isVersionPath = entry.jsonpath === versionJsonPath;
    if (!isJson) {
      this.refuse(target, `${path}.type`, `only '${jsonExtraFileType}' is observed`);
    } else if (!isVersionPath) {
      this.refuse(target, `${path}.jsonpath`, `only '${versionJsonPath}' is observed`);
    }
    if (hasUnknownKeys || !isJson || !isVersionPath) {
      return null;
    }
    return {
      type: jsonExtraFileType,
      path: this.requireString(entry, 'path', target.file, path),
      jsonpath: versionJsonPath,
    };
  }

  /** Refuses each key of `entry` not in `allowed`; reports whether there was one. */
  private refuseUnknownKeys(
    entry: IReleaseJsonObject,
    allowed: readonly string[],
    prefix: string,
    target: IFindingTarget,
  ): boolean {
    const unknownKeys = Object.keys(entry).filter((key) => !allowed.includes(key));
    for (const key of unknownKeys) {
      this.refuse(target, `${prefix}${key}`, 'stainlex does not implement it');
    }
    return unknownKeys.length > 0;
  }

  private refuse(target: IFindingTarget, field: string, reason: string): void {
    target.collector.add({
      code: 'Release/UnsupportedOption',
      severity: DiagnosticSeverity.error,
      message: `'${field}' in ${target.file} is not supported: ${reason}.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: `Remove '${field}' from ${target.file}, or change it to a value stainlex implements.`,
    });
  }

  private requireString(
    object: IReleaseJsonObject,
    key: string,
    file: string,
    parent?: string,
  ): string {
    const value = object[key];
    if (typeof value !== 'string') {
      throw new ReleaseFileInvalidException(
        file,
        `'${parent === undefined ? key : `${parent}.${key}`}' is missing or not a string`,
      );
    }
    return value;
  }

  private requireBoolean(object: IReleaseJsonObject, key: string, file: string): boolean {
    const value = object[key];
    if (typeof value !== 'boolean') {
      throw new ReleaseFileInvalidException(file, `'${key}' is missing or not a boolean`);
    }
    return value;
  }

  private requireArray(
    object: IReleaseJsonObject,
    key: string,
    file: string,
  ): readonly ReleaseJsonValue[] {
    const value = object[key];
    if (!this.json.isArray(value)) {
      throw new ReleaseFileInvalidException(file, `'${key}' is missing or not an array`);
    }
    return value;
  }
}
