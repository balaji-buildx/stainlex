import { defaultInitialisms, ModelNamingService, type ICasingModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';
import { describe, expect, it } from 'vitest';

import { PythonNamingService } from './python-naming.service.js';

const pythonNamingService = new PythonNamingService(new ModelNamingService());
const casing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };

describe('PythonNamingService (M5a task 408)', () => {
  it('names a resource class with the Resource suffix and its async twin (I resources/embeddings.py:27,120@12b6674)', () => {
    expect(pythonNamingService.toResourceClassName('cards', casing)).toBe('CardsResource');
    expect(pythonNamingService.toAsyncResourceClassName('cards', casing)).toBe(
      'AsyncCardsResource',
    );
    expect(pythonNamingService.toResourceClassName('agency', casing)).toBe('AgencyResource');
    expect(pythonNamingService.toAsyncResourceClassName('search_for_route', casing)).toBe(
      'AsyncSearchForRouteResource',
    );
  });

  it('names a resource class, its async twin and the four wrappers (O resources/agency.py:23,77,131-158@b90fe1f, task 410)', () => {
    expect(pythonNamingService.toResourceClassNames('cards', casing)).toEqual({
      sync: 'CardsResource',
      async: 'AsyncCardsResource',
      rawResponse: 'CardsResourceWithRawResponse',
      asyncRawResponse: 'AsyncCardsResourceWithRawResponse',
      streamingResponse: 'CardsResourceWithStreamingResponse',
      asyncStreamingResponse: 'AsyncCardsResourceWithStreamingResponse',
    });
  });

  it('names a type in PascalCase', () => {
    expect(pythonNamingService.toTypeName('card_detail', casing)).toBe('CardDetail');
  });

  it('keeps a snake_case member as written and snake-cases a camelCase wire name', () => {
    expect(pythonNamingService.toMemberName('card_id')).toBe('card_id');
    expect(pythonNamingService.toMemberName('agencyId')).toBe('agency_id');
  });

  it('writes a dot or hyphen of a wire name as an underscore (O types/config_retrieve_response.py:42@b90fe1f)', () => {
    expect(pythonNamingService.toMemberName('git.commit.id.describe-short')).toBe(
      'git_commit_id_describe_short',
    );
    expect(pythonNamingService.toMemberName('x-trace-id')).toBe('x_trace_id');
  });

  it('names an inline object, a params twin and the streaming split (task 409)', () => {
    expect(
      pythonNamingService.toNestedTypeName({
        parentNames: ['VehiclesForAgencyListResponse', 'Data'],
        name: 'List',
      }),
    ).toBe('VehiclesForAgencyListResponseDataList');
    expect(pythonNamingService.toParamTypeName('TextBlock')).toBe('TextBlockParam');
    expect(pythonNamingService.toStreamingSplitNames('CompletionCreateParams')).toEqual({
      base: 'CompletionCreateParamsBase',
      nonStreaming: 'CompletionCreateParamsNonStreaming',
      streaming: 'CompletionCreateParamsStreaming',
      union: 'CompletionCreateParams',
    });
  });

  it('escapes a keyword member with a trailing underscore (O types/shared/references.py:74@b90fe1f)', () => {
    expect(pythonNamingService.toMemberName('class')).toBe('class_');
    expect(pythonNamingService.toMemberName('from')).toBe('from_');
  });

  it('leaves a builtin member as written (O types/routes_for_agency_list_response.py:19,37@b90fe1f)', () => {
    for (const builtin of ['id', 'type', 'list', 'input']) {
      expect(pythonNamingService.toMemberName(builtin)).toBe(builtin);
    }
  });

  it('gives a model named after a keyword the Python/NameNotAllowed note, and no other', () => {
    expect(pythonNamingService.findNameNote('None', '#/components/schemas/None')).toEqual({
      code: 'Python/NameNotAllowed',
      severity: 'note',
      specPointer: '#/components/schemas/None',
      description: 'model None: the name is a Python keyword',
    });
    expect(pythonNamingService.findNameNote('True', null)?.specPointer).toBeNull();
    expect(pythonNamingService.findNameNote('Card', null)).toBeNull();
    expect(pythonNamingService.findNameNote('class', null)).toBeNull();
  });

  it('names a model module in snake_case', () => {
    expect(pythonNamingService.toModuleName('CardDetail')).toBe('card_detail');
    expect(pythonNamingService.toModuleName('Card')).toBe('card');
    expect(pythonNamingService.toTypeName('none', casing)).toBe('None');
  });

  it('refuses a page alias, which the skeleton never writes', () => {
    expect(() => pythonNamingService.toPageAliasName('Card')).toThrow(UnwritableSdkModelException);
  });
});
