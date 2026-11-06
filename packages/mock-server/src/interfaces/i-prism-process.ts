import type { ILaunchedProcess } from './i-launched-process.js';

/**
 * A Prism process being started or stopped, with what the adapter tracks about it.
 */
export interface IPrismProcess {
  /** The process, as the launcher started it: its exit, and the tree kill that stops it. */
  launched: ILaunchedProcess;
  /** Whether Prism has printed its "listening" line, which it does once bound to its port. */
  hasListened(): boolean;
  /** The last part of Prism's stdout and stderr, for an error message. */
  readOutputTail(): string;
}
