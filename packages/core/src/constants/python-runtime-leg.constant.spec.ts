import { defaultPythonRuntimeLeg } from '@stainlex/target-python';
import { describe, expect, it } from 'vitest';

import { PythonRuntimeLegInvalidException } from '../exceptions/python-runtime-leg-invalid.exception.js';
import {
  pydanticMajorVariable,
  pythonVersionVariable,
  resolvePythonRuntimeLeg,
} from './python-runtime-leg.constant.js';

describe('resolvePythonRuntimeLeg (M5 task 426)', () => {
  it('names the leg variables STAINLEX_PYTHON_VERSION and STAINLEX_PYDANTIC_MAJOR', () => {
    expect([pythonVersionVariable, pydanticMajorVariable]).toEqual([
      'STAINLEX_PYTHON_VERSION',
      'STAINLEX_PYDANTIC_MAJOR',
    ]);
  });

  it('is the default leg, 3.14 with Pydantic v2, when neither variable is set or both are empty', () => {
    expect(resolvePythonRuntimeLeg({})).toEqual(defaultPythonRuntimeLeg);
    expect(
      resolvePythonRuntimeLeg({ STAINLEX_PYTHON_VERSION: '', STAINLEX_PYDANTIC_MAJOR: '' }),
    ).toEqual({ pythonVersion: '3.14', pydanticMajor: 2 });
  });

  it.each([
    [{ STAINLEX_PYTHON_VERSION: '3.9', STAINLEX_PYDANTIC_MAJOR: '1' }, '3.9', 1],
    [{ STAINLEX_PYTHON_VERSION: '3.9', STAINLEX_PYDANTIC_MAJOR: '2' }, '3.9', 2],
    [{ STAINLEX_PYTHON_VERSION: '3.9' }, '3.9', 2],
    [{ STAINLEX_PYDANTIC_MAJOR: '1' }, '3.14', 1],
  ] as const)('reads %j as Python %s with Pydantic v%i', (environment, pythonVersion, major) => {
    expect(resolvePythonRuntimeLeg(environment)).toEqual({ pythonVersion, pydanticMajor: major });
  });

  it.each(['3', 'v2', '2.0', ' 1'])(
    'refuses a Pydantic major of %j rather than falling back to v2',
    (value) => {
      expect(() => resolvePythonRuntimeLeg({ STAINLEX_PYDANTIC_MAJOR: value })).toThrow(
        new PythonRuntimeLegInvalidException(pydanticMajorVariable, value, '1 or 2'),
      );
    },
  );

  it.each(['3', '3.x', 'python3.9', ' 3.9'])(
    'refuses a Python version of %j rather than handing it to uv',
    (value) => {
      expect(() => resolvePythonRuntimeLeg({ STAINLEX_PYTHON_VERSION: value })).toThrow(
        PythonRuntimeLegInvalidException,
      );
    },
  );

  it('is invalid usage, exit 2, naming the variable, its value and what it accepts', () => {
    const exception = new PythonRuntimeLegInvalidException(
      'STAINLEX_PYDANTIC_MAJOR',
      '3',
      '1 or 2',
    );

    expect(exception.code).toBe('pythonRuntimeLegInvalid');
    expect(exception.exitCode).toBe(2);
    expect(exception.message).toBe(
      "STAINLEX_PYDANTIC_MAJOR is '3', but the Python runtime leg accepts 1 or 2.",
    );
  });
});
