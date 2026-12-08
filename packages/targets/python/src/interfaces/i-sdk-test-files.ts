import type { IOutputFile } from '@stainlex/writer-kit';

/**
 * The SDK's own test suite (`PythonTestFileService`, M5a task 421), split by whether a file carries
 * the generated-file banner.
 */
export interface ISdkTestFiles {
  /** `tests/__init__.py`, `tests/conftest.py` and `tests/api_resources/**`, as in I (`tests/conftest.py:1@12b6674`). */
  bannered: readonly IOutputFile[];
  /** `tests/utils.py` and `tests/test_client.py`, which carry none (`I tests/utils.py:1@12b6674`). */
  bannerless: readonly IOutputFile[];
}
