import type {
  IDenoLibrary,
  IDenoPins,
  IDenoSeedPlan,
  ISeedHost,
} from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the Deno binary and its libraries. */
export const seedCommand: string;

/** The pin file, relative to the repository root. */
export const pinFile: string;

/** Downloads a URL's bytes. */
export type DenoDownload = (url: string) => Promise<Buffer>;

/** Reads `tools/seeds/deno.json`. */
export function loadDenoPins(repositoryRoot: string): IDenoPins;

/** Plans the seed without running it; throws for a platform the pins carry no zip for. */
export function planDenoSeed(
  repositoryRoot: string,
  host?: ISeedHost,
  denoDirectory?: string,
): IDenoSeedPlan;

/** Computes the cache key: the version, this platform's zip hash and the libraries. */
export function computeDenoCacheKey(repositoryRoot: string, host?: ISeedHost): string;

/** Fails unless the archive has the pinned SHA-256. */
export function verifyDenoArchive(archive: Buffer, expectedSha256: string): void;

/** Fails unless the `deno.lock` Deno wrote records each library at its pinned integrity. */
export function verifyLibraryIntegrity(lockText: string, libraries: readonly IDenoLibrary[]): void;

/** Reads the one `deno` executable out of a release zip. */
export function extractDenoExecutable(archive: Buffer): Buffer;

/** Fails, naming `pnpm seed:deno`, unless the binary and the libraries were seeded for the pins. */
export function requireDenoSeed(repositoryRoot: string, host?: ISeedHost): void;

/** Downloads and verifies Deno, caches the libraries into `DENO_DIR`, records the key and returns it. */
export function seedDeno(
  repositoryRoot: string,
  download?: DenoDownload,
  host?: ISeedHost,
  runCache?: (step: ISeedCommand) => void,
): Promise<string>;
