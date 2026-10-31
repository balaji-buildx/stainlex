import type { IJsonObject, JsonValue } from '@stainlex/config';

import { pathItemMethods } from '../constants/path-item-method.constant.js';
import {
  swagger2BodyLocations,
  swagger2ComponentSections,
  swagger2DefaultConsumes,
  swagger2DefaultProduces,
  swagger2ParameterReference,
} from '../constants/swagger2-section.constant.js';
import type { IPointerOrigin } from '../interfaces/i-pointer-origin.js';
import type { ISwagger2Parameter } from '../interfaces/i-swagger2-parameter.js';
import type { ISwagger2ResponseSite } from '../interfaces/i-swagger2-response-site.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Says where each part of an upgraded OpenAPI 3.0 document was written in the Swagger 2 file it came
 * from, so a finding on the upgraded document points at a real line of the user's file (F1).
 *
 * @remarks
 * The upgrade moves nodes: `definitions` become `components/schemas`, a body parameter becomes
 * `requestBody`, a response's `schema` moves under `content/<type>`, and a body or form parameter
 * leaves `parameters`, so the ones after it change index. Everything else keeps its pointer. An
 * origin for a node the Swagger file does not have is harmless: the position lookup then falls to
 * the nearest ancestor that has one.
 */
export class Swagger2PointerMapService {
  /**
   * @param specPointerService - writes JSON pointers.
   */
  constructor(private readonly specPointerService: SpecPointerService) {}

  /**
   * Lists the origins of an upgraded document.
   *
   * @param swagger - the Swagger 2 document, before the upgrade.
   * @param file - the file it was read from, `/`-separated, as every location names it.
   * @returns the origins, the whole-document one first. Mapped subtrees are listed in the document's
   *   own key order, and the position index orders them by prefix length, so the result is
   *   deterministic (P3).
   */
  toOrigins(swagger: IJsonObject, file: string): IPointerOrigin[] {
    const origins: IPointerOrigin[] = [{ pointerPrefix: '', file, sourcePointer: '' }];
    for (const [section, swaggerSection] of swagger2ComponentSections) {
      origins.push(this.toOrigin(file, ['components', section], [swaggerSection]));
    }
    const produces = this.toMediaTypes(undefined, swagger.produces, swagger2DefaultProduces);
    for (const [name, response] of Object.entries(this.toObject(swagger.responses) ?? {})) {
      const site = {
        response: this.toObject(response),
        outputSegments: ['components', 'responses', name],
        sourceSegments: ['responses', name],
      };
      origins.push(...this.toSchemaOrigins(site, produces, file));
    }
    for (const [path, pathItem] of Object.entries(this.toObject(swagger.paths) ?? {})) {
      origins.push(...this.toPathItemOrigins(swagger, this.toObject(pathItem), path, file));
    }
    return origins;
  }

  private toPathItemOrigins(
    swagger: IJsonObject,
    item: IJsonObject | null,
    path: string,
    file: string,
  ): IPointerOrigin[] {
    if (item === null) {
      return [];
    }
    const segments = ['paths', path];
    const origins = this.toParameterOrigins(
      this.listParameters(swagger, item, segments),
      segments,
      file,
    );
    for (const method of pathItemMethods) {
      const operation = this.toObject(item[method]);
      if (operation !== null) {
        origins.push(...this.toOperationOrigins(swagger, operation, [...segments, method], file));
      }
    }
    return origins;
  }

  private toOperationOrigins(
    swagger: IJsonObject,
    operation: IJsonObject,
    segments: readonly string[],
    file: string,
  ): IPointerOrigin[] {
    const parameters = this.listParameters(swagger, operation, segments);
    const origins = this.toParameterOrigins(parameters, segments, file);
    const body = parameters.find(({ parameter }) => parameter.in === 'body');
    if (body !== undefined) {
      const consumes = this.toMediaTypes(
        operation.consumes,
        swagger.consumes,
        swagger2DefaultConsumes,
      );
      for (const mediaType of consumes) {
        origins.push(
          this.toOrigin(
            file,
            [...segments, 'requestBody', 'content', mediaType, 'schema'],
            [...body.segments, 'schema'],
          ),
        );
      }
    }
    const produces = this.toMediaTypes(
      operation.produces,
      swagger.produces,
      swagger2DefaultProduces,
    );
    for (const [code, response] of Object.entries(this.toObject(operation.responses) ?? {})) {
      const responseSegments = [...segments, 'responses', code];
      const site = {
        response: this.toObject(response),
        outputSegments: responseSegments,
        sourceSegments: responseSegments,
      };
      origins.push(...this.toSchemaOrigins(site, produces, file));
    }
    return origins;
  }

  /**
   * Maps each `content/<type>/schema` of one response to the response's own `schema`.
   */
  private toSchemaOrigins(
    { response, outputSegments, sourceSegments }: ISwagger2ResponseSite,
    mediaTypes: readonly string[],
    file: string,
  ): IPointerOrigin[] {
    if (response?.schema === undefined) {
      return [];
    }
    return mediaTypes.map((mediaType) =>
      this.toOrigin(
        file,
        [...outputSegments, 'content', mediaType, 'schema'],
        [...sourceSegments, 'schema'],
      ),
    );
  }

  /**
   * Maps each parameter that stays a parameter to its index in the Swagger file, where a body or form
   * parameter before it shifted it.
   */
  private toParameterOrigins(
    parameters: readonly ISwagger2Parameter[],
    containerSegments: readonly string[],
    file: string,
  ): IPointerOrigin[] {
    const origins: IPointerOrigin[] = [];
    let outputIndex = 0;
    for (const { parameter, index } of parameters) {
      if (typeof parameter.in === 'string' && swagger2BodyLocations.includes(parameter.in)) {
        continue;
      }
      if (outputIndex !== index) {
        origins.push(
          this.toOrigin(
            file,
            [...containerSegments, 'parameters', String(outputIndex)],
            [...containerSegments, 'parameters', String(index)],
          ),
        );
      }
      outputIndex += 1;
    }
    return origins;
  }

  /**
   * Lists a path item's or operation's parameters, each followed through a `$ref` to
   * `#/parameters/<name>`. A reference that does not resolve is listed as an empty parameter, so it
   * counts as one that stays a parameter, and the converter reports it.
   */
  private listParameters(
    swagger: IJsonObject,
    container: IJsonObject,
    containerSegments: readonly string[],
  ): ISwagger2Parameter[] {
    const entries = Array.isArray(container.parameters) ? container.parameters : [];
    return entries.map((entry: JsonValue, index: number) => {
      const own = this.toObject(entry);
      const segments = [...containerSegments, 'parameters', String(index)];
      const name =
        typeof own?.$ref === 'string' ? swagger2ParameterReference.exec(own.$ref)?.[1] : undefined;
      if (name === undefined) {
        return { parameter: own ?? {}, segments, index };
      }
      const target = this.toObject(this.toObject(swagger.parameters)?.[name]);
      return { parameter: target ?? {}, segments: ['parameters', name], index };
    });
  }

  private toOrigin(
    file: string,
    outputSegments: readonly string[],
    sourceSegments: readonly string[],
  ): IPointerOrigin {
    return {
      pointerPrefix: this.specPointerService.format(outputSegments),
      file,
      sourcePointer: this.specPointerService.format(sourceSegments),
    };
  }

  /**
   * The media types the converter gives a body or response: the operation's own list, else the
   * document's, else the default. An own empty list wins and then falls to the default, as it does
   * in the converter.
   */
  private toMediaTypes(
    own: JsonValue | undefined,
    inherited: JsonValue | undefined,
    fallback: string,
  ): readonly string[] {
    const named = [own, inherited].find((candidate) => Array.isArray(candidate)) ?? [];
    const mediaTypes = Array.isArray(named)
      ? named.filter((mediaType): mediaType is string => typeof mediaType === 'string')
      : [];
    return mediaTypes.length === 0 ? [fallback] : [...new Set(mediaTypes)];
  }

  private toObject(value: JsonValue | undefined): IJsonObject | null {
    return this.isObject(value) ? value : null;
  }

  private isObject(value: JsonValue | undefined): value is IJsonObject {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
