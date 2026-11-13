import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IModelDefinition, ISdkModel } from '@stainlex/sdk-model';
import { type IOutputFile, ToolchainKind } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../../../core/src/index.js';
import {
  planPythonSeed,
  PYTHON_VERSION,
  renderInstallRequirements,
  requirePythonWheelhouse,
} from '../../../../../tools/seed-python-wheelhouse.mjs';
import { buildConformanceFixtureModel } from '../../test/fixture-model.js';
import {
  createTestTypesServices,
  formatTypeModule,
  withPythonPackage,
} from './python-fixture.spec-support.js';
import { RuntimeFilesService } from './runtime-files.service.js';

const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/** A venv's Python, by platform. */
const venvPython = process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python';

/** Creating two venvs and installing the pinned wheels offline outlasts the unit default. */
const installTimeoutMs = 240_000;

/**
 * Test-only stand-ins for the two runtime names the `types/` modules import that the skeleton
 * runtime does not ship yet: `PropertyInfo` (`_utils`) and `SequenceNotStr` (`_types`), both task
 * 405's. Written only when the runtime lacks them, so the spec keeps working once 405 lands.
 */
const runtimeStandIns: ReadonlyArray<[string, string, string]> = [
  [
    '_utils/__init__.py',
    'PropertyInfo',
    'class PropertyInfo:\n    def __init__(self, *, alias=None, format=None, discriminator=None):\n        self.alias = alias\n',
  ],
  ['_types.py', 'SequenceNotStr', '\nfrom typing import Sequence as SequenceNotStr\n'],
];

const uv = new ToolchainService(new EnvService()).resolve(ToolchainKind.uv);
const { modelFileService, paramsFileService, pythonLayoutService, typesIndexService } =
  createTestTypesServices();

/**
 * Writes files under a directory.
 *
 * @param directory - the directory.
 * @param files - the files, by their paths from `directory`.
 */
function writeFiles(directory: string, files: readonly IOutputFile[]): void {
  for (const file of files) {
    mkdirSync(dirname(join(directory, file.path)), { recursive: true });
    writeFileSync(join(directory, file.path), file.content);
  }
}

/**
 * Writes one fixture's `types/` package beside the skeleton runtime, formatted as the writer
 * formats it.
 *
 * @param fixtureModel - the fixture's SDK model, with its package name set.
 * @param extraModels - models written beside the fixture's own, such as an aliased variant.
 * @returns the files, from the SDK root.
 */
async function writeTypesPackage(
  fixtureModel: ISdkModel,
  extraModels: readonly IModelDefinition[],
): Promise<IOutputFile[]> {
  const model = { ...fixtureModel, models: [...fixtureModel.models, ...extraModels] };
  const packageName = pythonLayoutService.requirePackageName(model);
  const resources = pythonLayoutService.listWrittenResources(model).map((location) => ({
    ...location,
    resource: {
      ...location.resource,
      methods: location.resource.methods.filter(({ name }) => name !== 'issue'),
    },
  }));
  const modules = [
    ...modelFileService.buildModelModules(model),
    ...paramsFileService.buildParamsModules(resources, modelFileService.listModelsByName(model)),
  ];
  const typeFiles = await Promise.all(
    modules.map(async (module) => ({
      path: pythonLayoutService.toModuleFilePath(model, module.modulePath),
      content: await formatTypeModule(module),
    })),
  );
  const runtimeFiles = await new RuntimeFilesService().readRuntimeFiles(packageName);
  const standIns = runtimeStandIns.flatMap(([path, name, addition]) => {
    const filePath = `src/${packageName}/${path}`;
    const existing = runtimeFiles.find((file) => file.path === filePath);
    return existing?.content.includes(name) === true
      ? []
      : [{ path: filePath, content: `${existing?.content ?? ''}${addition}` }];
  });
  return [
    ...runtimeFiles.filter(({ path }) => standIns.every((standIn) => standIn.path !== path)),
    ...standIns,
    { path: `src/${packageName}/__init__.py`, content: '' },
    ...typeFiles,
    ...typesIndexService.buildIndexFiles(model, modules),
  ];
}

/**
 * Creates a venv on the wheelhouse's Python and installs the pinned wheels for one Pydantic major,
 * offline, as the M4 Python e2e does.
 *
 * @param root - the scratch directory.
 * @param pydanticMajor - 1 or 2.
 * @returns the venv's Python.
 */
function installPython(root: string, pydanticMajor: 1 | 2): string {
  const environment = join(root, `venv-pydantic-${pydanticMajor}`);
  const requirements = join(root, `requirements-${pydanticMajor}.txt`);
  writeFileSync(requirements, renderInstallRequirements(repositoryRoot, pydanticMajor));
  const { installFlags } = planPythonSeed(repositoryRoot, root);
  execFileSync(
    uv,
    ['venv', '--offline', '--no-python-downloads', '--python', PYTHON_VERSION, environment],
    { stdio: 'pipe' },
  );
  const python = join(environment, venvPython);
  execFileSync(uv, ['pip', 'install', ...installFlags, '--python', python, '-r', requirements], {
    stdio: 'pipe',
  });
  return python;
}

/**
 * What the check imports and runs: every fixture's `types` package, a model read by its wire
 * names (an aliased field among them), and a params `TypedDict` built.
 */
const checkScript = [
  'import sys',
  'sys.path.insert(0, "src")',
  'import serialisation.types, pagination.types, streaming.types',
  'from serialisation.types import Item, AliasedItem, ItemListParams, ItemTraceParams',
  'from streaming.types import MessageCreateParams',
  'validate = getattr(Item, "model_validate", None) or Item.parse_obj',
  'item = validate({"id": "i", "name": "n", "status": "active"})',
  'assert (item.id, item.status) == ("i", "active"), item',
  'aliased = (getattr(AliasedItem, "model_validate", None) or AliasedItem.parse_obj)({"itemId": "a"})',
  'assert aliased.item_id == "a", aliased',
  'assert ItemListParams(ids=["a"], cursor=None) == {"ids": ["a"], "cursor": None}',
  'assert ItemTraceParams(x_trace_id="t") == {"x_trace_id": "t"}',
  'assert len(MessageCreateParams.__args__) == 2',
  'print("types ok")',
].join('\n');

describe('the written types/ modules, imported offline under both Pydantic majors (M5a task 409)', () => {
  let root: string;
  let pythons: Map<1 | 2, string>;

  beforeAll(async () => {
    requirePythonWheelhouse(repositoryRoot);
    const [serialisation, pagination, streaming] = await Promise.all([
      buildConformanceFixtureModel('serialisation'),
      buildConformanceFixtureModel('pagination'),
      buildConformanceFixtureModel('streaming'),
    ]);
    const [item] = serialisation.models;
    const [id] = item?.properties ?? [];
    if (item === undefined || id === undefined) {
      throw new Error('serialisation declares Item with an id');
    }
    const aliasedItem = {
      ...item,
      name: 'AliasedItem',
      properties: [{ ...id, wireName: 'itemId' }],
    };
    root = mkdtempSync(join(tmpdir(), 'stainlex-python-types-'));
    writeFiles(join(root, 'sdk'), [
      ...(await writeTypesPackage(withPythonPackage(serialisation, 'serialisation'), [
        aliasedItem,
      ])),
      ...(await writeTypesPackage(withPythonPackage(pagination, 'pagination'), [])),
      ...(await writeTypesPackage(withPythonPackage(streaming, 'streaming'), [])),
    ]);
    pythons = new Map([
      [2, installPython(root, 2)],
      [1, installPython(root, 1)],
    ]);
  }, installTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each([2, 1] as const)(
    'imports every module and reads an aliased field under Pydantic v%i',
    (pydanticMajor) => {
      const output = execFileSync(pythons.get(pydanticMajor) ?? '', ['-I', '-c', checkScript], {
        cwd: join(root, 'sdk'),
        encoding: 'utf8',
        stdio: 'pipe',
      });

      expect(output).toContain('types ok');
    },
  );
});
