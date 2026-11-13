import type { ISdkModel } from '@stainlex/sdk-model';
import {
  type IOutputFile,
  type IWrittenResource,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildConformanceFixtureModel, buildFixtureModel } from '../../test/fixture-model.js';
import { PythonResourceSurface } from '../enums/python-resource-surface.enum.js';
import {
  createTestResourceFileService,
  createTestTypesServices,
  skeletonFixtureDirectory,
  withPythonPackage,
} from './python-fixture.spec-support.js';
import { RuffFormatter } from './ruff.formatter.js';

const resourceFileService = createTestResourceFileService();
const { modelFileService, pythonLayoutService } = createTestTypesServices();
const formatter = new RuffFormatter();

/**
 * Finds a resource of a model, its methods reduced to the named ones when any are given.
 */
function requireResource(
  model: ISdkModel,
  resourceName: string,
  methodNames: readonly string[] = [],
): IWrittenResource {
  const location = pythonLayoutService
    .listWrittenResources(model)
    .find(({ resource }) => resource.name === resourceName);
  if (location === undefined) {
    throw new Error(`no resource ${resourceName}`);
  }
  const methods = location.resource.methods.filter(
    ({ name }) => methodNames.length === 0 || methodNames.includes(name),
  );
  return { ...location, resource: { ...location.resource, methods } };
}

/** Builds and formats one resource module as the writer does, without the header. */
async function writeResource(
  model: ISdkModel,
  location: IWrittenResource,
  surface: PythonResourceSurface = PythonResourceSurface.full,
): Promise<string> {
  const file: IOutputFile = resourceFileService.buildResourceFile(
    model,
    location,
    modelFileService.mapModelsByName(model),
    surface,
  );
  return (await formatter.format(file)).content;
}

/** Says why writing a resource throws. */
function describeRefusal(model: ISdkModel, location: IWrittenResource): string {
  try {
    resourceFileService.buildResourceFile(
      model,
      location,
      modelFileService.mapModelsByName(model),
      PythonResourceSurface.full,
    );
  } catch (error) {
    if (error instanceof UnwritableSdkModelException) {
      return `${error.subject}: ${error.reason}`;
    }
    throw error;
  }
  return 'written';
}

describe('ResourceFileService (M5a task 410)', () => {
  let clientCore: ISdkModel;
  let streaming: ISdkModel;
  let serialisation: ISdkModel;
  let skeleton: ISdkModel;

  beforeAll(async () => {
    const [clientCoreModel, streamingModel, serialisationModel] = await Promise.all([
      buildConformanceFixtureModel('client-core'),
      buildConformanceFixtureModel('streaming'),
      buildConformanceFixtureModel('serialisation'),
    ]);
    clientCore = withPythonPackage(clientCoreModel, 'acme');
    streaming = withPythonPackage(streamingModel, 'conformance');
    serialisation = withPythonPackage(serialisationModel, 'conformance');
    skeleton = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
  });

  it('writes cards.py of client-core: sync and async classes, path guard, path_template, a JSON body, the wrappers', async () => {
    const content = await writeResource(
      clientCore,
      requireResource(clientCore, 'cards', ['retrieve', 'create']),
    );

    expect(content).toContain(
      '        if not card_id:\n            raise ValueError(f"Expected a non-empty value for `card_id` but received {card_id!r}")\n',
    );
    expect(content).toContain('path_template("/cards/{card_id}", card_id=card_id),');
    expect(content).toContain(
      'body=maybe_transform({"name": name}, card_create_params.CardCreateParams),',
    );
    expect(content).toContain(
      'body=await async_maybe_transform({"name": name}, card_create_params.CardCreateParams),',
    );
    expect(content).toContain('__all__ = ["CardsResource", "AsyncCardsResource"]\n');
    expect(content).toContain('class AsyncCardsResourceWithStreamingResponse:\n');
    expect(content).toMatchSnapshot('client-core resources/cards.py');
  });

  it('refuses what no pinned SDK shows: a list response, and a JSON Lines stream', () => {
    expect(describeRefusal(clientCore, requireResource(clientCore, 'cards', ['list']))).toBe(
      'method list: a response that is not a declared model',
    );
    expect(describeRefusal(streaming, requireResource(streaming, 'batches'))).toBe(
      'method results: a JSON Lines stream (task 407)',
    );
  });

  it('writes the stream overload trio and the @required_args implementation on streaming (A completions.py:48-410)', async () => {
    const content = await writeResource(streaming, requireResource(streaming, 'messages'));

    expect(content.match(/ {4}@overload\n {4}def create\(/g)).toHaveLength(3);
    expect(content.match(/ {4}@overload\n {4}async def create\(/g)).toHaveLength(3);
    expect(content).toContain('        stream: Literal[False] | Omit = omit,\n');
    expect(content).toContain('    ) -> Stream[MessageEvent]: ...\n');
    expect(content).toContain('    ) -> Message | AsyncStream[MessageEvent]:\n');
    expect(content).toContain('    @required_args(["model"], ["model", "stream"])\n');
    expect(content).toContain('        stream: Literal[False] | Literal[True] | Omit = omit,\n');
    expect(content).toContain('            stream=stream or False,\n');
    expect(content).toContain('            stream_cls=AsyncStream[MessageEvent],\n');
    expect(content).toMatchSnapshot('streaming resources/messages.py');
  });

  it('types query arguments as arguments: a bare date-time union, an inline object through its params module', async () => {
    const content = await writeResource(
      serialisation,
      requireResource(serialisation, 'items', ['list']),
    );

    expect(content).toContain('        since: Union[str, datetime] | Omit = omit,\n');
    expect(content).toContain(
      '        filter: item_list_params.ItemListParamsFilter | Omit = omit,\n',
    );
    expect(content).toContain('        cursor: Optional[str] | Omit = omit,\n');
    expect(content).toContain('                query=maybe_transform(\n');
    expect(content).toContain('from ..types import item_list_params\n');
  });

  it('writes the sync and async classes without the response wrappers for the interim runtime (no _response)', async () => {
    const content = await writeResource(
      skeleton,
      requireResource(skeleton, 'cards'),
      PythonResourceSurface.withoutResponseWrappers,
    );

    expect(content).toContain('__all__ = ["CardsResource", "AsyncCardsResource"]\n');
    expect(content).toContain('class AsyncCardsResource(AsyncAPIResource):\n');
    expect(content).not.toContain('_response');
    expect(content).not.toContain('cached_property');
    expect(content).toContain('        extra_headers: Headers | None = None,\n');
    expect(content).toMatchSnapshot('skeleton resources/cards.py, without the response wrappers');
  });

  it('writes resources/__init__.py: six classes per resource, or the two resource classes alone', async () => {
    const resources = pythonLayoutService.listWrittenResources(streaming);
    const format = async (surface: PythonResourceSurface): Promise<string> =>
      (
        await formatter.format({
          path: 'resources/__init__.py',
          content: resourceFileService.buildResourcesIndex(streaming, resources, surface),
        })
      ).content;

    const full = await format(PythonResourceSurface.full);
    expect(full).toContain('    "MessagesResource",\n    "AsyncMessagesResource",\n');
    expect(full).toContain('    "AsyncBatchesResourceWithStreamingResponse",\n]');
    expect(full).toMatchSnapshot('streaming resources/__init__.py');
    expect(await format(PythonResourceSurface.withoutResponseWrappers)).toBe(
      'from .batches import BatchesResource, AsyncBatchesResource\nfrom .messages import MessagesResource, AsyncMessagesResource\n\n__all__ = ["MessagesResource", "AsyncMessagesResource", "BatchesResource", "AsyncBatchesResource"]\n',
    );
  });
});
