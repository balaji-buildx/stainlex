import { DomainException } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { UnwritableSdkModelException } from './unwritable-sdk-model.exception.js';

describe('UnwritableSdkModelException', () => {
  it('is a domain failure that exits 1 and names the target, the subject and the reason', () => {
    const exception = new UnwritableSdkModelException(
      'typescript',
      'method accounts.retrieve',
      'params sent in header',
    );

    expect(exception).toBeInstanceOf(DomainException);
    expect(exception.exitCode).toBe(1);
    expect(exception.code).toBe('unwritableSdkModel');
    expect(exception.name).toBe('UnwritableSdkModelException');
    expect(exception.message).toBe(
      'The typescript target cannot write method accounts.retrieve yet: params sent in header',
    );
  });
});
