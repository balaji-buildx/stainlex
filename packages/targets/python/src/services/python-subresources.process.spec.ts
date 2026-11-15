import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { requirePythonWheelhouse } from '../../../../../tools/seed-python-wheelhouse.mjs';
import { buildFixtureModel } from '../../test/fixture-model.js';
import {
  execFileText,
  installPython,
  installTimeoutMs,
  repositoryRoot,
  writeFiles,
} from '../../test/python-process.js';
import { createTestPythonModule } from './python-fixture.spec-support.js';

/** The writer's sub-resource fixture: A's non-standalone shape, I's standalone shape and I's models-only `ilgs.v1`. */
const subresourcesFixtureDirectory = fileURLToPath(
  new URL('../../../../../test/fixtures/target-python/subresources/', import.meta.url),
);

/** The written package's resource and type modules, as I lays them out (`I resources/`, `I types/@12b6674`). */
const expectedModules = [
  'resources/__init__.py',
  'resources/accounts/__init__.py',
  'resources/accounts/accounts.py',
  'resources/accounts/cards.py',
  'resources/classifications/__init__.py',
  'resources/classifications/classifications.py',
  'resources/classifications/universal.py',
  'types/__init__.py',
  'types/account.py',
  'types/accounts/__init__.py',
  'types/accounts/card.py',
  'types/accounts/card_create_params.py',
  'types/catalog/__init__.py',
  'types/catalog/v1/__init__.py',
  'types/catalog/v1/entry.py',
  'types/classifications/__init__.py',
  'types/classifications/universal/__init__.py',
  'types/classifications/universal/classification.py',
  'types/classifications/universal/universal_create_params.py',
];

/**
 * What the check runs against a real build, through an httpx transport that records every request:
 * each sub-resource is reached from its parent on the client, on both wrappers and on the async
 * client; a nested method sends its path and its params module's body; a standalone sub-resource's
 * response parses the models-only package's model it imports; and each nested `types/` package
 * re-exports its own modules.
 */
const checkScript = [
  'import sys, json',
  'sys.path.insert(0, "src")',
  'import httpx',
  'from acme import Acme, AsyncAcme',
  'from acme.resources.accounts import AccountsResource',
  'from acme.resources.accounts.cards import CardsResource, AsyncCardsResource',
  'from acme.types.accounts import Card, CardCreateParams',
  'from acme.types.classifications.universal import Classification, UniversalCreateParams',
  'from acme.types.catalog.v1 import Entry',
  'sent = []',
  'def answer(request):',
  '    sent.append(request)',
  '    if request.url.path == "/classifications/universal":',
  '        return httpx.Response(200, json={"score": 0.5, "entry": {"label": "l"}})',
  '    return httpx.Response(200, json={"id": "c1", "name": "n"})',
  'client = Acme(api_key="k", http_client=httpx.Client(transport=httpx.MockTransport(answer)))',
  'assert isinstance(client.accounts, AccountsResource)',
  'assert isinstance(client.accounts.cards, CardsResource)',
  'card = client.accounts.cards.create("a1", name="n")',
  'assert isinstance(card, Card) and card.id == "c1", card',
  'assert (sent[-1].method, sent[-1].url.path) == ("POST", "/accounts/a1/cards"), sent[-1]',
  'assert json.loads(sent[-1].content) == {"name": "n"}, sent[-1].content',
  'classification = client.classifications.universal.create(text="t")',
  'assert isinstance(classification, Classification), classification',
  'assert isinstance(classification.entry, Entry) and classification.entry.label == "l"',
  'raw = client.accounts.with_raw_response.cards.create("a1", name="n")',
  'assert raw.parse().id == "c1", raw',
  'with client.classifications.with_streaming_response.universal.create(text="t") as streamed:',
  '    assert streamed.parse().score == 0.5',
  'assert isinstance(AsyncAcme(api_key="k").accounts.cards, AsyncCardsResource)',
  'assert client.accounts.retrieve("a1").id == "c1"',
  'assert sent[-1].url.path == "/accounts/a1", sent[-1]',
  'print("subresources ok")',
].join('\n');

describe('sub-resources and the models they declare, written and run offline (M5a task 475)', () => {
  let root: string;
  let files: readonly IOutputFile[];
  let python: string;

  beforeAll(async () => {
    requirePythonWheelhouse(repositoryRoot);
    const model = await buildFixtureModel(subresourcesFixtureDirectory, ['python']);
    files = await createTestPythonModule().pythonWriter.write(model, {
      generatorVersion: '0.0.0-spec',
    });
    root = mkdtempSync(join(tmpdir(), 'stainlex-python-subresources-'));
    writeFiles(join(root, 'sdk'), files);
    python = await installPython(root, 2);
  }, installTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('writes a package per resource with sub-resources and per sub-resource types package, and none for the models-only resource', () => {
    const modules = files
      .map(({ path }) => path)
      .filter((path) => /^src\/acme\/(resources|types)\//.test(path))
      .map((path) => path.slice('src/acme/'.length))
      .sort();
    const testFiles = files.map(({ path }) => path).filter((path) => path.startsWith('tests/api_'));

    expect(modules).toEqual(expectedModules);
    expect(testFiles.sort()).toEqual([
      'tests/api_resources/__init__.py',
      'tests/api_resources/accounts/__init__.py',
      'tests/api_resources/accounts/test_cards.py',
      'tests/api_resources/classifications/__init__.py',
      'tests/api_resources/classifications/test_universal.py',
      'tests/api_resources/test_accounts.py',
    ]);
  });

  it('reaches each sub-resource from its parent and its sub-resource modules from their package, as I does', () => {
    const read = (path: string): string =>
      files.find((file) => file.path === `src/acme/${path}`)?.content ?? '';

    expect(read('resources/__init__.py')).toContain('from .classifications import (');
    expect(read('resources/classifications/__init__.py')).toContain(
      'from .classifications import (',
    );
    expect(read('resources/classifications/classifications.py')).toContain(
      '    @cached_property\n    def universal(self) -> UniversalResource:\n        return UniversalResource(self._client)\n',
    );
    expect(read('resources/classifications/classifications.py')).toContain(
      'return UniversalResourceWithRawResponse(self._classifications.universal)',
    );
    expect(read('resources/classifications/universal.py')).toContain(
      'from ...types.classifications.universal import universal_create_params\n',
    );
    expect(read('types/classifications/__init__.py')).toMatch(
      /\n\nfrom __future__ import annotations\n$/,
    );
    expect(read('types/classifications/universal/__init__.py')).toContain(
      'from .universal_create_params import UniversalCreateParams as UniversalCreateParams',
    );
    expect(read('types/__init__.py')).not.toContain('Classification');
    expect(read('_client.py')).toContain(
      'from .resources.classifications.classifications import ClassificationsResource, AsyncClassificationsResource',
    );
    expect(read('_client.py')).not.toContain('catalog');
  });

  it('imports and calls every sub-resource, sync, async and through both wrappers, under Pydantic v2', async () => {
    const { stdout } = await execFileText(python, ['-I', '-c', checkScript], {
      cwd: join(root, 'sdk'),
    });

    expect(stdout).toContain('subresources ok');
  });
});
