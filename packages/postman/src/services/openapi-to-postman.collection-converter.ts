import { createRequire } from 'node:module';
import { join } from 'node:path';

import type { JsonValue } from '@stainlex/config';

import {
  postmanConverterFakerModule,
  postmanConverterOptions,
  postmanFakerSeed,
} from '../constants/postman-converter.constant.js';
import {
  pinnedConverterDirectory,
  postmanConverterPackageName,
} from '../constants/postman-converter-setup.constant.js';
import { PostmanConversionFailedException } from '../exceptions/postman-conversion-failed.exception.js';
import { PostmanConverterMissingException } from '../exceptions/postman-converter-missing.exception.js';
import type {
  IConverterFaker,
  IConverterModule,
  IConverterResult,
} from '../interfaces/i-converter-module.js';
import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { ICollectionConverter } from '../ports/collection-converter.port.js';
import { readPinnedSetupKey, readSetupMarker } from './postman-converter-marker.js';
import { SeededRandom } from './seeded.random.js';

/**
 * The names the converter gives an error caused by the document (`generateError`, lib/common/generateValidationError.js):
 * any other name is a fault in the converter.
 */
const documentFaultErrorNames: readonly string[] = ['UserError', 'ParseError'];

/**
 * Conversions run one at a time: the faker's options are process-wide state shared by every adapter that loaded the same
 * converter, so the queue is module state too.
 */
let queue: Promise<void> = Promise.resolve();

/** Whether a loaded package is the converter stainlex calls. */
function isConverterModule(value: unknown): value is IConverterModule {
  return (
    typeof value === 'object' &&
    value !== null &&
    'convertV2' in value &&
    typeof value.convertV2 === 'function'
  );
}

/** Whether a loaded module is the faker stainlex seeds. */
function isConverterFaker(value: unknown): value is IConverterFaker {
  return typeof value === 'function' && 'option' in value && typeof value.option === 'function';
}

/** The converter and the faker it requires, loaded from one directory. */
interface ILoadedConverter {
  converter: IConverterModule;
  faker: IConverterFaker;
}

/**
 * Converts OpenAPI to a Postman collection with `openapi-to-postmanv2`, loaded from the stainlex cache (F49, design
 * §2.4, D161): never bundled, never a dependency.
 *
 * @remarks
 * - The directory is trusted only when its marker holds the pinned lock's SHA-256, checked as setup checks it; the
 *   package is loaded once, with `createRequire`, from that directory. A directory with no matching marker, or one whose
 *   package cannot be loaded, is `Postman/ConverterMissing`.
 * - The converter's faker seeds from `Math.random` unless told otherwise, and its options are process-wide: each call
 *   sets its `random` to a fresh {@link SeededRandom} first, and conversions run one at a time across every adapter in
 *   the process (a module-level queue), so the seed is never shared by two conversions in flight. At the pinned 6.4.6 the
 *   seed and the conversion also run in one synchronous block.
 * - A document the converter refuses (`result: false`, or an error naming why, as for a document that is not OpenAPI)
 *   is `Postman/ConversionFailed` (only an error the converter names `UserError` or `ParseError`); any other error, and a throw,
 *   is an internal fault, passed on.
 */
export class OpenApiToPostmanCollectionConverter implements ICollectionConverter {
  private loaded: Promise<ILoadedConverter> | null = null;

  /**
   * @param converterDirectory - the directory `stainlex postman setup` installed into.
   * @param pinnedDirectory - the directory holding the pinned lock the marker must match; the pinned one unless a spec
   *   passes its own.
   */
  constructor(
    private readonly converterDirectory: string,
    private readonly pinnedDirectory: string = pinnedConverterDirectory,
  ) {}

  /** @inheritdoc */
  convert(document: JsonValue): Promise<IPostmanCollection> {
    const conversion = queue.then(() => this.convertSeeded(document));
    queue = conversion.then(
      () => undefined,
      () => undefined,
    );
    return conversion;
  }

  /**
   * Seeds the faker, then converts.
   *
   * @param document - the OpenAPI document.
   * @returns the collection the converter produced.
   * @throws PostmanConverterMissingException when the converter is not usable.
   * @throws PostmanConversionFailedException when the converter refuses the document.
   */
  private async convertSeeded(document: JsonValue): Promise<IPostmanCollection> {
    const { converter, faker } = await this.load();
    const random = new SeededRandom(postmanFakerSeed);
    faker.option({ random: () => random.nextFloat() });
    const result = await new Promise<IConverterResult>((resolve, reject) => {
      converter.convertV2(
        { type: 'json', data: structuredClone(document) },
        postmanConverterOptions,
        (error, converted) => {
          if (error !== null) {
            reject(
              documentFaultErrorNames.includes(error.name)
                ? new PostmanConversionFailedException(error.message)
                : new Error(error.message),
            );
            return;
          }
          if (converted === undefined) {
            reject(new Error('the converter returned neither an error nor a result'));
            return;
          }
          resolve(converted);
        },
      );
    });
    const [collection] = result.output ?? [];
    if (!result.result || collection === undefined) {
      throw new PostmanConversionFailedException(result.reason ?? 'no reason given');
    }
    return collection.data;
  }

  /**
   * Loads the converter and its faker once, after checking the marker.
   *
   * @returns both, from the converter directory.
   * @throws PostmanConverterMissingException when the marker does not match, or the package cannot be loaded.
   */
  private load(): Promise<ILoadedConverter> {
    this.loaded ??= this.loadChecked().catch((error: unknown) => {
      this.loaded = null;
      throw error;
    });
    return this.loaded;
  }

  /**
   * Checks the marker, then requires the package and its faker.
   *
   * @returns both, from the converter directory.
   * @throws PostmanConverterMissingException when the marker does not match, or the package cannot be loaded.
   */
  private async loadChecked(): Promise<ILoadedConverter> {
    const { converterDirectory } = this;
    const [setupKey, marker] = await Promise.all([
      readPinnedSetupKey(this.pinnedDirectory),
      readSetupMarker(converterDirectory),
    ]);
    if (marker !== setupKey) {
      throw new PostmanConverterMissingException(
        converterDirectory,
        'the converter directory has no marker for the pinned version.',
      );
    }
    const requireFromCache = createRequire(join(converterDirectory, 'package.json'));
    try {
      const converter: unknown = requireFromCache(postmanConverterPackageName);
      const faker: unknown = requireFromCache(postmanConverterFakerModule);
      if (isConverterModule(converter) && isConverterFaker(faker)) {
        return { converter, faker };
      }
    } catch {
      // Falls through to the same diagnostic: a partial `node_modules` is a converter to install again.
    }
    throw new PostmanConverterMissingException(
      converterDirectory,
      `${postmanConverterPackageName} is marked installed but cannot be loaded.`,
    );
  }
}
