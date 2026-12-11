import {
  HttpMethod,
  ParameterLocation,
  type IMethodModel,
  type IParameterModel,
  type IResourceModel,
  type ISdkModel,
} from '@stainlex/sdk-model';

import {
  generatedMethodNames,
  generatedSuccessStatusRange,
} from '../constants/monitor-generate.constant.js';
import { AssertionSource } from '../enums/assertion-source.enum.js';
import { ComparisonOperator } from '../enums/comparison-operator.enum.js';
import type { IGenerateListSource } from '../interfaces/i-generate-list-source.js';
import type { IGenerateStepsOutcome } from '../interfaces/i-generate-steps-outcome.js';
import type { IMonitorAssertionConfig } from '../interfaces/i-monitor-assertion-config.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { GenerateChainService } from './generate-chain.service.js';

/**
 * Builds the `list` and `retrieve` steps of a resource and its subresources (F48, design §12).
 */
export class GenerateStepBuilderService {
  /**
   * @param generateChainService - finds where a list step reads an id for the retrieve after it.
   */
  constructor(private readonly generateChainService: GenerateChainService) {}

  /**
   * Builds the steps of one resource, then of each subresource, in the model's order.
   *
   * @remarks
   * A `list` with a path parameter, and a `retrieve` without exactly one path parameter, or with no example for it
   * and no list to take an id from, are left out and named. Only `GET` methods are used, so a check never writes.
   *
   * @param model - the SDK model.
   * @param resource - the resource.
   * @param prefix - the dotted path of its parents followed by `.`, or empty for a top-level resource.
   * @returns the steps and the methods left out.
   */
  buildSteps(model: ISdkModel, resource: IResourceModel, prefix: string): IGenerateStepsOutcome {
    const resourcePath = `${prefix}${resource.name}`;
    const own = this.buildOwnSteps(model, resource, resourcePath);
    const children = resource.subresources.map((child) =>
      this.buildSteps(model, child, `${resourcePath}.`),
    );
    return {
      steps: [...own.steps, ...children.flatMap(({ steps }) => steps)],
      leftOut: [...own.leftOut, ...children.flatMap(({ leftOut }) => leftOut)],
    };
  }

  /** The resource's own `list` step, then its `retrieve` step. */
  private buildOwnSteps(
    model: ISdkModel,
    resource: IResourceModel,
    resourcePath: string,
  ): IGenerateStepsOutcome {
    const list = this.findGetMethod(resource, generatedMethodNames.list);
    const retrieve = this.findGetMethod(resource, generatedMethodNames.retrieve);
    const listSource = list === undefined ? null : this.buildListSource(resourcePath, list);
    const steps: IMonitorStepConfig[] = listSource === null ? [] : [listSource.step];
    const leftOut: string[] =
      list !== undefined && listSource === null
        ? [`${resourcePath}.list was left out: it needs a path parameter.`]
        : [];
    if (retrieve !== undefined) {
      const retrieveStep = this.buildRetrieveStep(model, resourcePath, retrieve, listSource);
      if (typeof retrieveStep === 'string') {
        leftOut.push(`${resourcePath}.retrieve was left out: ${retrieveStep}.`);
      } else {
        steps.push(retrieveStep);
      }
    }
    return { steps, leftOut };
  }

  /** The list method with its step; `null` when the method has a path parameter. */
  private buildListSource(resourcePath: string, list: IMethodModel): IGenerateListSource | null {
    if (this.findPathParameters(list).length > 0) {
      return null;
    }
    return { method: list, step: this.toStep(`${resourcePath}.list`) };
  }

  /**
   * The step that calls a retrieve method, or why it was left out.
   *
   * @remarks
   * The path parameter comes from its `example`; failing that, the list step gains an extraction of the first item's
   * id and the retrieve reads it as a variable.
   */
  private buildRetrieveStep(
    model: ISdkModel,
    resourcePath: string,
    retrieve: IMethodModel,
    listSource: IGenerateListSource | null,
  ): IMonitorStepConfig | string {
    const parameters = this.findPathParameters(retrieve);
    const [parameter] = parameters;
    if (parameters.length !== 1 || parameter === undefined) {
      return `it needs ${parameters.length} path parameters, not one`;
    }
    const step = this.toStep(`${resourcePath}.retrieve`);
    if (parameter.example !== null) {
      return { ...step, with: { [parameter.name]: parameter.example } };
    }
    const extraction =
      listSource === null
        ? null
        : this.generateChainService.buildExtraction(model, listSource.method, parameter.name);
    if (extraction === null || listSource === null) {
      return `${parameter.name} has no example, and no list whose items have an id gives one to take it from`;
    }
    listSource.step.extract = [extraction];
    return { ...step, with: { [parameter.name]: `{{${parameter.name}}}` } };
  }

  /** A `call` step that asserts a 2xx status and the response schema. */
  private toStep(call: string): IMonitorStepConfig {
    const status = (is: ComparisonOperator, value: number): IMonitorAssertionConfig => ({
      source: AssertionSource.status,
      is,
      value,
    });
    return {
      name: call,
      call,
      assert: [
        status(ComparisonOperator.greaterThanOrEqual, generatedSuccessStatusRange.from),
        status(ComparisonOperator.lessThan, generatedSuccessStatusRange.below),
        { matchesSchema: true },
      ],
    };
  }

  /** The `GET` method of that name, which a read-only check may call. */
  private findGetMethod(resource: IResourceModel, name: string): IMethodModel | undefined {
    return resource.methods.find(
      (method) => method.name === name && method.httpMethod === HttpMethod.get,
    );
  }

  /** The method's path parameters. */
  private findPathParameters(method: IMethodModel): IParameterModel[] {
    return method.parameters.filter(({ location }) => location === ParameterLocation.path);
  }
}
