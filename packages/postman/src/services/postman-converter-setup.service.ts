import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';

import {
  type IChildProcessOutcome,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';

import {
  defaultNpmRegistry,
  npmCiArguments,
  npmCiOutputLimitChars,
  npmCiTimeoutMs,
  npmInstallDirectoryName,
  pinnedConverterDirectory,
  pinnedConverterFileNames,
  pinnedConverterLockFileName,
  postmanConverterMarkerName,
  postmanConverterPackageName,
  postmanConverterVersion,
} from '../constants/postman-converter-setup.constant.js';
import { PostmanConverterSetupFailedException } from '../exceptions/postman-converter-setup-failed.exception.js';
import type { IConverterPackageManifest } from '../interfaces/i-converter-package-manifest.js';
import type { IPostmanConverterSetupEnvironment } from '../interfaces/i-postman-converter-setup-environment.js';
import type { IPostmanConverterSetupListener } from '../interfaces/i-postman-converter-setup-listener.js';
import type { IPostmanConverterSetupOutcome } from '../interfaces/i-postman-converter-setup-outcome.js';

/** A URL's user name and password (`//user:secret@`), which no message may carry. */
const urlCredentialsPattern = /(?<scheme>[a-z][\w+.-]*:\/\/)[^\s/@]+@/giu;

/** A URL's query and fragment, which may carry a token, up to the next space or quote. */
const urlQueryPattern = /(?<base>[a-z][\w+.-]*:\/\/[^\s?#"']*)[?#][^\s"']*/giu;

/**
 * Installs the pinned `openapi-to-postmanv2` into the stainlex cache (`stainlex postman setup`, design §2.5, D161,
 * D163): the only Postman code that reaches the network to install anything (P8).
 *
 * @remarks
 * - The two pinned files are copied into a fresh directory beside the target, and `npm ci` (through the npm toolchain,
 *   run on stainlex's own Node) installs from the lock alone: no install script, and npm refuses any tarball whose
 *   integrity differs. `NPM_CONFIG_REGISTRY` reaches npm when set.
 * - The installed converter's `package.json` must name the pin; only then is the directory renamed into place, and the
 *   marker (the lock's SHA-256) is written last, so a failure never leaves a trusted cache.
 * - A target whose marker matches runs nothing. A target that exists and is not one setup made is refused, never
 *   deleted.
 * - The registry is announced before `npm ci` starts, without credentials; every failure message is stripped of them
 *   too ({@link PostmanConverterSetupFailedException}).
 */
export class PostmanConverterSetupService {
  /**
   * @param processRunner - runs `npm ci`; production binds core's `ChildProcessService`.
   * @param toolchain - resolves stainlex's Node and npm's CLI script (`STAINLEX_TOOLCHAIN_NPM`).
   * @param environment - the converter directory and the registry, as core's `EnvService` resolves them.
   * @param pinnedDirectory - the directory holding the pinned `package.json` and lock; {@link pinnedConverterDirectory}
   *   unless a spec passes its own.
   */
  constructor(
    private readonly processRunner: IProcessRunner,
    private readonly toolchain: IToolchain,
    private readonly environment: IPostmanConverterSetupEnvironment,
    private readonly pinnedDirectory: string = pinnedConverterDirectory,
  ) {}

  /**
   * Installs the pinned converter, or confirms it already is.
   *
   * @param listener - hears the registry before `npm ci` starts.
   * @returns the directory, the registry announced, and whether it was already set up.
   * @throws PostmanConverterSetupFailedException for a refused registry, a target setup did not create, a failed
   *   `npm ci` or an installed version that is not the pin; nothing is trusted after it.
   */
  async setUp(listener: IPostmanConverterSetupListener): Promise<IPostmanConverterSetupOutcome> {
    const { converterDirectory, npmRegistry } = this.environment;
    const lock = await readFile(join(this.pinnedDirectory, pinnedConverterLockFileName));
    const setupKey = createHash('sha256').update(lock).digest('hex');
    if ((await this.readMarker(converterDirectory)) === setupKey) {
      return { converterDirectory, registryUrl: null, isAlreadySetUp: true };
    }
    const registryUrl = this.toAnnouncedRegistry(npmRegistry);
    await this.refuseForeignDirectory(converterDirectory);
    listener.onFetch(registryUrl);
    await this.installIntoPlace(converterDirectory, npmRegistry, setupKey);
    return { converterDirectory, registryUrl, isAlreadySetUp: false };
  }

  /**
   * Installs into a fresh directory beside the target, renames it into place, then writes the marker, the last write.
   *
   * @param converterDirectory - the target.
   * @param npmRegistry - `NPM_CONFIG_REGISTRY`, passed to npm when set.
   * @param setupKey - the pinned lock's SHA-256, which the marker holds.
   * @returns once the converter is in place and marked; the fresh directory is removed whatever happens.
   * @throws PostmanConverterSetupFailedException from {@link install}, before the target is touched.
   */
  private async installIntoPlace(
    converterDirectory: string,
    npmRegistry: string | null,
    setupKey: string,
  ): Promise<void> {
    await mkdir(dirname(converterDirectory), { recursive: true });
    const freshDirectory = await mkdtemp(`${converterDirectory}.tmp-`);
    try {
      await this.install(freshDirectory, npmRegistry);
      await rm(converterDirectory, { recursive: true, force: true });
      await rename(freshDirectory, converterDirectory);
      await writeFile(join(converterDirectory, postmanConverterMarkerName), setupKey);
    } finally {
      await rm(freshDirectory, { recursive: true, force: true });
    }
  }

  /**
   * Copies the pinned files into the fresh directory, runs `npm ci` there and checks the installed version.
   *
   * @param freshDirectory - the empty directory beside the target.
   * @param npmRegistry - `NPM_CONFIG_REGISTRY`, passed to npm when set.
   * @returns once the pinned converter is installed there, with no marker.
   * @throws PostmanConverterSetupFailedException when `npm ci` fails or installs another version.
   */
  private async install(freshDirectory: string, npmRegistry: string | null): Promise<void> {
    await Promise.all(
      pinnedConverterFileNames.map((fileName) =>
        copyFile(join(this.pinnedDirectory, fileName), join(freshDirectory, fileName)),
      ),
    );
    const outcome = await this.processRunner.run({
      command: this.toolchain.resolve(ToolchainKind.nodePackage),
      args: [this.toolchain.resolve(ToolchainKind.npm), ...npmCiArguments],
      cwd: freshDirectory,
      environment: npmRegistry === null ? {} : { NPM_CONFIG_REGISTRY: npmRegistry },
      timeoutMs: npmCiTimeoutMs,
      outputLimitChars: npmCiOutputLimitChars,
      isEnvironmentIsolated: false,
    });
    const failure = this.describeNpmFailure(outcome);
    if (failure !== null) {
      throw new PostmanConverterSetupFailedException(this.redactUrls(failure));
    }
    await this.requirePinnedVersion(freshDirectory);
  }

  /**
   * Checks the installed converter's `package.json` names the pin.
   *
   * @param installDirectory - the directory `npm ci` installed into.
   * @returns once the installed version is {@link postmanConverterVersion}.
   * @throws PostmanConverterSetupFailedException naming the installed version, or that none is installed.
   */
  private async requirePinnedVersion(installDirectory: string): Promise<void> {
    const manifestPath = join(
      installDirectory,
      npmInstallDirectoryName,
      postmanConverterPackageName,
      'package.json',
    );
    const text = await readFile(manifestPath, 'utf8').catch(() => null);
    const manifest: IConverterPackageManifest | null =
      text === null ? null : (JSON.parse(text) as IConverterPackageManifest);
    const installed = manifest?.version ?? null;
    if (installed !== postmanConverterVersion) {
      const found = installed === null ? 'no version' : `version ${installed}`;
      throw new PostmanConverterSetupFailedException(
        `npm ci installed ${found} of ${postmanConverterPackageName}, not the pinned ${postmanConverterVersion}.`,
      );
    }
  }

  /**
   * Reads the target's marker.
   *
   * @param converterDirectory - the target.
   * @returns the marker's content, or `null` when it cannot be read (no target, no marker).
   */
  private async readMarker(converterDirectory: string): Promise<string | null> {
    return readFile(join(converterDirectory, postmanConverterMarkerName), 'utf8').catch(() => null);
  }

  /**
   * Refuses a target setup would replace but did not create: one that exists, holds no marker, and holds anything but
   * what setup itself puts there before its marker (the pinned files and `node_modules`), or is not a directory.
   *
   * @param converterDirectory - the target.
   * @returns once the target is missing, empty, marked (a stale pin), or setup's own unmarked install.
   * @throws PostmanConverterSetupFailedException naming the target, which is left as it is: also for a path that
   *   cannot be read as a directory (a regular file, no permission), which the rename would otherwise delete.
   */
  private async refuseForeignDirectory(converterDirectory: string): Promise<void> {
    const ownEntries = [...pinnedConverterFileNames, npmInstallDirectoryName];
    const entries = await readdir(converterDirectory).catch((error: unknown): string[] | null => {
      const isMissing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
      return isMissing ? [] : null;
    });
    const isForeign =
      entries === null ||
      (!entries.includes(postmanConverterMarkerName) &&
        entries.some((entry) => !ownEntries.includes(entry)));
    if (isForeign) {
      throw new PostmanConverterSetupFailedException(
        `${converterDirectory} exists and is not a directory stainlex set up (no ${postmanConverterMarkerName}); it was left as it is. Move it away, or set STAINLEX_POSTMAN_CONVERTER_DIR to another directory.`,
        [converterDirectory],
      );
    }
  }

  /**
   * Maps the registry to what setup announces: its scheme, host and path, with no user name, password, query or
   * fragment.
   *
   * @param npmRegistry - `NPM_CONFIG_REGISTRY`, or `null` for {@link defaultNpmRegistry}.
   * @returns the announced URL.
   * @throws PostmanConverterSetupFailedException when the registry is not an http or https URL; its value is not
   *   echoed, since it may hold a token.
   */
  private toAnnouncedRegistry(npmRegistry: string | null): string {
    const chosen = npmRegistry ?? defaultNpmRegistry;
    const url = URL.canParse(chosen) ? new URL(chosen) : null;
    if (url === null || !['http:', 'https:'].includes(url.protocol)) {
      throw new PostmanConverterSetupFailedException(
        'NPM_CONFIG_REGISTRY is not an http or https URL; nothing was fetched.',
      );
    }
    return `${url.protocol}//${url.host}${url.pathname}`;
  }

  /**
   * Reads how `npm ci` ended.
   *
   * @param outcome - the process's exit and output.
   * @returns `null` on exit `0`; otherwise why it did not start, its time limit, or its exit and the first line of
   *   its error output.
   */
  private describeNpmFailure(outcome: IChildProcessOutcome): string | null {
    const { spawnError, timedOut, exitCode, signal, stderr } = outcome;
    if (spawnError !== null) {
      return `npm ci did not start: ${spawnError}`;
    }
    if (timedOut) {
      return `npm ci ran past ${String(npmCiTimeoutMs)} ms and was stopped.`;
    }
    if (exitCode === 0) {
      return null;
    }
    const firstLine = stderr
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line !== '');
    return `npm ci exited with ${String(exitCode ?? signal)}: ${firstLine ?? 'no output'}`;
  }

  /**
   * Strips every URL in a message of its user name, password, query and fragment, so no registry credential npm
   * echoes reaches the user's terminal or a log.
   *
   * @param text - the message.
   * @returns the message with each URL reduced to its scheme, host and path.
   */
  private redactUrls(text: string): string {
    return text.replace(urlCredentialsPattern, '$<scheme>').replace(urlQueryPattern, '$<base>');
  }
}
