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
        pathNames: ['Data', 'List'],
        isComponentRoot: false,
      }),
    ).toBe('VehiclesForAgencyListResponseDataList');
    expect(
      pythonNamingService.toNestedTypeName({
        parentNames: ['References'],
        name: 'Agency',
        pathNames: ['Agency'],
        isComponentRoot: true,
      }),
    ).toBe('Agency');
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
    expect(pythonNamingService.toModuleName('CardDetail', casing)).toBe('card_detail');
    expect(pythonNamingService.toModuleName('Card', casing)).toBe('card');
    expect(pythonNamingService.toTypeName('none', casing)).toBe('None');
  });

  describe('splits a run of initialisms into its words (task 481)', () => {
    /** The casing of I's config: the defaults, with `qa` and `ilgs` added. */
    const isaacusCasing: ICasingModel = {
      initialisms: [...defaultInitialisms, 'qa', 'ilgs'],
      overrides: [],
    };
    /** The casing of the derived A config: the defaults, with `pdf` and `json` added. */
    const anthropicCasing: ICasingModel = {
      initialisms: [...defaultInitialisms, 'pdf', 'json'],
      overrides: [],
    };

    it.each([
      ['IDNumber', 'id_number', 'I types/ilgs/v1/id_number.py:11@12b6674'],
      [
        'QACreateParams',
        'qa_create_params',
        'I types/extractions/qa/qa_create_params.py:13@12b6674',
      ],
    ])('%s is in %s (%s)', (typeName, moduleName) => {
      expect(pythonNamingService.toModuleName(typeName, isaacusCasing)).toBe(moduleName);
    });

    it.each([
      ['Base64PDFSource', 'base64_pdf_source', 'A types/base64_pdf_source.py:10@40155da'],
      ['URLPDFSourceParam', 'url_pdf_source_param', 'A types/url_pdf_source_param.py:10@40155da'],
      [
        'URLImageSourceParam',
        'url_image_source_param',
        'A types/url_image_source_param.py:10@40155da',
      ],
      [
        'JSONOutputFormatParam',
        'json_output_format_param',
        'A types/json_output_format_param.py:11@40155da',
      ],
    ])('%s is in %s (%s)', (typeName, moduleName) => {
      expect(pythonNamingService.toModuleName(typeName, anthropicCasing)).toBe(moduleName);
    });

    it.each([
      [
        'StopIDsForAgencyListResponse',
        'stop_ids_for_agency_list_response',
        'O types/stop_ids_for_agency_list_response.py:22@b90fe1f',
      ],
      [
        'StopIdsForAgencyListResponse',
        'stop_ids_for_agency_list_response',
        'the name stainlex gives O',
      ],
    ])('a plural initialism stays one word: %s is in %s (%s)', (typeName, moduleName) => {
      expect(pythonNamingService.toModuleName(typeName, casing)).toBe(moduleName);
    });

    it('keeps a capital run that is no run of initialisms as one word (UNCONFIRMED)', () => {
      expect(pythonNamingService.toModuleName('ABCThing', casing)).toBe('abcthing');
      expect(pythonNamingService.toModuleName('HTTPSettings', casing)).toBe('http_settings');
    });
  });

  describe('writes an id word after another word as ID, and its plural as IDs (481-T)', () => {
    it.each([
      ['route_ids_for_agency', 'RouteIDsForAgency', 'O api.md:151@b90fe1f'],
      ['stop_ids_for_agency', 'StopIDsForAgency', 'O api.md:115@b90fe1f'],
    ])('a type named %s is %s (%s)', (name, typeName) => {
      expect(pythonNamingService.toTypeName(name, casing)).toBe(typeName);
    });

    it('names the resource classes of route_ids_for_agency (O resources/route_ids_for_agency.py:23@b90fe1f, _client.py:92@b90fe1f)', () => {
      expect(pythonNamingService.toResourceClassNames('route_ids_for_agency', casing)).toEqual({
        sync: 'RouteIDsForAgencyResource',
        async: 'AsyncRouteIDsForAgencyResource',
        rawResponse: 'RouteIDsForAgencyResourceWithRawResponse',
        asyncRawResponse: 'AsyncRouteIDsForAgencyResourceWithRawResponse',
        streamingResponse: 'RouteIDsForAgencyResourceWithStreamingResponse',
        asyncStreamingResponse: 'AsyncRouteIDsForAgencyResourceWithStreamingResponse',
      });
    });

    it.each([
      [
        'RouteIdsForAgencyListResponse',
        'RouteIDsForAgencyListResponse',
        'O types/route_ids_for_agency_list_response.py:22@b90fe1f',
      ],
      [
        'ArrivalsAndDeparturesForLocationListResponseDataEntryNearbyStopId',
        'ArrivalsAndDeparturesForLocationListResponseDataEntryNearbyStopID',
        'O types/arrivals_and_departures_for_location_list_response.py:277@b90fe1f, a camelCase wire word',
      ],
    ])('respells %s as %s (%s)', (typeName, respelled) => {
      expect(pythonNamingService.respellIdWords(typeName, casing)).toBe(respelled);
    });

    it.each([
      ['Ids', 'a bare ids word: no pin, UNCONFIRMED'],
      ['IdsList', 'a leading ids word: no pin, UNCONFIRMED'],
      ['Idaho', 'no id word'],
      ['TripIdentity', 'no id word'],
      ['StopIDs', 'already respelled'],
    ])('keeps %s (%s)', (typeName) => {
      expect(pythonNamingService.respellIdWords(typeName, casing)).toBe(typeName);
    });

    it('keeps the SDK casing when the config takes id out of the initialisms (custom_casings)', () => {
      const withoutId: ICasingModel = {
        initialisms: defaultInitialisms.filter((word) => word !== 'id'),
        overrides: [],
      };

      expect(pythonNamingService.toTypeName('route_ids_for_agency', withoutId)).toBe(
        'RouteIdsForAgency',
      );
      expect(pythonNamingService.respellIdWords('TripId', withoutId)).toBe('TripId');
    });

    it('keeps the SDK casing when the config spells id or ids in PascalCase itself (custom_casings)', () => {
      const withIdsOverride: ICasingModel = {
        initialisms: defaultInitialisms,
        overrides: [
          {
            word: 'ids',
            snake: null,
            pascal: 'Ids',
            capital: null,
            camel: null,
            singular: null,
            plural: null,
          },
        ],
      };

      expect(pythonNamingService.toTypeName('route_ids_for_agency', withIdsOverride)).toBe(
        'RouteIdsForAgency',
      );
    });

    it('keeps the module name: the plural stays one snake_case word (O types/route_ids_for_agency_list_response.py@b90fe1f)', () => {
      expect(pythonNamingService.toModuleName('RouteIDsForAgencyListResponse', casing)).toBe(
        'route_ids_for_agency_list_response',
      );
    });
  });

  it('refuses a page alias, which the skeleton never writes', () => {
    expect(() => pythonNamingService.toPageAliasName('Card')).toThrow(UnwritableSdkModelException);
  });
});
