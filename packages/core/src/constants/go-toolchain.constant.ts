import { defaultGoToolchain } from '@stainlex/target-go';

/** Go's own variable that names the toolchain a `go` command runs on. */
export const goToolchainVariable = 'GOTOOLCHAIN';

/**
 * Reads the Go toolchain the conformance driver compiles on from stainlex's environment (M5 task
 * 461): a `pnpm check:matrix` cell sets `GOTOOLCHAIN=go<version>`, read from the seeded module
 * proxy, and the driver's prepare command passes it on rather than overriding it.
 *
 * @param environment - stainlex's environment, from `EnvService`.
 * @returns `GOTOOLCHAIN` when it is set and not empty; otherwise {@link defaultGoToolchain}, `local`.
 */
export function resolveGoToolchain(environment: NodeJS.ProcessEnv): string {
  const goToolchain = environment[goToolchainVariable] ?? '';
  return goToolchain === '' ? defaultGoToolchain : goToolchain;
}
