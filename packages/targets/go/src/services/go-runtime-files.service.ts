import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

import {
  goTestFileSuffix,
  referenceBannerLine,
  defaultGoClientName,
  resolveGoClientName,
  runtimeClientName,
  runtimeLayerNames,
  runtimeModulePath,
  runtimePackageName,
} from '../constants/go-target.constant.js';
import { RuntimeFileInTwoLayersException } from '../exceptions/runtime-file-in-two-layers.exception.js';
import type { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoRuntimeFile } from '../interfaces/i-go-runtime-file.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoSourceService } from './go-source.service.js';

/** `runtime/`, resolved the same way from `src/services/` and `dist/services/`. */
const defaultRuntimeDirectory = fileURLToPath(new URL('../../runtime/', import.meta.url));

/** The runtime files an SDK ships only when it needs them, under `runtime/`; they are written at the same path in the SDK. */
const optionalDirectoryName = 'optional';

/**
 * Ships the runtime under this package's `runtime/` into an SDK: the fixed runtime unchanged but
 * for its module path, and the bannered templates with their slots filled.
 *
 * @remarks
 * - The runtime is kept in layers (`runtimeLayerNames`): `common/`, the files both surfaces share,
 *   then the SDK's surface's own (`v1/` or `v2/`). The layers are laid onto one path space, and a
 *   path two layers ship is a fault (`RuntimeFileInTwoLayersException`). Go test files are the
 *   runtime's own and never ship.
 * - Each emitted file's evidence (path, citation and admission clause) is its entry in
 *   `goRuntimeProvenance`, which `runtime-provenance.spec.ts` holds to the emitted list. The common
 *   layer is written fresh to H (hypeman-go v0.21.0, `8dd4897`) and O (OneBusAway go-sdk v1.16.0,
 *   `f279718`), the v1 layer fresh to O, and the v2 layer fresh to H (task 446), with each file's evidence in
 *   `wiki/03-stainless-reference/go-output-observed-v1-2.md`. Its `internal/encoding/json` is Go 1.24.0's own source,
 *   vendored by `tools/vendor-go-json.mjs` (task 447) with its per-file Go Authors headers and Go's
 *   `LICENSE` beside it.
 * - The placeholder module path becomes the SDK's, and each import group is sorted again, since the
 *   SDK's path can sort differently against the standard library paths that share a group.
 * - A slot line becomes its slot's text first, so a slot's text may name the placeholders too.
 *   Then a root-package template's package name, the `API Client` wording, the `User-Agent`
 *   client name and `client.go`'s `(r *Client)` receivers (`options.client_name`, task 460) become
 *   the SDK's.
 * - A template that opens with the reference banner gets the stainlex header in its place; a fixed
 *   runtime file has no banner and none is added.
 * - Files are listed by path and normalised to LF, so the output is the same bytes everywhere (P3).
 */
export class GoRuntimeFilesService {
  /**
   * @param goSourceService - fills the slots and sorts the import groups.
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
    return this.listRuntimeFiles(context.namingContext.surface).map(({ path, sourcePath }) => {
      const content = readFileSync(sourcePath, 'utf8').replace(/\r\n/g, '\n');
      return {
        path,
        content: path.endsWith('.go') ? this.fillTemplate(content, context, slots) : content,
      };
    });
  }

  /**
   * Lists the optional runtime files an SDK needs (`runtime/optional/`), filled like the
   * templates: the OAuth2 client credentials' token manager and the idempotency key's generator.
   *
   * @param context - the SDK.
   * @param paths - the files wanted, by their path in the SDK, such as `option/oauth.go`.
   * @param slots - the text of each slot the files name.
   * @returns the files, in the order asked.
   */
  listOptionalFiles(
    context: IGoSdkContext,
    paths: readonly string[],
    slots: ReadonlyMap<string, string>,
  ): IOutputFile[] {
    return paths.map((path) => ({
      path,
      content: this.fillTemplate(
        readFileSync(join(this.runtimeDirectory, optionalDirectoryName, path), 'utf8').replace(
          /\r\n/g,
          '\n',
        ),
        context,
        slots,
      ),
    }));
  }

  /**
   * Lists the names the runtime's root-package files declare, for the name-clash check: the
   * generated types share that package.
   *
   * @param surface - the SDK's surface.
   * @returns the names, in path and source order.
   */
  listRootDeclaredNames(surface: GoSurface): string[] {
    return this.readRootSources(surface).flatMap((source) =>
      this.goSourceService.listTopLevelNames(source),
    );
  }

  /**
   * Lists the methods the runtime's root-package files declare on one type, for the name-clash
   * check: `Client`'s `Execute`, `Get`, `Post`, `Put`, `Patch` and `Delete`
   * (runtime/common/client.go:49-83) share its scope with the fields the writer gives it.
   *
   * @param surface - the SDK's surface.
   * @param typeName - the receiver's type name.
   * @returns the method names, in path and source order.
   */
  listRootMethodNames(surface: GoSurface, typeName: string): string[] {
    return this.readRootSources(surface).flatMap((source) =>
      this.goSourceService.listMethodNames(source, typeName),
    );
  }

  /** The sources of the runtime's root-package Go files, in path order, with LF line ends. */
  private readRootSources(surface: GoSurface): string[] {
    return this.listRuntimeFiles(surface)
      .filter(({ path }) => path.endsWith('.go') && !path.includes('/'))
      .map(({ sourcePath }) => readFileSync(sourcePath, 'utf8').replace(/\r\n/g, '\n'));
  }

  /**
   * The files the runtime layers of one surface ship, by their path in the SDK, sorted. Go test
   * files are left out.
   *
   * @param surface - the SDK's surface.
   * @throws RuntimeFileInTwoLayersException when two layers ship one path.
   */
  private listRuntimeFiles(surface: GoSurface): IGoRuntimeFile[] {
    const files = new Map<string, IGoRuntimeFile>();
    for (const layerName of runtimeLayerNames[surface]) {
      for (const file of this.listLayerFiles(join(this.runtimeDirectory, layerName))) {
        if (files.has(file.path)) {
          throw new RuntimeFileInTwoLayersException(file.path);
        }
        files.set(file.path, file);
      }
    }
    // Paths are unique, so code-unit order (as `Array.prototype.sort` orders strings) needs no tie.
    return [...files.values()].sort((first, second) => (first.path < second.path ? -1 : 1));
  }

  /** One layer's shipped files, each with its POSIX path from the layer's root. */
  private listLayerFiles(layerDirectory: string): IGoRuntimeFile[] {
    return readdirSync(layerDirectory, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.endsWith(goTestFileSuffix))
      .map((entry) => {
        const sourcePath = join(entry.parentPath, entry.name);
        return { path: relative(layerDirectory, sourcePath).split(sep).join('/'), sourcePath };
      });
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
    const renamed = this.goSourceService
      .fillSlots(content, slots)
      .replaceAll(runtimeModulePath, context.modulePath)
      .replaceAll(`${runtimeClientName}/Go`, `${context.model.client.className}/Go`)
      .replaceAll(
        `(r *${defaultGoClientName})`,
        `(r *${resolveGoClientName(context.model.goTarget)})`,
      )
      .replaceAll(`${runtimePackageName} API`, `${context.packageName} API`)
      .replace(
        new RegExp(`^package ${runtimePackageName}$`, 'm'),
        `package ${context.packageName}`,
      );
    const bannerBlock = `${referenceBannerLine}\n\n`;
    const headed = renamed.startsWith(bannerBlock)
      ? `${context.header}${renamed.slice(bannerBlock.length)}`
      : renamed;
    return this.goSourceService.sortImportGroups(headed);
  }
}
