/**
 * `tools/seeds/python-environment.json`, which the conformance driver reads at run time: the uv
 * variables that pin an install to the seeded interpreters. The seed tools read the same file
 * (`tools/lib/python-environment.mjs`), so the values have one source; a target may import nothing
 * outside its package, so the driver reads the file instead of importing the tools' resolver.
 */
export interface IPythonEnvironmentFile {
  /** Variables whose value is a path relative to the repository root, such as `UV_PYTHON_INSTALL_DIR`. */
  repositoryPaths: Readonly<Record<string, string>>;
  /** Variables taken as they are, such as `UV_PYTHON_PREFERENCE`. */
  values: Readonly<Record<string, string>>;
}
