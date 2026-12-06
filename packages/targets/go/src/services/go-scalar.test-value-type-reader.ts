import type { IModelDefinition, IModelTypeReference } from '@stainlex/sdk-model';
import {
  type IScalarComposition,
  type ITestValueTypeReader,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';

/** What every member of the reader names when it is asked for a model. */
const subject = 'a generated test value';

/**
 * Reads the one type position the Go test writer derives values for (`ITestValueTypeReader`, M5b task
 * 466): a scalar field or path argument, whose value the writer-kit deriver takes from the type, its
 * constraints and its spec example without reading any model.
 *
 * @remarks
 * The Go test writer gives a value only to a field of a primitive type (`GoTestCallService`); every
 * other field is left out or skips its test (`Test/ValueOmitted`). So no model is ever read here, and
 * each member throws `UnwritableSdkModelException`: reaching one is a fault, never a silent default.
 * When the writer learns to write objects, this reader learns Go's request-position model names.
 */
export class GoScalarTestValueTypeReader implements ITestValueTypeReader {
  /** {@inheritDoc ITestValueTypeReader.resolveModelName} */
  resolveModelName(name: string): string {
    throw new UnwritableSdkModelException(goTarget, subject, `model ${name}`);
  }

  /** {@inheritDoc ITestValueTypeReader.findDefinition} */
  findDefinition(name: string): IModelDefinition | undefined {
    throw new UnwritableSdkModelException(goTarget, subject, `model ${name}`);
  }

  /** {@inheritDoc ITestValueTypeReader.resolveFieldReader} */
  resolveFieldReader(name: string): ITestValueTypeReader {
    throw new UnwritableSdkModelException(goTarget, subject, `model ${name}`);
  }

  /** {@inheritDoc ITestValueTypeReader.isPropertyWritten} */
  isPropertyWritten(): boolean {
    throw new UnwritableSdkModelException(goTarget, subject, 'a model property');
  }

  /** {@inheritDoc ITestValueTypeReader.resolveComposedModels} */
  resolveComposedModels(): IModelTypeReference[] {
    throw new UnwritableSdkModelException(goTarget, subject, 'a composition');
  }

  /** {@inheritDoc ITestValueTypeReader.resolveScalarComposition} */
  resolveScalarComposition(): IScalarComposition | null {
    throw new UnwritableSdkModelException(goTarget, subject, 'a composition');
  }
}
