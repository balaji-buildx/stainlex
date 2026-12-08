/**
 * The Python pieces a spec outside this target needs to build a Python SDK model: the test Python module and the
 * fixture model builders. Artefacts specs reach the Python target only through this test support file, as the
 * file-placement harness requires (`tools/check-file-placement.mjs`).
 */
export { createTestPythonModule } from '../services/python-fixture.spec-support.js';
export { buildConformanceFixtureModel, buildFixtureModel } from '../../test/fixture-model.js';
