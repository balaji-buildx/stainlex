import type { TestValueDeriverService } from '@stainlex/writer-kit';

import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoScalarTestValueTypeReader } from '../services/go-scalar.test-value-type-reader.js';
import type { GoSourceRenderer } from '../services/go-source-renderer.service.js';
import type { GoTestCallService } from '../services/go-test-call.service.js';

/** What `GoTestFileService` writes the generated tests with (M5b task 466). */
export interface IGoTestFileParts {
  /** Names the tests, their files and the client's options. */
  goNamingService: GoNamingService;
  /** Writes each test's call. */
  goTestCallService: GoTestCallService;
  /** Derives each endpoint test's values from the types (writer-kit, F35). */
  testValueDeriverService: TestValueDeriverService;
  /** Reads the scalar positions the deriver is given values for. */
  goScalarTestValueTypeReader: GoScalarTestValueTypeReader;
  /** Lays out each test file as gofmt does. */
  goSourceRenderer: GoSourceRenderer;
}
