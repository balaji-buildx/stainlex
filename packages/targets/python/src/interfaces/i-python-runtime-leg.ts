/**
 * One leg of the Python runtime matrix (M5 task 426): the Python the conformance driver's venv is
 * created on, and the Pydantic major installed into it beside the SDK.
 */
export interface IPythonRuntimeLeg {
  /** The Python version uv creates the venv on, such as `3.9` or `3.14`; a seeded interpreter. */
  pythonVersion: string;
  /**
   * The Pydantic major the SDK is installed with: `1` or `2`. The SDK's `pyproject.toml` accepts
   * both (`pydantic>=1.9.0, <3`, `O pyproject.toml@b90fe1f`), so the leg names which one.
   */
  pydanticMajor: 1 | 2;
}
