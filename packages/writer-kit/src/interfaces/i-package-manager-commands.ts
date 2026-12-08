/** The commands of one package manager that a generated SDK's repository scripts and CI use (F34). */
export interface IPackageManagerCommands {
  /** The command that installs the SDK's dependencies. */
  install: string;
  /** The command prefix that runs a binary from the SDK's own devDependencies. */
  execute: string;
  /** The command prefix that runs one of the SDK's `package.json` scripts, such as `pnpm run` (`build`, `lint`, `test`, `mock`). */
  runScript: string;
  /** The CI steps that install the package manager itself, empty when the runner has it. */
  setupSteps: string;
}
