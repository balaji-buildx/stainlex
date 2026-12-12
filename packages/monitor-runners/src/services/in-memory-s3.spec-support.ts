import type { IS3ObjectClient } from '../interfaces/i-s3-object-client.js';

/**
 * An in-memory bucket for specs: the fake of `IS3ObjectClient`, so no spec makes an AWS call.
 *
 * @remarks
 * Objects are keyed `<bucket>/<key>`. Set `failure` to make every call reject with it, as an `AccessDenied` does.
 */
export class InMemoryS3ObjectClient implements IS3ObjectClient {
  /** The stored text by `<bucket>/<key>`. */
  readonly objects = new Map<string, string>();

  /** When set, every call rejects with it. */
  failure: Error | null = null;

  /** @inheritdoc */
  getObject(bucket: string, key: string): Promise<string | null> {
    return this.run(() => this.objects.get(`${bucket}/${key}`) ?? null);
  }

  /** @inheritdoc */
  putObject(bucket: string, key: string, body: string, _contentType: string): Promise<void> {
    return this.run(() => {
      this.objects.set(`${bucket}/${key}`, body);
    });
  }

  /** @inheritdoc */
  listKeys(bucket: string, prefix: string): Promise<string[]> {
    return this.run(() =>
      [...this.objects.keys()]
        .filter((stored) => stored.startsWith(`${bucket}/${prefix}`))
        .map((stored) => stored.slice(bucket.length + 1)),
    );
  }

  /** @inheritdoc */
  deleteObject(bucket: string, key: string): Promise<void> {
    return this.run(() => {
      this.objects.delete(`${bucket}/${key}`);
    });
  }

  private run<T>(action: () => T): Promise<T> {
    return this.failure === null ? Promise.resolve(action()) : Promise.reject(this.failure);
  }
}
