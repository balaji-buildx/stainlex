import type { ChildProcess } from 'node:child_process';

/**
 * A child process `ChildProcessService` started and has not yet seen end.
 */
export interface IActiveChildProcess {
  /** The process. */
  child: ChildProcess;
  /** Settles once it has exited and its output streams have closed. Never rejects. */
  closed: Promise<void>;
}
