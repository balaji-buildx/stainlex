import { type IMethodModel, type ISdkModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildConformanceFixtureModel } from '../../test/fixture-model.js';
import {
  createTestTypesServices,
  formatTypeModule,
  withPythonPackage,
} from './python-fixture.spec-support.js';

const { modelFileService, paramsFileService, pythonLayoutService } = createTestTypesServices();

/** Finds one method of a fixture model. */
function requireMethod(model: ISdkModel, resourceName: string, methodName: string): IMethodModel {
  const method = model.resources
    .find(({ name }) => name === resourceName)
    ?.methods.find(({ name }) => name === methodName);
  if (method === undefined) {
    throw new Error(`no method ${resourceName}.${methodName}`);
  }
  return method;
}

/** Builds and formats one method's params module. */
async function writeParamsModule(model: ISdkModel, method: IMethodModel): Promise<string> {
  return formatTypeModule(
    paramsFileService.buildParamsModule(method, modelFileService.listModelsByName(model)),
  );
}

describe('ParamsFileService (M5a task 409)', () => {
  let serialisation: ISdkModel;
  let pagination: ISdkModel;
  let streaming: ISdkModel;

  beforeAll(async () => {
    [serialisation, pagination, streaming] = await Promise.all([
      buildConformanceFixtureModel('serialisation'),
      buildConformanceFixtureModel('pagination'),
      buildConformanceFixtureModel('streaming'),
    ]);
  });

  it('writes a query params TypedDict: a list of strings, an inline object, a date-time, a nullable', async () => {
    const content = await writeParamsModule(
      serialisation,
      requireMethod(serialisation, 'items', 'list'),
    );

    expect(content).toContain('ids: SequenceNotStr[str]\n');
    expect(content).toContain('filter: ItemListParamsFilter\n');
    expect(content).toContain(
      'since: Annotated[Union[str, datetime], PropertyInfo(format="iso8601")]\n',
    );
    expect(content).toContain('cursor: Optional[str]\n');
    expect(content).toMatchSnapshot('serialisation types/item_list_params.py');
  });

  it('writes an aliased field: a header param Python casing renames is sent under its wire name', async () => {
    const content = await writeParamsModule(
      serialisation,
      requireMethod(serialisation, 'items', 'trace'),
    );

    expect(content).toContain('x_trace_id: Annotated[str, PropertyInfo(alias="x-trace-id")]\n');
    expect(content).toMatchSnapshot('serialisation types/item_trace_params.py');
  });

  it('writes a required param key as Required[...] and an optional one bare', async () => {
    const content = await writeParamsModule(
      streaming,
      requireMethod(streaming, 'messages', 'create'),
    );

    expect(content).toContain('    model: Required[str]\n');
  });

  it('writes the four-part streaming split (A types/completion_create_params.py:26-136@40155da)', async () => {
    const content = await writeParamsModule(
      streaming,
      requireMethod(streaming, 'messages', 'create'),
    );

    expect(content).toContain(
      'class MessageCreateParamsBase(TypedDict, total=False):\n    model: Required[str]\n',
    );
    expect(content).toContain(
      'class MessageCreateParamsNonStreaming(MessageCreateParamsBase, total=False):\n    stream: Literal[False]\n',
    );
    expect(content).toContain(
      'class MessageCreateParamsStreaming(MessageCreateParamsBase):\n    stream: Required[Literal[True]]\n',
    );
    expect(
      content.endsWith(
        'MessageCreateParams = Union[MessageCreateParamsNonStreaming, MessageCreateParamsStreaming]\n',
      ),
    ).toBe(true);
    expect(content).toContain(
      '__all__ = ["MessageCreateParamsBase", "MessageCreateParamsNonStreaming", "MessageCreateParamsStreaming"]',
    );
    expect(content).toMatchSnapshot('streaming types/message_create_params.py');
  });

  it('writes the cursor params of a paginated list (pagination fixture)', async () => {
    const content = await writeParamsModule(pagination, requireMethod(pagination, 'cards', 'list'));

    expect(content).toContain('class CardListParams(TypedDict, total=False):');
    expect(content).toMatchSnapshot('pagination types/card_list_params.py');
  });

  it('writes one module per method with params, in resource order, none for a method without', () => {
    const resources = pythonLayoutService.listWrittenResources(
      withPythonPackage(pagination, 'conformance_pagination'),
    );
    const modules = paramsFileService.buildParamsModules(
      resources,
      modelFileService.listModelsByName(pagination),
    );

    expect(modules.map(({ modulePath }) => modulePath.join('/'))).toEqual([
      'types/card_list_params',
      'types/account_list_params',
      'types/transfer_list_params',
      'types/payout_list_params',
      'types/invoice_list_params',
      'types/charge_search_params',
      'types/refund_list_params',
    ]);
  });

  it('refuses an x-stainless-const param, whose Python form no SDK shows', () => {
    expect(() =>
      paramsFileService.buildParamsModule(
        requireMethod(serialisation, 'items', 'issue'),
        modelFileService.listModelsByName(serialisation),
      ),
    ).toThrow(UnwritableSdkModelException);
  });
});
