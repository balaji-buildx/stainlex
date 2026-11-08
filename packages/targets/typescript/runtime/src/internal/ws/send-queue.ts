/** The default limit on the bytes a connection holds while it is not open: 1 MiB. */
export const DEFAULT_MAX_QUEUE_SIZE = 1_048_576;

/** One queued message: the event as given, its JSON, and the JSON's size in UTF-8 bytes. */
type SendQueueEntry<Event> = { event: Event; data: string; byteLength: number };

/**
 * The messages sent while a connection is connecting or reconnecting, held in memory until a socket
 * opens. Each message is serialised to JSON when it is queued, and counted in UTF-8 bytes against the
 * limit.
 */
export class SendQueue<Event> {
  private entries: Array<SendQueueEntry<Event>> = [];
  private byteLength = 0;
  private readonly encoder = new TextEncoder();

  /**
   * @param maxBytes - the most UTF-8 bytes the queue holds.
   */
  constructor(private readonly maxBytes: number = DEFAULT_MAX_QUEUE_SIZE) {}

  /**
   * Queues `event`, unless it would take the queue past its limit. A message is always accepted into
   * an empty queue, however large, so one oversized message still gets sent.
   *
   * @returns whether the message was queued.
   */
  enqueue(event: Event): boolean {
    const data = JSON.stringify(event);
    const byteLength = this.encoder.encode(data).byteLength;
    if (this.entries.length > 0 && this.byteLength + byteLength > this.maxBytes) {
      return false;
    }
    this.entries.push({ event, data, byteLength });
    this.byteLength += byteLength;
    return true;
  }

  /**
   * Sends every queued message in order through `send` and empties the queue. When `send` throws, the
   * message it failed on and those after it go back to the front of the queue, and the error is
   * rethrown for the caller to report.
   */
  flush(send: (data: string) => void): void {
    const pending = this.entries;
    this.clear();
    pending.forEach((entry, index) => {
      try {
        send(entry.data);
      } catch (err) {
        this.entries = [...pending.slice(index), ...this.entries];
        this.byteLength = this.entries.reduce((total, kept) => total + kept.byteLength, 0);
        throw err;
      }
    });
  }

  /**
   * Empties the queue without sending.
   *
   * @returns the events that were never sent, in the order they were queued.
   */
  drain(): Event[] {
    const unsent = this.entries.map((entry) => entry.event);
    this.clear();
    return unsent;
  }

  private clear(): void {
    this.entries = [];
    this.byteLength = 0;
  }
}
