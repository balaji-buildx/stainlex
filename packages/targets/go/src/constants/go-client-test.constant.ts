import type { IGoClientTestParts } from '../interfaces/i-go-client-test-parts.js';

/** The transport the tests swap in, so no request leaves the process (O:client_test.go:18-24@f279718). */
const closureTransportLines: readonly string[] = [
  'type closureTransport struct {',
  '\tfn func(req *http.Request) (*http.Response, error)',
  '}',
  '',
  'func (t *closureTransport) RoundTrip(req *http.Request) (*http.Response, error) {',
  '\treturn t.fn(req)',
  '}',
];

/** A transport body that answers `429` with a `Retry-After` header, the retry tests' answer. */
const tooManyRequestsLines = (header: string, value: string): string[] => [
  'return &http.Response{',
  '\tStatusCode: http.StatusTooManyRequests,',
  '\tHeader: http.Header{',
  `\t\thttp.CanonicalHeaderKey("${header}"): []string{"${value}"},`,
  '\t},',
  '}, nil',
];

/** A transport body that waits for the request's context to end, the cancel tests' answer. */
const waitForContextLines: readonly string[] = [
  '<-req.Context().Done()',
  'return nil, req.Context().Err()',
];

/**
 * A test client: the credential options, a closure transport with a body, then any option of the test's
 * own (O:client_test.go:28-40@f279718).
 */
const renderClientLines = (
  parts: IGoClientTestParts,
  indent: string,
  transportBody: readonly string[],
  extraOptions: readonly string[],
): string[] =>
  [
    `client := ${parts.clientConstructor}(`,
    ...parts.optionArguments.map((option) => `\t${option}`),
    '\toption.WithHTTPClient(&http.Client{',
    '\t\tTransport: &closureTransport{',
    '\t\t\tfn: func(req *http.Request) (*http.Response, error) {',
    ...transportBody.map((line) => `\t\t\t\t${line}`),
    '\t\t\t},',
    '\t\t},',
    '\t}),',
    ...extraOptions.map((option) => `\t${option}`),
    ')',
  ].map((line) => `${indent}${line}`);

/** The retry-count values each attempt sends, quoted for a Go slice literal. */
const renderHeaderValues = (attemptCount: number, value: (attempt: number) => string): string =>
  Array.from({ length: attemptCount }, (_unused, attempt) => `"${value(attempt)}"`).join(', ');

/** `TestUserAgentHeader` (O:client_test.go:26-45@f279718). */
const renderUserAgentTest = (parts: IGoClientTestParts): string[] => [
  'func TestUserAgentHeader(t *testing.T) {',
  '\tvar userAgent string',
  ...renderClientLines(
    parts,
    '\t',
    [
      'userAgent = req.Header.Get("User-Agent")',
      'return &http.Response{',
      '\tStatusCode: http.StatusOK,',
      '}, nil',
    ],
    [],
  ),
  ...parts.renderCall(parts.discardPrefix, 'context.Background()', '\t'),
  `\tif userAgent != fmt.Sprintf("${parts.clientName}/Go %s", internal.PackageVersion) {`,
  '\t\tt.Errorf("Expected User-Agent to be correct, but got: %#v", userAgent)',
  '\t}',
  '}',
];

/**
 * One of the three tests that record each attempt's `X-Stainless-Retry-Count` header
 * (O:client_test.go:47-139@f279718).
 */
const renderRetryCountTest = (
  parts: IGoClientTestParts,
  name: string,
  extraOptions: readonly string[],
  expectedLines: readonly string[],
): string[] => [
  `func ${name}(t *testing.T) {`,
  '\tretryCountHeaders := make([]string, 0)',
  ...renderClientLines(
    parts,
    '\t',
    [
      'retryCountHeaders = append(retryCountHeaders, req.Header.Get("X-Stainless-Retry-Count"))',
      ...tooManyRequestsLines('Retry-After', '0.1'),
    ],
    extraOptions,
  ),
  ...parts.renderCall(parts.errorPrefix, 'context.Background()', '\t'),
  '\tif err == nil {',
  '\t\tt.Error("Expected there to be a cancel error")',
  '\t}',
  '',
  ...expectedLines,
  '}',
];

/** The three retry-count tests: the count itself, the header deleted, the header overwritten. */
const renderRetryCountTests = (parts: IGoClientTestParts): string[][] => {
  const { attemptCount } = parts;
  const compare = (values: string): string[] => [
    `\texpectedRetryCountHeaders := []string{${values}}`,
    '\tif !reflect.DeepEqual(retryCountHeaders, expectedRetryCountHeaders) {',
    '\t\tt.Errorf("Expected %v retry count headers, got %v", expectedRetryCountHeaders, retryCountHeaders)',
    '\t}',
  ];
  return [
    renderRetryCountTest(
      parts,
      'TestRetryAfter',
      [],
      [
        '\tattempts := len(retryCountHeaders)',
        `\tif attempts != ${String(attemptCount)} {`,
        `\t\tt.Errorf("Expected %d attempts, got %d", ${String(attemptCount)}, attempts)`,
        '\t}',
        '',
        ...compare(renderHeaderValues(attemptCount, String)),
      ],
    ),
    renderRetryCountTest(
      parts,
      'TestDeleteRetryCountHeader',
      ['option.WithHeaderDel("X-Stainless-Retry-Count"),'],
      compare(renderHeaderValues(attemptCount, () => '')),
    ),
    renderRetryCountTest(
      parts,
      'TestOverwriteRetryCountHeader',
      ['option.WithHeader("X-Stainless-Retry-Count", "42"),'],
      compare(renderHeaderValues(attemptCount, () => '42')),
    ),
  ];
};

/** `TestRetryAfterMs` (O:client_test.go:141-166@f279718). */
const renderRetryAfterMsTest = (parts: IGoClientTestParts): string[] => [
  'func TestRetryAfterMs(t *testing.T) {',
  '\tattempts := 0',
  ...renderClientLines(
    parts,
    '\t',
    ['attempts++', ...tooManyRequestsLines('Retry-After-Ms', '100')],
    [],
  ),
  ...parts.renderCall(parts.errorPrefix, 'context.Background()', '\t'),
  '\tif err == nil {',
  '\t\tt.Error("Expected there to be a cancel error")',
  '\t}',
  `\tif want := ${String(parts.attemptCount)}; attempts != want {`,
  '\t\tt.Errorf("Expected %d attempts, got %d", want, attempts)',
  '\t}',
  '}',
];

/** One of the tests whose call's context ends before the answer (O:client_test.go:168-206@f279718). */
const renderCancelTest = (
  parts: IGoClientTestParts,
  name: string,
  contextLines: readonly string[],
  errorText: string,
): string[] => [
  `func ${name}(t *testing.T) {`,
  ...renderClientLines(parts, '\t', waitForContextLines, []),
  ...contextLines,
  ...parts.renderCall(parts.errorPrefix, 'cancelCtx', '\t'),
  '\tif err == nil {',
  `\t\tt.Error("${errorText}")`,
  '\t}',
  '}',
];

/** `TestContextCancel`, a context cancelled first, and `TestContextCancelDelay`, one that times out. */
const renderCancelTests = (parts: IGoClientTestParts): string[][] => [
  renderCancelTest(
    parts,
    'TestContextCancel',
    ['\tcancelCtx, cancel := context.WithCancel(context.Background())', '\tcancel()'],
    'Expected there to be a cancel error',
  ),
  renderCancelTest(
    parts,
    'TestContextCancelDelay',
    [
      '\tcancelCtx, cancel := context.WithTimeout(context.Background(), 2*time.Millisecond)',
      '\tdefer cancel()',
    ],
    'expected there to be a cancel error',
  ),
];

/** `TestContextDeadline`: the call ends within 30 ms of its context's deadline (O:client_test.go:208-243@f279718). */
const renderDeadlineTest = (parts: IGoClientTestParts): string[] => [
  'func TestContextDeadline(t *testing.T) {',
  '\ttestTimeout := time.After(3 * time.Second)',
  '\ttestDone := make(chan struct{})',
  '',
  '\tdeadline := time.Now().Add(100 * time.Millisecond)',
  '\tdeadlineCtx, cancel := context.WithDeadline(context.Background(), deadline)',
  '\tdefer cancel()',
  '',
  '\tgo func() {',
  ...renderClientLines(parts, '\t\t', waitForContextLines, []),
  ...parts.renderCall(parts.errorPrefix, 'deadlineCtx', '\t\t'),
  '\t\tif err == nil {',
  '\t\t\tt.Error("expected there to be a deadline error")',
  '\t\t}',
  '\t\tclose(testDone)',
  '\t}()',
  '',
  '\tselect {',
  '\tcase <-testTimeout:',
  '\t\tt.Fatal("client didn\'t finish in time")',
  '\tcase <-testDone:',
  '\t\tif diff := time.Since(deadline); diff < -30*time.Millisecond || 30*time.Millisecond < diff {',
  '\t\t\tt.Fatalf("client did not return within 30ms of context deadline, got %s", diff)',
  '\t\t}',
  '\t}',
  '}',
];

/**
 * The declarations of `client_test.go`, written fresh from the template the pinned SDKs share: the
 * closure transport, then the user-agent, retry and context tests, each calling the `default` README
 * example's method (O:client_test.go:18-243@f279718, the same in K and, but for the client and method,
 * H:client_test.go:18-244@8dd4897).
 *
 * @remarks
 * The attempt counts are the call's retries plus one, which the pins write as `3` for the default two.
 * H's and A's two streaming deadline tests are not written: which streaming method they call is a rule
 * no pin states. `GoExampleTestService` raises the Note `Test/NotWritten` for them on a streaming SDK.
 *
 * @param parts - the package, the client, its options and the call.
 * @returns the declarations, each rendered.
 */
export const renderClientTestDeclarations = (parts: IGoClientTestParts): string[] =>
  [
    [...closureTransportLines],
    renderUserAgentTest(parts),
    ...renderRetryCountTests(parts),
    renderRetryAfterMsTest(parts),
    ...renderCancelTests(parts),
    renderDeadlineTest(parts),
  ].map((lines) => lines.join('\n'));
