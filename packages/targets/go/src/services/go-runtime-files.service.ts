import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

import {
  referenceBannerLine,
  runtimeClientName,
  runtimeModulePath,
  runtimePackageName,
  runtimeSlotPrefix,
} from '../constants/go-target.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoSourceService } from './go-source.service.js';

/** `runtime/`, resolved the same way from `src/services/` and `dist/services/`. */
const defaultRuntimeDirectory = fileURLToPath(new URL('../../runtime/', import.meta.url));

/** A whole slot line: its indent, the marker and the slot's name. */
const slotLinePattern = new RegExp(`^[\\t ]*${runtimeSlotPrefix}(\\S+)$`, 'gm');

/**
 * Ships the runtime under this package's `runtime/` into an SDK: the fixed v2 runtime unchanged
 * but for its module path, and the bannered templates with their slots filled.
 *
 * @remarks
 * - Every file is the reference SDK's (H, hypeman-go v0.21.0, `8dd4897`) with
 *   `github.com/kernel/hypeman-go` replaced by a placeholder module path; see the task 326 report
 *   for each file's evidence. The vendored `encoding/json` fork keeps its per-file Go Authors
 *   headers, and ships Go's `LICENSE` beside it.
 * - The placeholder module path becomes the SDK's, and each import group is sorted again, since the
 *   SDK's path can sort differently against the standard library paths that share a group.
 * - A root-package template's package name, the `API Client` wording and the `User-Agent` client
 *   name become the SDK's. A slot line becomes its slot's text.
 * - A template that opens with the reference banner gets the stainlex header in its place; a fixed
 *   runtime file has no banner and none is added.
 * - Files are listed by path and normalised to LF, so the output is the same bytes everywhere (P3).
 */
export class GoRuntimeFilesService {
  /**
   * @param goSourceService - sorts the import groups.
   * @param runtimeDirectory - the runtime tree; this package's `runtime/` by default.
   */
  constructor(
    private readonly goSourceService: GoSourceService,
    private readonly runtimeDirectory: string = defaultRuntimeDirectory,
  ) {}

  /**
   * Lists the runtime files for one SDK.
   *
   * @param context - the SDK.
   * @param slots - the text of each template slot, by name.
   * @returns every runtime file, sorted by path.
   */
  listFiles(context: IGoSdkContext, slots: ReadonlyMap<string, string>): IOutputFile[] {
    return this.listRuntimePaths().map((path) => {
      const content = readFileSync(join(this.runtimeDirectory, path), 'utf8').replace(
        /\r\n/g,
        '\n',
      );
      return {
        path,
        content: path.endsWith('.go') ? this.fillTemplate(content, context, slots) : content,
      };
    });
  }

  /** The runtime tree's files, as POSIX paths from its root, sorted. */
  private listRuntimePaths(): string[] {
    return readdirSync(this.runtimeDirectory, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(this.runtimeDirectory, join(entry.parentPath, entry.name)).split(sep).join('/'),
      )
      .sort();
  }

  /**
   * Fills one Go file for an SDK.
   *
   * @param content - the file as shipped.
   * @param context - the SDK.
   * @param slots - the slot texts.
   * @returns the file.
   */
  private fillTemplate(
    content: string,
    context: IGoSdkContext,
    slots: ReadonlyMap<string, string>,
  ): string {
    // Only the root-package templates (`client.go`, `field.go`) declare the placeholder package.
    const renamed = content
      .replaceAll(runtimeModulePath, context.modulePath)
      .replaceAll(`${runtimeClientName}/Go`, `${context.model.client.className}/Go`)
      .replaceAll(`${runtimePackageName} API`, `${context.packageName} API`)
      .replace(new RegExp(`^package ${runtimePackageName}$`, 'm'), `package ${context.packageName}`)
      .replace(slotLinePattern, (_line, name: string) => slots.get(name) ?? '');
    const bannerBlock = `${referenceBannerLine}\n\n`;
    const headed = renamed.startsWith(bannerBlock)
      ? `${context.header}${renamed.slice(bannerBlock.length)}`
      : renamed;
    return this.goSourceService.sortImportGroups(headed);
  }
}
