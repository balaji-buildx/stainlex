import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { d1Statements } from '../constants/d1-statements.constant.js';

/** The schema template the `init` command writes, read by path so no monitor spec imports this package. */
const schema = readFileSync(
  fileURLToPath(
    new URL('../../../monitor/templates/cloudflare-monitor-d1-schema.sql', import.meta.url),
  ),
  'utf8',
);

/** Reads the columns of each `CREATE TABLE` in the schema, by table name. */
const readSchemaColumns = (): Map<string, string[]> => {
  const tables = new Map<string, string[]>();
  for (const match of schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([^;]*?)\);/gu)) {
    const columns = (match[2] ?? '')
      .split('\n')
      .map((line) => /^\s*(\w+) /u.exec(line)?.[1])
      .filter((column): column is string => column !== undefined);
    tables.set(match[1] ?? '', columns);
  }
  return tables;
};

describe('the D1 schema template', () => {
  it('matches the D1 statements the store runs', () => {
    const tables = readSchemaColumns();
    expect([...tables.keys()].sort()).toEqual([
      '_stainlex_monitor_lease',
      '_stainlex_monitor_state',
    ]);
    expect(tables.get('_stainlex_monitor_state')).toEqual(['id', 'document', 'updatedAt']);
    expect(tables.get('_stainlex_monitor_lease')).toEqual(['id', 'holder', 'expiresAt']);

    expect(d1Statements.readState).toContain('FROM _stainlex_monitor_state');
    expect(d1Statements.writeState).toContain(
      'INTO _stainlex_monitor_state (id, document, updatedAt)',
    );
    expect(d1Statements.takeLease).toContain(
      'UPDATE _stainlex_monitor_lease SET holder = ?1, expiresAt = ?2',
    );
    expect(d1Statements.giveBackLease).toContain(
      'UPDATE _stainlex_monitor_lease SET expiresAt = 0',
    );
    expect(d1Statements.takeLease).toContain("id = 'run'");
  });

  it('declares id the primary key of both tables, which ON CONFLICT(id) needs', () => {
    expect(d1Statements.writeState).toContain('ON CONFLICT(id)');
    expect(schema).toMatch(/_stainlex_monitor_state \(\s*id TEXT PRIMARY KEY,/u);
    expect(schema).toMatch(/_stainlex_monitor_lease \(\s*id TEXT PRIMARY KEY,/u);
  });

  it('seeds the one lease row the lease statements update', () => {
    expect(schema).toMatch(
      /INSERT OR IGNORE INTO _stainlex_monitor_lease \(id, holder, expiresAt\) VALUES \('run', '', 0\);/u,
    );
  });
});
