/** Where a left-to-right scan of Python type text stands: inside which brackets and which string. */
export interface IPythonTextScanState {
  /** How many brackets are open. */
  depth: number;
  /** The quote that opened the string being scanned; empty outside a string. */
  openQuote: string;
  /** Whether the next character is escaped by a backslash in a string. */
  isEscaped: boolean;
}
