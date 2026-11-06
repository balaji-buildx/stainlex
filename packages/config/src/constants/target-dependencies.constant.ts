/**
 * The targets each target is built on, keyed by target name (F20): `terraform` and `cli` wrap the Go
 * SDK, and `sql` reads the Python SDK. A target listed here needs every target it names to be
 * enabled, that is listed without `skip: true`.
 */
export const targetDependencies: ReadonlyMap<string, readonly string[]> = new Map([
  ['terraform', ['go']],
  ['cli', ['go']],
  ['sql', ['python']],
]);
