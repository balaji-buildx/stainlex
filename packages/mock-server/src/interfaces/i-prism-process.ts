import type { ChildProcess } from 'node:child_process';

/**
 * A Prism child process being started or stopped, with what the adapter tracks about it.
 */
export interface IPrismProcess {
  /** The spawned process. */
  child: ChildProcess;
  /**
   * Whether the process has exited, or failed to spawn at all. A method, not a field, because it
   * changes while the adapter awaits.
   */
  hasExited(): boolean;
  /** Whether Prism has printed its "listening" line, which it does once bound to its port. */
  hasListened(): boolean;
  /** Resolves once the process has exited. It never rejects. */
  exited: Promise<void>;
  /** The last part of Prism's stdout and stderr, for an error message. */
  readOutputTail(): string;
}
