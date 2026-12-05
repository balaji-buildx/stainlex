import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type IStreamingHandlerModel, StreamingAction, StreamingMatch } from '@stainlex/sdk-model';
import { type IOutputFile, RuntimeAdmissionClause } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { RuntimeFilesService } from '../services/runtime-files.service.js';
import { RuntimeTemplateService } from '../services/runtime-template.service.js';
import { StreamingHandlerRenderService } from '../services/streaming-handler-render.service.js';
import { pythonRuntimeProvenance } from './python-runtime-provenance.constant.js';

const runtimeDirectory = fileURLToPath(new URL('../../runtime/', import.meta.url));

/** The runtime folders the writer ships from: the core, the templates and the conditional files (JSON Lines, OAuth). */
const runtimeFolders = ['src', 'templates', 'conditional', 'oauth'];

/** The SDK's test-suite templates, shipped under `tests/` rather than the package folder (task 421). */
const testsPrefix = 'tests/';

/** The runtime folder the test-suite templates are read from. */
const testsFolder = 'sdk-tests';

/** The SDK model's default `on_event` list: one fallthrough `yield`. */
const defaultHandlers: readonly IStreamingHandlerModel[] = [
  {
    match: StreamingMatch.fallthrough,
    eventTypes: [],
    dataStartsWith: null,
    action: StreamingAction.yield,
    errorProperty: null,
  },
];

/** The package folder the spec reads the runtime into. */
const packageRoot = 'src/acme/';

/** One part of a citation: `<key> <path>:<lines>@<sha7>`, with A, I or O as the key. */
const citationPartPattern = /^[AIO] [\w./]+:\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*@[0-9a-f]{7}/;

/** What would carry stainlex provenance into a customer's SDK (ON-53). */
const provenanceText = /stainlex|b90fe1f|40155da|12b6674|provenance/i;

describe('the Python runtime provenance manifest (review focus 5, M5 task 405)', () => {
  let shippedFiles: IOutputFile[];
  let shippedPaths: string[];

  beforeAll(async () => {
    const runtimeFilesService = new RuntimeFilesService();
    const templates = await runtimeFilesService.readTemplateFiles('acme', 'Acme');
    // Every runtime file the writer can ship, filled as it ships: the core, the templates (the
    // JSON Lines and request security blocks kept), and the JSON Lines decoder.
    shippedFiles = [
      ...(await runtimeFilesService.readRuntimeFiles('acme', 'ACME')),
      ...templates.bannered,
      ...new RuntimeTemplateService(new StreamingHandlerRenderService()).fillTemplates(
        [...templates.slotted, ...(await runtimeFilesService.readJsonLinesFiles('acme'))],
        defaultHandlers,
        true,
        true,
      ),
      ...(await runtimeFilesService.readOAuthFiles('acme', 'Acme')),
      ...(await runtimeFilesService.readTestFiles('acme', 'Acme', 'ACME')),
    ];
    shippedPaths = shippedFiles
      .map(({ path }) => (path.startsWith(packageRoot) ? path.slice(packageRoot.length) : path))
      .sort();
  });

  it('has an entry for every runtime file the writer ships, and none for a file it does not', () => {
    expect(pythonRuntimeProvenance.map(({ path }) => path).sort()).toEqual(shippedPaths);
  });

  it('names only files that exist in the runtime folder', () => {
    const missing = pythonRuntimeProvenance.filter(({ path }) =>
      path.startsWith(testsPrefix)
        ? !existsSync(join(runtimeDirectory, testsFolder, path.slice(testsPrefix.length)))
        : !runtimeFolders.some((folder) => existsSync(join(runtimeDirectory, folder, path))),
    );

    expect(missing).toEqual([]);
  });

  it('has one entry per file', () => {
    const paths = pythonRuntimeProvenance.map(({ path }) => path);

    expect(new Set(paths).size).toBe(paths.length);
  });

  it('cites each file by a reference path, lines and pinned SHA, in every `;`-separated part', () => {
    const uncited = pythonRuntimeProvenance.filter(({ citation }) =>
      citation.split('; ').some((part) => !citationPartPattern.test(part)),
    );

    expect(uncited).toEqual([]);
  });

  it('admits each file under clause (a) by two distinct SDKs, or names the contract', () => {
    const singleSourced = pythonRuntimeProvenance.filter(
      ({ citation, clause }) =>
        clause === RuntimeAdmissionClause.a &&
        new Set(citation.split('; ').map((part) => part.charAt(0))).size < 2,
    );

    expect(singleSourced).toEqual([]);
  });

  it('ships no stainlex provenance: the evidence stays in this manifest', () => {
    const marked = shippedFiles.filter(({ content }) => provenanceText.test(content));

    expect(marked.map(({ path }) => path)).toEqual([]);
  });
});
