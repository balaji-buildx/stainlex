/**
 * Where a method an `api.md` entry shows is reached and written: the path to the object that owns
 * it on the client, and the file that holds it.
 */
export interface IApiMdMethodOwner {
  /** The client path to the method's owner, e.g. `client.messages.batches`; `client` for a client method. */
  clientPath: string;
  /** The file the method is written in, relative to the SDK's root. */
  filePath: string;
}
