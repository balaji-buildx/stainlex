/**
 * How long `lint --watch` waits after the last change to a watched file before it lints again,
 * in milliseconds.
 *
 * @remarks
 * Trailing: every change restarts the wait, so a burst of saves (an editor's write-then-rename, a
 * formatter on save, a branch switch) gives one run on the burst's last content.
 */
export const watchDebounceMs = 200;
