/** The text an Expo fetch puts in the message of a cancelled request, which has no `AbortError` name. */
const expoCancellationText = 'FetchRequestCanceledException';

/**
 * Whether a thrown value says its fetch was cancelled: an error named `AbortError`, or, for Expo's
 * fetch, a message that mentions its cancellation exception.
 */
export const isAbortError = (err: unknown): boolean => {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const { name, message } = err as { name?: unknown; message?: unknown };
  return name === 'AbortError' || String(message).includes(expoCancellationText);
};

/**
 * Copies an error that is not an `instanceof Error` here, as one from another realm is, keeping what
 * it says about itself: message, name, stack and cause.
 */
const copyForeignError = (foreign: Error & { cause?: unknown }): Error => {
  const copy = new Error(foreign.message);
  if (foreign.cause !== undefined && foreign.cause !== null) {
    // Assigned, not passed to the constructor, which not every runtime's `Error` accepts a cause in.
    Object.assign(copy, { cause: foreign.cause });
  }
  if (typeof foreign.stack === 'string' && foreign.stack !== '') {
    copy.stack = foreign.stack;
  }
  if (foreign.name !== '') {
    copy.name = foreign.name;
  }
  return copy;
};

/**
 * Gives a caught value of any type back as an `Error`.
 *
 * An `Error` is returned as is; a foreign-realm error is copied; any other object becomes an `Error`
 * whose message is its JSON (`[object Object]` when it has none); anything else, its string form.
 */
export const castToError = (err: unknown): Error => {
  if (err instanceof Error) {
    return err;
  }
  if (typeof err !== 'object' || err === null) {
    return new Error(String(err));
  }
  if (Object.prototype.toString.call(err) === '[object Error]') {
    return copyForeignError(err as Error);
  }
  try {
    return new Error(JSON.stringify(err));
  } catch {
    return new Error(Object.prototype.toString.call(err));
  }
};
