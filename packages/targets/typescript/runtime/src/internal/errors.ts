/**
 * Whether a thrown value is a fetch abort: a spec-compliant `AbortError`, or the cancellation Expo's
 * fetch reports with a message instead.
 */
export const isAbortError = (err: unknown): boolean => {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const { name, message } = err as { name?: unknown; message?: unknown };
  return name === 'AbortError' || String(message).includes('FetchRequestCanceledException');
};

/**
 * Turns anything that was thrown into an `Error`: an `Error` as is, an error-like object from another
 * realm with its message, stack, cause and name, any other object as its JSON, and a primitive as its text.
 */
export const castToError = (err: unknown): Error => {
  if (err instanceof Error) {
    return err;
  }
  if (typeof err === 'object' && err !== null) {
    if (Object.prototype.toString.call(err) === '[object Error]') {
      const { message, cause, stack, name } = err as Error & { cause?: unknown };
      const error = new Error(message);
      if (cause !== undefined && cause !== null) {
        // Assigned rather than passed to the constructor: not every runtime's `Error` takes a cause.
        Object.assign(error, { cause });
      }
      if (typeof stack === 'string' && stack !== '') {
        error.stack = stack;
      }
      if (name !== '') {
        error.name = name;
      }
      return error;
    }
    try {
      return new Error(JSON.stringify(err));
    } catch {
      // A circular object has no JSON; fall through to its text.
    }
  }
  return new Error(String(err));
};
