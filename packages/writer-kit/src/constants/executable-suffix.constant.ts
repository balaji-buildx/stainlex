/**
 * The file-name suffix of a program on this platform: Windows finds a program by its `.exe`, so the
 * extension is part of the file searched for or run.
 */
export const executableSuffix = process.platform === 'win32' ? '.exe' : '';
