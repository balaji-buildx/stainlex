import type { IImportItem } from './i-import-item.js';
import type { IMappedBucketEnvironment } from './i-mapped-bucket-environment.js';
import type { IMappedBucketSchedule } from './i-mapped-bucket-schedule.js';

/**
 * What every check of a Runscope import shares, mapped once (F48 task 961): the environments, the schedules, and the
 * findings about them and about the keys the importer does not read.
 */
export interface IMappedBucket {
  /** The environments that could be filed under a name, in source order. */
  environments: IMappedBucketEnvironment[];
  /** The schedules that can be written, in source order. */
  schedules: IMappedBucketSchedule[];
  /** The findings of the environments, the schedules and the unknown keys. */
  items: IImportItem[];
}
