import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises';

import type { IFileSystem } from '../ports/file-system.port.js';

/**
 * The production `IFileSystem`: a thin pass-through to `node:fs/promises`.
 *
 * @remarks
 * It adds no behaviour of its own. Keeping it this thin is what lets the output file writer's tests
 * stand in a failing file system and still trust that the real one does what the port says.
 */
export class NodeFileSystem implements IFileSystem {
  async makeDirectory(path: string): Promise<void> {
    await mkdir(path, { recursive: true });
  }

  async createExclusiveDirectory(path: string): Promise<void> {
    await mkdir(path);
  }

  async writeFile(path: string, content: string): Promise<void> {
    await writeFile(path, content, 'utf8');
  }

  async rename(from: string, to: string): Promise<void> {
    await rename(from, to);
  }

  async remove(path: string): Promise<void> {
    await rm(path, { recursive: true, force: true });
  }

  async exists(path: string): Promise<boolean> {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  }
}
