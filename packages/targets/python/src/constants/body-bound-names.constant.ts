import { isWritablePythonName } from './python-identifier.constant.js';
import { pythonImports } from './python-imports.constant.js';

/**
 * The module-level names a generated resource module binds and its generated bodies call: the
 * method bodies' `maybe_transform`, `make_request_options`, `path_template`, `cast` and the rest,
 * and the wrapper classes' `__init__` bodies' `to_raw_response_wrapper` and its siblings. A
 * parameter of such a name would shadow the helper inside the body that calls it (task 476-S).
 *
 * @remarks
 * Read from `pythonImports`, the one list the writer's templates import from, so it follows the
 * writer: every runtime name written as a snake_case identifier (a class or constant could not equal
 * a snake_case parameter), plus `cast`, the one library name a body calls. The library names the
 * `types/` and `pagination.py` modules alone bind (`datetime`, `override`) are not in it.
 */
export const bodyBoundNames: readonly string[] = [
  ...Object.values(pythonImports).filter(({ isPackageModule }) => isPackageModule),
  pythonImports.cast,
]
  .map(({ name }) => name)
  .filter(isWritablePythonName);
