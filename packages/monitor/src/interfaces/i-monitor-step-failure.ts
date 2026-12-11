import type { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';

/**
 * Why a step failed (F48, appendix C.2). A network failure or a timeout is a value of this shape, never a throw
 * (appendix D.1 `IMonitorHttpExchange.failure`).
 */
export interface IMonitorStepFailure {
  /** The kind of failure. */
  kind: MonitorFailureKind;
  /** One redacted line, such as `connection refused` or `no response in 30000 ms`. */
  reason: string;
}
