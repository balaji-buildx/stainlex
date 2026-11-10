/** One command of the seed: what runs, with which arguments, and where. */
export interface ISeedCommand {
  /** The executable. */
  readonly command: string;
  /** Its arguments. */
  readonly args: string[];
  /** The directory it runs in. */
  readonly cwd: string;
}

/** What `tools/seed-sdk-store.mjs` will do, decided without running anything. */
export interface ISeedPlan {
  /** The `readme` fixture, which is copied before it is built. */
  readonly fixtureDirectory: string;
  /** Where the build writes the generated SDK, inside the fixture copy. */
  readonly generatedOutputPath: string;
  /** A copy of the generated SDK outside the repository, where the install runs. */
  readonly sdkPath: string;
  /** Builds the fixture with the built CLI. */
  readonly buildCommand: ISeedCommand;
  /** Installs the SDK's dependencies with its own bootstrap, online. */
  readonly installCommand: ISeedCommand;
}
