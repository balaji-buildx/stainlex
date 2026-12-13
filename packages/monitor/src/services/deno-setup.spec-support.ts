import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';

import type {
  IChildProcessOutcome,
  IChildProcessRequest,
  IProcessRunner,
} from '@stainlex/writer-kit';

import { denoCacheLockFileName } from '../constants/deno-setup.constant.js';
import type { IDenoLock } from '../interfaces/i-deno-lock.js';

/** The first byte value outside 7-bit ASCII. */
const firstNonAsciiByte = 0x80;

/**
 * Builds a one-entry stored zip whose every byte is 7-bit ASCII, so a scripted server's `rawBody` (written as UTF-8)
 * carries it byte for byte: the entry is small, every offset fits one byte, and the content is varied until its
 * CRC-32 has no byte at or above `0x80`.
 *
 * @param name - the entry's name, `deno` or `deno.exe`.
 * @returns the zip.
 */
export function buildAsciiDenoZip(name: string): Buffer {
  for (let attempt = 0; ; attempt += 1) {
    const zip = buildStoredZip(name, Buffer.from(`fake deno executable ${String(attempt)}`));
    if (zip.every((byte) => byte < firstNonAsciiByte)) {
      return zip;
    }
  }
}

/**
 * Builds a one-entry stored zip: the local header, the content, the central directory entry and the end record.
 *
 * @param name - the entry's name.
 * @param content - its bytes.
 * @returns the zip.
 */
function buildStoredZip(name: string, content: Buffer): Buffer {
  const nameBytes = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(nameBytes.length, 26);
  return Buffer.concat([
    local,
    nameBytes,
    content,
    buildCentralEntry(nameBytes, content),
    nameBytes,
    buildEndRecord(nameBytes, content),
  ]);
}

/**
 * Builds the central directory entry of a stored entry at offset 0.
 *
 * @param nameBytes - the entry's name.
 * @param content - its bytes.
 * @returns the entry's fixed part, without the name.
 */
function buildCentralEntry(nameBytes: Buffer, content: Buffer): Buffer {
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt32LE(crc32(content), 16);
  central.writeUInt32LE(content.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  return central;
}

/**
 * Builds the end record of a one-entry zip.
 *
 * @param nameBytes - the entry's name.
 * @param content - its bytes.
 * @returns the record.
 */
function buildEndRecord(nameBytes: Buffer, content: Buffer): Buffer {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + nameBytes.length, 12);
  end.writeUInt32LE(30 + nameBytes.length + content.length, 16);
  return end;
}

/**
 * A process runner standing in for `deno cache`: it records each request with the lock it found in the scratch
 * directory, leaves a file in the `DENO_DIR` it was given when it succeeds, and answers the outcome it was built with.
 */
export class RecordingDenoCacheRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];

  readonly locks: IDenoLock[] = [];

  /**
   * @param exitCode - the exit code to answer.
   * @param stderr - the stderr to answer.
   */
  constructor(
    private readonly exitCode = 0,
    private readonly stderr = '',
  ) {}

  /**
   * Records the request and answers the outcome.
   *
   * @param request - the `deno cache` request.
   * @returns the outcome, as core's `ChildProcessService` would give it.
   */
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    const lockPath = join(request.cwd, denoCacheLockFileName);
    if (existsSync(lockPath)) {
      this.locks.push(JSON.parse(readFileSync(lockPath, 'utf8')) as IDenoLock);
    }
    const denoDirectory = request.environment.DENO_DIR;
    if (this.exitCode === 0 && denoDirectory !== undefined) {
      writeFileSync(join(denoDirectory, 'cached.txt'), 'cached');
    }
    return Promise.resolve({
      exitCode: this.exitCode,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr: this.stderr,
      output: this.stderr,
      outputHead: this.stderr,
      outputChars: this.stderr.length,
      isOutputCut: false,
    });
  }
}
