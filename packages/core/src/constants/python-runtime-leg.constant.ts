import { defaultPythonRuntimeLeg, type IPythonRuntimeLeg } from '@stainlex/target-python';

import { PythonRuntimeLegInvalidException } from '../exceptions/python-runtime-leg-invalid.exception.js';

/** The variable that names the Python the conformance driver's venv is created on (proposed name). */
export const pythonVersionVariable = 'STAINLEX_PYTHON_VERSION';

/** The variable that names the Pydantic major installed beside the SDK (proposed name). */
export const pydanticMajorVariable = 'STAINLEX_PYDANTIC_MAJOR';

/** A Python version uv can find among the seeded interpreters: `3.9`, `3.14` or `3.9.25`. */
const pythonVersionPattern = /^\d+\.\d+(?:\.\d+)?$/u;

/** Each value `STAINLEX_PYDANTIC_MAJOR` may hold, with the major it names. */
const pydanticMajors: ReadonlyMap<string, IPythonRuntimeLeg['pydanticMajor']> = new Map([
  ['1', 1],
  ['2', 2],
]);

/**
 * Reads the Python runtime leg from stainlex's environment (M5 task 426): `pnpm check:matrix` sets
 * both variables for each Python cell, and the conformance driver's prepare commands follow them.
 *
 * @param environment - stainlex's environment, from `EnvService`.
 * @returns the leg; each variable that is unset or empty takes {@link defaultPythonRuntimeLeg}'s
 *   value, 3.14 or Pydantic v2.
 * @throws PythonRuntimeLegInvalidException when a variable that is set holds anything else than a
 *   version (`3.9`) or a major (`1` or `2`).
 */
export function resolvePythonRuntimeLeg(environment: NodeJS.ProcessEnv): IPythonRuntimeLeg {
  const pythonVersion = environment[pythonVersionVariable] ?? '';
  const pydanticMajor = environment[pydanticMajorVariable] ?? '';
  if (pythonVersion !== '' && !pythonVersionPattern.test(pythonVersion)) {
    throw new PythonRuntimeLegInvalidException(
      pythonVersionVariable,
      pythonVersion,
      'a Python version such as 3.9',
    );
  }
  const major =
    pydanticMajor === ''
      ? defaultPythonRuntimeLeg.pydanticMajor
      : pydanticMajors.get(pydanticMajor);
  if (major === undefined) {
    throw new PythonRuntimeLegInvalidException(pydanticMajorVariable, pydanticMajor, '1 or 2');
  }
  return {
    pythonVersion: pythonVersion === '' ? defaultPythonRuntimeLeg.pythonVersion : pythonVersion,
    pydanticMajor: major,
  };
}
