/**
 * The stages of a build, in the order they run (phase 1 plan, M0 generation task 11).
 *
 * @remarks
 * `lint` and `build` share the pipeline and differ only in their last stage: `lint` stops once the
 * SDK model is built and prints diagnostics only (F42), and `build` goes on to write every target.
 */
export enum BuildStage {
  discover = 'discover',
  loadConfig = 'loadConfig',
  validateConfig = 'validateConfig',
  resolveEditions = 'resolveEditions',
  loadSpec = 'loadSpec',
  reportUnhonouredKeys = 'reportUnhonouredKeys',
  stopOnFatal = 'stopOnFatal',
  buildSdkModel = 'buildSdkModel',
  writeTargets = 'writeTargets',
}
