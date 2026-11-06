/**
 * The neutral kind of an error a call ends in. A target's class name is shape and is never compared
 * (F20 policy rule 5).
 */
export enum ErrorKind {
  /** The connection failed, other than by a time limit. */
  connection = 'connection',
  /** A time limit ran out. */
  timeout = 'timeout',
  /** The caller aborted the call. */
  abort = 'abort',
  /** The server answered with an error status. */
  status = 'status',
  /** The client refused before any request, for example in its constructor. */
  client = 'client',
}
