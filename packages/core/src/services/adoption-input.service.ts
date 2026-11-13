import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

import type { IJsonObject } from '@stainlex/config';
import { FailOnThreshold } from '@stainlex/diagnostics';
import type { IAdoptionInputCandidate } from '@stainlex/migrate';
import type { ISpecDocument } from '@stainlex/openapi';

import type { IAdoptRequest } from '../interfaces/i-adopt-request.js';
import type { IAdoptionInputParts } from '../interfaces/i-adoption-input-parts.js';
import type { IAdoptionInputs } from '../interfaces/i-adoption-inputs.js';
import type { IBuildLoaded } from '../interfaces/i-build-loaded.js';

/** The one code a reasoned `diagnostics.ignored` entry may suppress in `adopt` (repo adoption §3). */
const unpinnedCode = 'Adoption/InputsUnpinned';

/**
 * Measures `adopt`'s candidate spec and config for the input-pinning ladder (F46, M7 design §3.3
 * step 2): loads them through the build's own stages up to the SDK model, writing nothing, and
 * returns the evidence the ladder compares with the repository.
 *
 * @remarks
 * - Hashes are over the raw bytes as read (`config_hash` and `openapi_spec_hash` are MD5s of the raw
 *   files, reference SDKs v1 §3); the SHA-256 and blob id of the spec are taken only for a
 *   single-file spec.
 * - The endpoint count is the SDK model's `configuredEndpointCount`, the number `build` writes as
 *   `configured_endpoints`.
 * - The exported transformed spec is compared with stainlex's transformed document as parsed data,
 *   so key order and formatting do not count. A path that does not exist counts as absent (rung 5
 *   applies "where present"); a file that is not YAML or JSON raises `YamlSyntaxException`.
 * - The run's own findings are the build's and `lint`'s to report, not adopt's. Only the config's
 *   reasoned rules for `Adoption/InputsUnpinned` are kept, so a bare `true` never confirms inputs.
 */
export class AdoptionInputService {
  /**
   * @param parts - the build, the hash service, the YAML parser and the blob-id service.
   */
  constructor(private readonly parts: IAdoptionInputParts) {}

  /**
   * Measures the candidate.
   *
   * @param request - the candidate's sources and the exported transformed spec's path.
   * @returns the candidate, or `null` when no sources were given or the config or spec did not load,
   *   and the reasoned suppression rules.
   * @throws DomainException for a deliberate failure, such as a missing spec.
   */
  async measureCandidate(request: IAdoptRequest): Promise<IAdoptionInputs> {
    if (request.candidateSources === null) {
      return { candidate: null, suppressionRules: [] };
    }
    const { loaded, model, suppressionRules } = await this.parts.buildService.inspectModel({
      ...request.candidateSources,
      failOn: FailOnThreshold.never,
      isTestStepSkipped: false,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
    });
    const reasonedRules = suppressionRules.filter(
      ({ code, reason }) => code === unpinnedCode && reason !== null,
    );
    const spec = loaded?.spec ?? null;
    if (spec === null || loaded === null) {
      return { candidate: null, suppressionRules: reasonedRules };
    }
    const candidate = await this.toCandidate(
      loaded,
      spec,
      model?.configuredEndpointCount ?? null,
      request.transformedSpecPath,
    );
    return { candidate, suppressionRules: reasonedRules };
  }

  /**
   * Measures a loaded config and spec.
   *
   * @param loaded - what the run loaded.
   * @param spec - the loaded spec.
   * @param configuredEndpointCount - the SDK model's count, or `null` when it was not built.
   * @param transformedSpecPath - the exported transformed spec, or `null`.
   * @returns the candidate.
   */
  private async toCandidate(
    loaded: IBuildLoaded,
    spec: ISpecDocument,
    configuredEndpointCount: number | null,
    transformedSpecPath: string | null,
  ): Promise<IAdoptionInputCandidate> {
    const { inputHashService } = this.parts.openapiModule;
    const { gitPathHistoryService } = this.parts;
    const configBytes = loaded.configDocument.rawBytes;
    const [onlySpecFile] = spec.sourceFiles;
    const singleSpec = spec.sourceFiles.length === 1 ? (onlySpecFile ?? null) : null;
    return {
      configMd5: inputHashService.md5Hex(configBytes),
      specMd5: inputHashService.hashSpecSources(spec.sourceFiles),
      specSha256: singleSpec === null ? null : inputHashService.sha256Hex(singleSpec.rawBytes),
      configBlobId: gitPathHistoryService.computeBlobId(configBytes),
      specBlobId:
        singleSpec === null ? null : gitPathHistoryService.computeBlobId(singleSpec.rawBytes),
      configuredEndpointCount,
      transformedSpecMatch: await this.compareTransformedSpec(
        transformedSpecPath,
        spec.bundledDocument,
      ),
    };
  }

  /**
   * Compares the exported transformed spec with stainlex's, as parsed data.
   *
   * @param path - the exported file, or `null` when none was given.
   * @param transformed - stainlex's spec after `openapi.transforms`.
   * @returns whether they are equal; `null` when no file is present.
   * @throws YamlSyntaxException when the file is not one well-formed YAML or JSON document.
   */
  private async compareTransformedSpec(
    path: string | null,
    transformed: IJsonObject,
  ): Promise<boolean | null> {
    if (path === null || !existsSync(path)) {
      return null;
    }
    const exported = this.parts.yamlSourceService.parse(path, await readFile(path));
    return isDeepStrictEqual(exported.data, transformed);
  }
}
