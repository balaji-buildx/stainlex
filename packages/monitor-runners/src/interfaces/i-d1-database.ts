import type { ID1Statement } from './i-d1-statement.js';

/**
 * The Worker's D1 binding (F48, M16 appendix §A.3, facts G8): only the member the adapters call.
 */
export interface ID1Database {
  /**
   * Prepares a statement.
   *
   * @param sql - the SQL, with `?NNN` placeholders.
   * @returns the prepared statement.
   */
  prepare(sql: string): ID1Statement;
}
