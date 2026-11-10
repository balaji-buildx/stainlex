/**
 * How far a registered target writer is released (ruling ON-22). Unconfirmed name.
 *
 * @remarks
 * Only a `shipped` writer is a shipped target: `build`, `lint` and `watch` write it, and its config
 * keys are judged as a generated target's. A `preview` writer is registered so its conformance driver
 * can run against it (`stainlex conformance --target <it>`), but for every other command its target
 * stays as it was before the writer existed: one `Config/NotYetHonoured` Warning, and not built. A
 * writer moves to `shipped` at its milestone's gate.
 */
export enum TargetReleaseState {
  shipped = 'shipped',
  preview = 'preview',
}
