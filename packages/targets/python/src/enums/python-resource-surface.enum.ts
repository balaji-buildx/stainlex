/**
 * Which classes a resource module declares.
 */
export enum PythonResourceSurface {
  /**
   * The observed module: the sync class, its async twin and the four response wrappers
   * (`O resources/agency.py:20-164@b90fe1f`).
   */
  full = 'full',
  /**
   * The sync class and its async twin, without the response wrappers, for a runtime that has no
   * `_response` module yet (the interim build; see `PythonWriter`).
   */
  withoutResponseWrappers = 'withoutResponseWrappers',
}
