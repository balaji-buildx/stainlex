import { describe, expect, it } from 'vitest';

import { resolveRuntimeLaunchArguments } from './runtime-launch-arguments.constant.js';

describe('resolveRuntimeLaunchArguments', () => {
  it.each(['/usr/bin/deno', '/c/tools/deno.exe', '/opt/DENO.EXE'])(
    'runs %s as `run --allow-all`',
    (executable) => {
      expect(resolveRuntimeLaunchArguments(executable)).toEqual(['run', '--allow-all']);
    },
  );

  it.each(['/usr/bin/node', '/c/nvm/v20.19.5/node.exe', '/home/ci/.bun/bin/bun'])(
    'runs %s with no launch arguments',
    (executable) => {
      expect(resolveRuntimeLaunchArguments(executable)).toEqual([]);
    },
  );
});
