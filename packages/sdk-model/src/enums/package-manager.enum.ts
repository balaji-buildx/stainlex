/**
 * The package manager a generated TypeScript SDK's repository scripts and CI workflow use,
 * `targets.typescript.options.package_manager` (F21, F34, M2c task 107). The values are the config
 * reference's `pnpm` and `yarn`, and `npm`, which only a docs comment shows (UNCONFIRMED, F21).
 */
export enum PackageManager {
  /** The default from edition `typescript.2025-10-10` (F3). */
  pnpm = 'pnpm',
  /** The default under edition `typescript.2025-10-08` (F3). */
  yarn = 'yarn',
  /** Accepted, with a note (F21; UNCONFIRMED). */
  npm = 'npm',
}
