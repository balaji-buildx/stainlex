import { isWritablePythonName } from './python-identifier.constant.js';
import { pythonImports } from './python-imports.constant.js';

/** The local a multipart body's method holds its extracted files in, beside a field `files`. */
export const extractedFilesVariable = 'extracted_files';

/**
 * The names a generated resource module already binds, which a method, resource or parameter of that
 * spelling would clash with (task 476-S): the imported helpers its bodies call (`maybe_transform`,
 * `make_request_options`, `path_template`, `to_raw_response_wrapper` and its siblings), the ones its
 * class bodies evaluate eagerly, in class scope even under `from __future__ import annotations`
 * (`not_given` and `omit` as defaults; `cached_property`, `required_args` and `overload` as
 * decorators), and a multipart method's `extracted_files` local. A parameter of such a name shadows
 * the helper inside the body that calls it; a method of such a name is a class attribute that those
 * defaults and decorators, later in the same class body, resolve to instead of the helper.
 *
 * @remarks
 * Read from `pythonImports`, the one list the writer's templates import from, so it follows the
 * writer: every runtime name written as a snake_case identifier (a class or constant could not equal
 * a snake_case name), plus the library names `cast` and `overload`. The library names the `types/`
 * and `pagination.py` modules alone bind (`datetime`, `override`) are not in it. It is
 * over-inclusive, the safe side: `httpx` is left out only because it is read in a lazy annotation.
 */
export const bodyBoundNames: readonly string[] = [
  ...[
    ...Object.values(pythonImports).filter(({ isPackageModule }) => isPackageModule),
    pythonImports.cast,
    pythonImports.overload,
  ]
    .map(({ name }) => name)
    .filter(isWritablePythonName),
  extractedFilesVariable,
];
