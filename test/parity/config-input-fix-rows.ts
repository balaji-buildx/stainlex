import type { IConfigInputFixRow } from './interfaces/i-config-input-fix-row.js';

/**
 * The config-input rules that match rows on a real-config pin (task 640), as fix rows. A fix round that
 * clears one removes its entry here; the spec holds each rule to exactly its recorded rows, so a
 * row that appears or goes is never silent.
 *
 * Empty since H5 (2026-12-06): its one entry, `api-md-name-without-component` on hypeman-ts
 * (`InstanceLogsResponse`, the event type of the streaming `instances.logs`), is cleared by the
 * TypeScript writer streaming a `text/event-stream` response with no `streaming` block, as hypeman-ts
 * does (`src/resources/instances/instances.ts:128-139,790`, `api.md:48,58@22f83f9d`).
 */
export const configInputFixRows: readonly IConfigInputFixRow[] = [];
