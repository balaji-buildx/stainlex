import { describe, expect, it } from 'vitest';

import * as utils from './utils';
import { toBase64 } from './utils/base64';
import { readEnv } from './utils/env';
import { writeLog } from './utils/log';
import { stringifyQuery } from './utils/query';
import { sleep } from './utils/sleep';
import { uuid4 } from './utils/uuid';
import { isAbsoluteURL } from './utils/values';

describe('internal/utils', () => {
  it('re-exports the helpers of internal/utils/ from one module, as the published SDK layout does', () => {
    expect(utils.isAbsoluteURL).toBe(isAbsoluteURL);
    expect(utils.toBase64).toBe(toBase64);
    expect(utils.readEnv).toBe(readEnv);
    expect(utils.writeLog).toBe(writeLog);
    expect(utils.uuid4).toBe(uuid4);
    expect(utils.sleep).toBe(sleep);
    expect(utils.stringifyQuery).toBe(stringifyQuery);
  });

  it('leaves out bytes and path, which the published barrel does not re-export either', () => {
    const exportedNames = Object.keys(utils);

    expect(exportedNames).not.toContain('concatBytes');
    expect(exportedNames).not.toContain('encodeUTF8');
    expect(exportedNames).not.toContain('path');
    expect(exportedNames).not.toContain('encodeURIPath');
  });
});
