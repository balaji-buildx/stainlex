import type { ISurfaceScriptFailure } from '../interfaces/i-surface-script-failure.js';

/**
 * Reads a script's stderr for its failure report: the last line that is one. Lines after it are
 * left out, because a runner may add its own (`go run` ends with `exit status 1`).
 *
 * @param stderr - what the script wrote to stderr.
 * @returns the report, or `undefined` when no line is one (a traceback, for instance).
 */
export function parseFailure(stderr: string): ISurfaceScriptFailure | undefined {
  for (const line of stderr.trim().split('\n').reverse()) {
    try {
      // The `any` from `JSON.parse` is checked below: a line that is not a report has no string message.
      const failure = JSON.parse(line) as ISurfaceScriptFailure;
      if (typeof failure.message === 'string' && typeof failure.path === 'string') {
        return failure;
      }
    } catch {
      // Not JSON, so not the report: look at the line before it.
    }
  }
  return undefined;
}
