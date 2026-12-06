/**
 * The Go pieces a spec outside this target needs to build a Go SDK model: the Go module, the surfaces
 * and the `client-core` model builder. Artefacts specs reach the Go target only through this test
 * support file, as the file-placement harness requires (`tools/check-file-placement.mjs`).
 */
export { GoSurface } from '../enums/go-surface.enum.js';
export { createGoModule } from '../go.module.js';
export { buildClientCoreModel } from '../../test/fixture-model.js';
