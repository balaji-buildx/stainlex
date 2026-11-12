import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { ISecuritySchemeModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { isClientCredentialsScheme } from '../constants/client-credentials-scheme.constant.js';
import { runtimePlaceholders } from '../constants/runtime-placeholders.constant.js';

/** `runtime/src/`, resolved the same way from `src/services/` and from `dist/services/`. */
const defaultRuntimeSourceDirectory = fileURLToPath(new URL('../../runtime/src/', import.meta.url));

/**
 * The typecheck-only stand-in for the generated `src/client.ts`. It exists so the runtime compiles
 * on its own, and must never reach an SDK, where the real client takes its place.
 */
const clientStandInPath = 'client.d.ts';

/**
 * The client base template (D71). It is filled and written into the generated `src/client.ts`, never
 * shipped as a file of its own, which would be a public path the reference SDK does not have (P2).
 */
const clientBaseTemplatePath = 'client-base.ts';

/**
 * The WebSocket runtime (F14): the connection and the `internal/ws/` files under it. It ships only to
 * an SDK with a written websocket method, so no other SDK carries code for a peer it never declares
 * (D23, Review Focus 4).
 */
const webSocketRuntimePath = 'core/websocket.ts';
const webSocketRuntimeDirectory = 'internal/ws/';

/**
 * The OAuth2 client-credentials token manager (F11 contract 6, protocol task 44). It ships only in
 * an SDK with an OAuth2 scheme that has a token URL (protocol task 45): every other SDK would carry
 * it as dead code, and its `__security: {}` would move an older edition's output (Review Focus 4).
 */
const oauthTokenManagerPath = 'internal/oauth.ts';

/**
 * `createClient` (F21, `enable_treeshaking`). It ships only in an SDK with the option on: every other
 * SDK would carry it as dead code, and its `Partial<Client>` type would be a public name the
 * reference SDK does not have.
 */
const treeShakableRuntimePath = 'tree-shakable.ts';

/** The runtime's own unit tests. They test the runtime here and never ship. */
const runtimeSpecSuffix = '.spec.ts';

/**
 * Copies the SDK runtime files (`runtime/src/**`) into the SDK's `src/`, renaming the runtime's
 * placeholders for the SDK (architecture v2, SDK runtime files), and reads the client base template.
 *
 * @remarks
 * The runtime files are hand-written SDK code shaped like the reference SDK, so apart from the three
 * placeholder names they are copied byte for byte: `BaseStainlexClient` becomes `Base<Client>`, which
 * the runtime types its client as; `StainlexClient` becomes the client class; `StainlexError` becomes
 * the root error class (F16). The runtime's specs, its client stand-in and the client base template
 * are left behind, and so is the OAuth2 token manager unless a scheme has a token URL, and the
 * WebSocket runtime in an SDK without a websocket method. `core/pagination.ts` ships in every SDK,
 * paginated or not, as the reference's does, because the client base's `getAPIList` and
 * `requestAPIList` use it (N1). A templated runtime file, such as `core/streaming.ts` (M2-Q23) or
 * `internal/uploads.ts` (M2-Q21), is read with its slot markers like any other; the writer fills it
 * from its own slot set before it ships (`StreamingHandlerFillService`, `MultipartFormatFillService`).
 */
export class RuntimeFilesService {
  /**
   * @param runtimeSourceDirectory - the runtime tree to copy; this package's `runtime/src/` by default.
   */
  constructor(private readonly runtimeSourceDirectory: string = defaultRuntimeSourceDirectory) {}

  /**
   * Reads every runtime file that ships, renamed for one SDK.
   *
   * @param clientClassName - the SDK's client class, for example `Acme`.
   * @param shipsWebSocketRuntime - whether the SDK has a written websocket method
   *   (`hasWrittenWebSocketMethod`), so `core/websocket.ts` and `internal/ws/` ship too.
   * @param securitySchemes - the client's security schemes: an OAuth2 one with a token URL ships
   *   `internal/oauth.ts`.
   * @param isTreeShakable - whether the SDK has `enable_treeshaking` on, so `tree-shakable.ts` ships.
   * @returns the files at `src/<path inside runtime/src>`, sorted by path so output order never
   *   depends on the file system (P3).
   */
  async readRuntimeFiles(
    clientClassName: string,
    shipsWebSocketRuntime: boolean,
    securitySchemes: readonly ISecuritySchemeModel[],
    isTreeShakable = false,
  ): Promise<IOutputFile[]> {
    const isTokenManagerShipped = securitySchemes.some(isClientCredentialsScheme);
    const relativePaths = (await this.listShippedPaths(shipsWebSocketRuntime))
      .filter((path) => isTokenManagerShipped || path !== oauthTokenManagerPath)
      .filter((path) => isTreeShakable || path !== treeShakableRuntimePath)
      .sort();
    return Promise.all(
      relativePaths.map(async (relativePath) => {
        const content = await readFile(join(this.runtimeSourceDirectory, relativePath), 'utf8');
        return {
          path: `src/${relativePath}`,
          content: this.renamePlaceholders(content, clientClassName),
        };
      }),
    );
  }

  /**
   * Renames the runtime's placeholder class names for one SDK, in a runtime file or in the
   * client base template: the one place they are renamed.
   *
   * @param text - the runtime text.
   * @param clientClassName - the SDK's client class, for example `Acme`.
   * @returns the text with `BaseStainlexClient`, `StainlexClient`, `StainlexError` and
   *   `PartialStainlexClient` renamed.
   */
  renamePlaceholders(text: string, clientClassName: string): string {
    return runtimePlaceholders.reduce(
      (renamed, { pattern, prefix, suffix }) =>
        renamed.replace(pattern, `${prefix}${clientClassName}${suffix}`),
      text,
    );
  }

  /**
   * Reads the client base template, `runtime/src/client-base.ts`, as written: placeholders and slot
   * markers included, for `ClientBaseTemplateService.buildClientBase` to rename and fill.
   *
   * @returns the template's text.
   */
  async readClientBaseTemplate(): Promise<string> {
    return readFile(join(this.runtimeSourceDirectory, clientBaseTemplatePath), 'utf8');
  }

  /**
   * Lists the runtime files that ship, as POSIX paths relative to `runtime/src/`.
   *
   * @param shipsWebSocketRuntime - whether the WebSocket runtime ships.
   */
  private async listShippedPaths(shipsWebSocketRuntime: boolean): Promise<string[]> {
    const entries = await readdir(this.runtimeSourceDirectory, {
      recursive: true,
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(this.runtimeSourceDirectory, join(entry.parentPath, entry.name))
          .split(sep)
          .join('/'),
      )
      .filter(
        (path) =>
          path !== clientStandInPath &&
          path !== clientBaseTemplatePath &&
          (shipsWebSocketRuntime || !this.isWebSocketRuntimePath(path)) &&
          !path.endsWith(runtimeSpecSuffix),
      );
  }

  /**
   * Whether a runtime path is part of the WebSocket runtime.
   *
   * @param path - a POSIX path relative to `runtime/src/`.
   * @returns `true` for `core/websocket.ts` and every file under `internal/ws/`.
   */
  private isWebSocketRuntimePath(path: string): boolean {
    return path === webSocketRuntimePath || path.startsWith(webSocketRuntimeDirectory);
  }
}
