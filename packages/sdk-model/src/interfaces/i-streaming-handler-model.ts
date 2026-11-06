import type { StreamingAction } from '../enums/streaming-action.enum.js';
import type { StreamingMatch } from '../enums/streaming-match.enum.js';

/**
 * One `streaming.on_event` handler (F14 contracts 2 and 3): what it matches and what it does.
 * Handlers are tried in declared order and the first match wins.
 */
export interface IStreamingHandlerModel {
  /** What it matches: its `kind`, or the kind its keys imply. */
  match: StreamingMatch;
  /**
   * The event names an `event` handler matches, in the order written: `event_type` as one string or
   * a list; `null` stands for an event with no `event:` line. Empty for any other handler.
   */
  eventTypes: ReadonlyArray<string | null>;
  /** The data prefix a `data` handler matches, from `data_starts_with`; `null` otherwise. */
  dataStartsWith: string | null;
  /** What it does on a match: its `handle`. */
  action: StreamingAction;
  /** The property that carries an error (`error_property`), or `null`. */
  errorProperty: string | null;
}
