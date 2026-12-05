import type { IGoBaselineSeed, IGoSeedPlan, ISeedHost } from './interfaces/seed-plan.interface.ts';

/** The pnpm script that seeds the module cache. */
export const seedCommand: string;

/** The pin list, relative to the repository root. */
export const pinFile: string;

/** The Go parity baselines whose tests' modules are seeded, relative to the repository root. */
export const baselineFile: string;

/** Reads the Go parity baselines and their pinned `go.mod` and `go.sum` hashes; none when the list is absent. */
export function listGoBaselines(repositoryRoot: string): IGoBaselineSeed[];

/** The Go toolchains whose modules are seeded. */
export const goToolchainVersions: readonly string[];

/** Names a machine as Go's toolchain modules do, such as `windows-amd64`; defaults to this machine. */
export function describeGoPlatform(host?: ISeedHost): string;

/** Lists the `golang.org/toolchain` module pins to seed for a machine; defaults to this machine. */
export function listToolchainModules(host?: ISeedHost): string[];

/** Hashes a machine's toolchain modules into their cache key; defaults to this machine. */
export function computeGoToolchainCacheKey(host?: ISeedHost): string;

/** Writes the `go.mod` of the scratch module that requires every pin. */
export function renderScratchGoMod(pins: readonly string[]): string;

/** Lists the distinct `module@version` entries of `go mod graph` output. */
export function parseModuleGraph(graphText: string): string[];

/** Plans the seed without running it. */
export function planGoSeed(repositoryRoot: string, host?: ISeedHost): IGoSeedPlan;

/** Fails, naming `pnpm seed:go`, unless the module cache was seeded for the current pins. */
export function requireGoModuleCache(repositoryRoot: string): void;

/** Fails, naming `pnpm seed:go`, unless the toolchain modules were seeded for this machine. */
export function requireGoToolchainCache(repositoryRoot: string): void;

/** Downloads every pinned module and its module graph into the cache, online, and records the key. */
export function seedGoModules(repositoryRoot: string): void;
