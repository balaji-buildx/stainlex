import type { IClientModel } from '@stainlex/sdk-model';

/**
 * Writes how a generated client chooses its base URL: from `base_url`, the `environment` argument, the
 * `<PREFIX>_BASE_URL` variable, or the config's first environment.
 *
 * @remarks
 * Two shapes, by how many environments the config names:
 * - One environment is the shape of the observed SDKs that have one: `base_url` defaults to
 *   `None`, then `<PREFIX>_BASE_URL`, then the one URL as a literal (`I _client.py:83-86@12b6674`). There is no `ENVIRONMENTS` map and no `environment` argument; that "one environment
 *   writes no map" is inferred from I and O having neither, and is UNCONFIRMED as a rule.
 * - Two or more has the behaviour of lithic-python's shape, not its text (`L _client.py:129-132,140,145-148,185-209@a345491`):
 *   the lookup is one module helper and the URL one local, where L inlines both `try` blocks and casts. It is a
 *   module-level `ENVIRONMENTS` map in config order, a `Literal` `environment` argument, and four
 *   steps in order: a given `base_url`, a given `environment`, the variable, the first environment.
 *
 * The prefix of the variable is `IClientModel.environmentVariablePrefix`, the one place the model
 * decides it (`I _client.py:84@12b6674` and `L _client.py:187@a345491` read `ISAACUS_BASE_URL` and
 * `LITHIC_BASE_URL`; O reads `ONEBUSAWAY_SDK_BASE_URL` beside `ONEBUSAWAY_API_KEY`, part 1 UNCONFIRMED
 * item 9).
 */
export class ClientEnvironmentService {
  /**
   * Whether the client takes an `environment` argument and writes the `ENVIRONMENTS` map.
   *
   * @param client - the client model.
   * @returns whether the config names two or more environments.
   */
  hasNamedEnvironments(client: IClientModel): boolean {
    return client.environments.length > 1;
  }

  /**
   * The type of the `environment` argument, such as `Literal["production", "sandbox"]`, in config
   * order (`L _client.py:140@a345491`).
   *
   * @param client - the client model.
   * @returns the annotation.
   */
  renderEnvironmentLiteral(client: IClientModel): string {
    return `Literal[${client.environments.map(({ name }) => JSON.stringify(name)).join(', ')}]`;
  }

  /**
   * The module-level `ENVIRONMENTS` map and the lookup both clients share (`L _client.py:129-132@a345491`).
   *
   * @param client - the client model, with two or more environments.
   * @returns the lines.
   */
  renderEnvironmentsMap(client: IClientModel): string[] {
    return [
      'ENVIRONMENTS: Dict[str, str] = {',
      ...client.environments.map(
        ({ name, baseUrl }) => `    ${JSON.stringify(name)}: ${JSON.stringify(baseUrl)},`,
      ),
      '}',
      '',
      '',
      'def _environment_base_url(environment: str) -> str:',
      '    try:',
      '        return ENVIRONMENTS[environment]',
      '    except KeyError as exc:',
      '        raise ValueError(f"Unknown environment: {environment}") from exc',
    ];
  }

  /**
   * The constructor's base URL resolution, ending with `base_url` holding the URL.
   *
   * @param client - the client model.
   * @returns the lines, indented as a method body.
   */
  renderBaseUrlResolution(client: IClientModel): string[] {
    const variable = `${client.environmentVariablePrefix}_BASE_URL`;
    const [firstEnvironment] = client.environments;
    if (!this.hasNamedEnvironments(client)) {
      return [
        '        if base_url is None:',
        `            base_url = os.environ.get(${JSON.stringify(variable)})`,
        '        if base_url is None:',
        `            base_url = ${JSON.stringify(firstEnvironment?.baseUrl ?? '')}`,
        '',
      ];
    }
    const defaultName = JSON.stringify(firstEnvironment?.name);
    return [
      '        self._environment = environment',
      '',
      `        base_url_env = os.environ.get(${JSON.stringify(variable)})`,
      '        resolved_base_url: str | httpx.URL',
      '        if is_given(base_url) and base_url is not None:',
      '            resolved_base_url = base_url',
      '        elif is_given(environment):',
      '            if base_url_env and base_url is not None:',
      '                raise ValueError(',
      `                    ${JSON.stringify(`Ambiguous URL; The \`${variable}\` env var and the \`environment\` argument are given. If you want to use the environment, you must pass base_url=None`)},`,
      '                )',
      '            resolved_base_url = _environment_base_url(environment)',
      '        elif base_url_env is not None:',
      '            resolved_base_url = base_url_env',
      '        else:',
      `            self._environment = environment = ${defaultName}`,
      '            resolved_base_url = _environment_base_url(environment)',
      '        base_url = resolved_base_url',
      '',
    ];
  }
}
