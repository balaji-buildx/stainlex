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
  });

  it('names a type in PascalCase', () => {
    expect(pythonNamingService.toTypeName('card_detail', casing)).toBe('CardDetail');
  });

  it('keeps a snake_case member as written and snake-cases a camelCase wire name', () => {
    expect(pythonNamingService.toMemberName('card_id')).toBe('card_id');
    expect(pythonNamingService.toMemberName('agencyId')).toBe('agency_id');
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
    expect(pythonNamingService.findNameNote('None')).toMatchObject({
      code: 'Python/NameNotAllowed',
    });
    expect(pythonNamingService.findNameNote('None')?.description).toContain('None');
    expect(pythonNamingService.findNameNote('True')).not.toBeNull();
    expect(pythonNamingService.findNameNote('Card')).toBeNull();
    expect(pythonNamingService.findNameNote('class')).toBeNull();
  });

  it('refuses a page alias, which the skeleton never writes', () => {
    expect(() => pythonNamingService.toPageAliasName('Card')).toThrow(UnwritableSdkModelException);
  });
});
