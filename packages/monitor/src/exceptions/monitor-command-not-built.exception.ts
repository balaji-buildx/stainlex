import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised by a monitor command, or a monitor port, whose F48 task has not landed in this build of stainlex.
 *
 * @remarks
 * Exit `2`: the command exists in the surface but cannot be used yet. Every method of `createMonitorModule` and
 * every `services/not-built.*` adapter raises it until its task replaces the binding in `monitor.module.ts` or in
 * core's `monitor.wiring.ts` (pre-flight C3), so a half-built monitor never reports a result it did not compute.
 */
export class MonitorCommandNotBuiltException extends DomainException {
  readonly code = 'monitorCommandNotBuilt';

  readonly exitCode = 2;

  /**
   * @param command - what is not built, as the user would name it, such as `monitor run` or `the HTTP requester`.
   */
  constructor(readonly command: string) {
    super(`The monitor's ${command} is not built yet in this version of stainlex.`);
  }
}
