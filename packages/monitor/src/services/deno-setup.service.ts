import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { IDiagnostic } from '@stainlex/diagnostics';
import type { IProcessRunner } from '@stainlex/writer-kit';

import { denoPins } from '../constants/deno-pins.constant.js';
import {
  denoCacheArguments,
  denoCacheLayout,
  denoCacheLockFileName,
  denoCacheModuleFileName,
  denoCacheOutputLimitChars,
  denoCacheTimeoutMs,
  denoChildEnvironment,
  denoDownloadHosts,
  denoDownloadTimeoutMs,
  denoSetupMarkerName,
} from '../constants/deno-setup.constant.js';
import { DenoArchiveInvalidException } from '../exceptions/deno-archive-invalid.exception.js';
import type { IDenoPins } from '../interfaces/i-deno-pins.js';
import type { IDenoSetupEnvironment } from '../interfaces/i-deno-setup-environment.js';
import type { IDenoPlatform } from '../interfaces/i-deno-platform.js';
import type { IDenoSetupListener } from '../interfaces/i-deno-setup-listener.js';
import type { IDenoSetupOutcome } from '../interfaces/i-deno-setup-outcome.js';
import type { IDenoSetupRequest } from '../interfaces/i-deno-setup-request.js';
import type { IDenoSetupTarget } from '../interfaces/i-deno-setup-target.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';
import { extractDenoExecutable } from './deno-archive.function.js';
import {
  findForeignDirectory,
  isSetUp,
  listRegistryUrls,
  placeExecutable,
  replaceDirectory,
  toCacheRefusal,
  toError,
  toNpmRegistryUrl,
  toRegistryRefusal,
  writeMarkers,
} from './deno-setup.function.js';

/**
 * Downloads the pinned Deno, checks it, and caches every script library against the pinned lock (`stainlex monitor
 * setup`, R2, R-18): the only monitor code that reaches the network on purpose (P8).
 *
 * @remarks
 * - Every refusal is a diagnostic in the outcome, never a rejection: an unpinned platform
 *   (`Monitor/DenoPlatformUnsupported`), a zip whose SHA-256 differs (`Monitor/DenoDownloadMismatch`), a lock the
 *   frozen cache refuses (`Monitor/DenoLibraryMismatch`), and a failed download or `deno cache`
 *   (`Monitor/DenoSetupFailed`). Only a file-system fault rejects.
 * - Each URL goes to the listener before anything is sent to it. The download follows a redirect only to
 *   {@link denoDownloadHosts}; Deno itself fetches the libraries from the registry.
 * - Nothing reaches the target before the zip's hash matches. The executable is written into a temporary directory
 *   beside its own and renamed into place; `deno cache` fills a fresh `DENO_DIR` beside the target, renamed into
 *   place only when it exits `0`. Deno checks every tarball against the lock itself ("Tarball checksum did not
 *   match", spike 1110), so the lock is not read back. The markers are written last, so a failure never leaves a
 *   trusted cache, and matching markers mean no request at all.
 */
export class DenoSetupService {
  /**
   * @param httpRequester - downloads the zip; production binds `NodeHttpRequester`.
   * @param processRunner - runs `deno cache`; production binds core's `ChildProcessService`.
   * @param environment - the cache directory, the `DENO_DIR`, the release URL and the registry, as core's
   *   `EnvService` resolves them, so setup writes the `DENO_DIR` the script sandbox reads.
   * @param pins - the Deno release, its zips and the lock; {@link denoPins} unless a spec passes its own.
   */
  constructor(
    private readonly httpRequester: IHttpRequester,
    private readonly processRunner: IProcessRunner,
    private readonly environment: IDenoSetupEnvironment,
    private readonly pins: IDenoPins = denoPins,
  ) {}

  /**
   * Sets Deno up for one platform, or confirms it already is.
   *
   * @param request - the platform and whether only the binary is wanted.
   * @param listener - hears each URL before it is fetched.
   * @param signal - interrupts the download; an interrupted setup writes nothing.
   * @returns the URLs fetched, the paths, whether it was already set up, and the refusal if any.
   */
  async setUp(
    request: IDenoSetupRequest,
    listener: IDenoSetupListener,
    signal: AbortSignal,
  ): Promise<IDenoSetupOutcome> {
    const platform = this.pins.platforms.find(
      (entry) => entry.platform === request.platform && entry.arch === request.arch,
    );
    if (platform === undefined) {
      const diagnostics = [this.toUnsupportedPlatform(request)];
      return {
        fetchedUrls: [],
        denoPath: null,
        denoDirectory: null,
        isAlreadySetUp: false,
        diagnostics,
      };
    }
    const target = this.resolveTarget(request, platform);
    const paths = { denoPath: target.denoPath, denoDirectory: target.denoDirectory };
    if (await isSetUp(target)) {
      return { fetchedUrls: [], ...paths, isAlreadySetUp: true, diagnostics: [] };
    }
    const fetchedUrls: string[] = [];
    const announce = (url: string): void => {
      fetchedUrls.push(url);
      listener.onFetch(url);
    };
    const diagnostic =
      toRegistryRefusal(target, this.environment.npmRegistry) ??
      (await this.install(target, announce, signal));
    const diagnostics = diagnostic === null ? [] : [diagnostic];
    return { fetchedUrls, ...paths, isAlreadySetUp: false, diagnostics };
  }

  /**
   * Resolves where one setup reads from and writes to, through {@link denoCacheLayout}.
   *
   * @param request - the setup request.
   * @param platform - the pinned zip for the request's platform.
   * @returns the target: the binary under the cache directory, the `DENO_DIR` the environment names.
   */
  private resolveTarget(request: IDenoSetupRequest, platform: IDenoPlatform): IDenoSetupTarget {
    const platformName = `${platform.platform}-${platform.arch}`;
    const binaryDirectory = join(
      this.environment.cacheDirectory,
      denoCacheLayout.toolDirectory,
      this.pins.version,
      platformName,
    );
    const executableSuffix = platform.platform === 'win32' ? '.exe' : '';
    const keyLines = [
      `deno ${this.pins.version}`,
      platformName,
      platform.sha256,
      JSON.stringify(this.pins.lock),
    ];
    return {
      archiveUrl: `${this.environment.releaseUrl}/${platform.asset}`,
      archiveSha256: platform.sha256,
      binaryDirectory,
      denoPath: join(binaryDirectory, `${denoCacheLayout.executableName}${executableSuffix}`),
      denoDirectory: request.isBinaryOnly ? null : this.environment.denoDirectory,
      npmRegistry: toNpmRegistryUrl(this.environment.npmRegistry),
      setupKey: createHash('sha256').update(keyLines.join('\n')).digest('hex'),
    };
  }

  /**
   * Downloads, checks and places the executable, caches the libraries, then writes the markers.
   *
   * @param target - where to read from and write to.
   * @param announce - records and announces a URL before it is fetched.
   * @param signal - interrupts the download.
   * @returns the refusal, or `null` once everything is in place.
   */
  private async install(
    target: IDenoSetupTarget,
    announce: (url: string) => void,
    signal: AbortSignal,
  ): Promise<IDiagnostic | null> {
    const foreignDirectory = await findForeignDirectory(target);
    if (foreignDirectory !== null) {
      return toError(
        'Monitor/DenoSetupFailed',
        `${foreignDirectory} exists and is not a directory stainlex set up (no ${denoSetupMarkerName}); it was left as it is. Move it away, or choose another directory.`,
      );
    }
    const executable = await this.fetchExecutable(target, announce, signal);
    if (!(executable instanceof Uint8Array)) {
      return executable;
    }
    await placeExecutable(target, executable);
    if (target.denoDirectory !== null) {
      listRegistryUrls(this.pins, target.npmRegistry).forEach(announce);
      const refusal = await this.cacheLibraries(target, target.denoDirectory);
      if (refusal !== null) {
        return refusal;
      }
    }
    await writeMarkers(target);
    return null;
  }

  /**
   * Announces and downloads the zip, then checks it and reads the executable out of it.
   *
   * @param target - the zip's URL and pinned hash.
   * @param announce - records and announces each URL before it is fetched.
   * @param signal - interrupts the download.
   * @returns the executable's bytes, or the refusal of {@link download} or {@link readExecutable}.
   */
  private async fetchExecutable(
    target: IDenoSetupTarget,
    announce: (url: string) => void,
    signal: AbortSignal,
  ): Promise<Uint8Array | IDiagnostic> {
    announce(target.archiveUrl);
    const archive = await this.download(target.archiveUrl, announce, signal);
    return archive instanceof Uint8Array ? this.readExecutable(target, archive) : archive;
  }

  /**
   * GETs the zip, following a redirect only to {@link denoDownloadHosts}, and announcing each target first.
   *
   * @param url - the zip's URL.
   * @param announce - records and announces each redirect target before it is fetched.
   * @param signal - interrupts the download.
   * @returns the body, or `Monitor/DenoSetupFailed` naming the URL for no response, a refused redirect, a status
   *   other than `200` or an interruption.
   */
  private async download(
    url: string,
    announce: (url: string) => void,
    signal: AbortSignal,
  ): Promise<Uint8Array | IDiagnostic> {
    const exchange = await this.httpRequester.send(
      {
        method: 'GET',
        url,
        headers: {},
        body: null,
        timeoutMs: denoDownloadTimeoutMs,
        allowedHosts: denoDownloadHosts,
        redirectListener: { onRedirect: announce },
      },
      signal,
    );
    if (exchange.failure !== null) {
      return toError('Monitor/DenoSetupFailed', `GET ${url} failed: ${exchange.failure.reason}.`);
    }
    if (exchange.status !== 200) {
      return toError('Monitor/DenoSetupFailed', `GET ${url} answered ${String(exchange.status)}.`);
    }
    if (signal.aborted) {
      return toError('Monitor/DenoSetupFailed', `Setup was interrupted after GET ${url}.`);
    }
    return exchange.body;
  }

  /**
   * Checks the zip against its pinned SHA-256, then reads the executable out of it.
   *
   * @param target - the pinned hash and the URL, for the message.
   * @param archive - the downloaded zip.
   * @returns the executable's bytes, `Monitor/DenoDownloadMismatch` naming both hashes, or `Monitor/DenoSetupFailed`
   *   for a zip of another shape.
   */
  private readExecutable(target: IDenoSetupTarget, archive: Uint8Array): Uint8Array | IDiagnostic {
    const actual = createHash('sha256').update(archive).digest('hex');
    if (actual !== target.archiveSha256) {
      return toError(
        'Monitor/DenoDownloadMismatch',
        `The Deno archive from ${target.archiveUrl} has SHA-256 ${actual}, not the pinned ${target.archiveSha256}. Nothing was written.`,
      );
    }
    try {
      return extractDenoExecutable(archive);
    } catch (error) {
      if (error instanceof DenoArchiveInvalidException) {
        return toError(error.code, error.message);
      }
      throw error;
    }
  }

  /**
   * Runs `deno cache` frozen against the pinned lock into a fresh `DENO_DIR` beside the target, and renames it into
   * place when it exits `0`.
   *
   * @param target - the executable and the registry.
   * @param denoDirectory - the target `DENO_DIR`.
   * @returns the refusal, or `null` once the cache is in place.
   */
  private async cacheLibraries(
    target: IDenoSetupTarget,
    denoDirectory: string,
  ): Promise<IDiagnostic | null> {
    await mkdir(dirname(denoDirectory), { recursive: true });
    const scratchDirectory = await mkdtemp(join(tmpdir(), 'stainlex-deno-setup-'));
    const freshDirectory = await mkdtemp(`${denoDirectory}.tmp-`);
    try {
      const moduleSource = this.pins.libraries.map(({ specifier }) => `import '${specifier}';\n`);
      await writeFile(join(scratchDirectory, denoCacheModuleFileName), moduleSource.join(''));
      await writeFile(
        join(scratchDirectory, denoCacheLockFileName),
        JSON.stringify(this.pins.lock),
      );
      const outcome = await this.processRunner.run({
        command: target.denoPath,
        args: denoCacheArguments,
        cwd: scratchDirectory,
        environment: {
          DENO_DIR: freshDirectory,
          NPM_CONFIG_REGISTRY: target.npmRegistry,
          ...denoChildEnvironment,
        },
        timeoutMs: denoCacheTimeoutMs,
        outputLimitChars: denoCacheOutputLimitChars,
        isEnvironmentIsolated: false,
      });
      const refusal = toCacheRefusal(outcome);
      if (refusal === null) {
        await replaceDirectory(freshDirectory, denoDirectory);
      }
      return refusal;
    } finally {
      await rm(scratchDirectory, { recursive: true, force: true });
      await rm(freshDirectory, { recursive: true, force: true });
    }
  }

  /**
   * @param request - the unpinned platform.
   * @returns `Monitor/DenoPlatformUnsupported`, naming the platform and the pinned ones.
   */
  private toUnsupportedPlatform(request: IDenoSetupRequest): IDiagnostic {
    const pinned = this.pins.platforms.map(({ platform, arch }) => `${platform}-${arch}`);
    return toError(
      'Monitor/DenoPlatformUnsupported',
      `Deno ${this.pins.version} is not pinned for ${request.platform}-${request.arch}; the pinned platforms are ${pinned.join(', ')}.`,
    );
  }
}
