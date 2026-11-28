// The stainlex conformance driver for a generated Go SDK (F20; M4 task 326, M5 task 461). It reads
// one scenario's input from the file named by its first argument, runs the calls through the SDK,
// and writes the report to the file named by its second. This file is the same for every SDK and
// both surfaces, as is support.go, its helpers; calls.go, written for each SDK, holds the client
// constructor, the client options and one call case per method.

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"stainlex.invalid/runtime/option"
)

// The keys of the input the driver reads; any other is a fault, never silently ignored. Go has no
// logger, so captureLogs leaves the report's logs empty (F20 divergence, M5 task 462).
var inputKeys = []string{"serverOrigin", "fixtureHostSuffix", "clientOptions", "calls", "captureLogs"}

// The keys of a call the driver reads; any other is a fault.
var callKeys = []string{"target", "args", "requestOptions", "mode", "abortAfterMs", "concurrency", "waitMs", "readBytes", "breakAfter"}

// The client helpers an undocumented call names by its verb (F18 contract 3), by HTTP method.
var verbMethods = map[string]string{"get": http.MethodGet, "post": http.MethodPost, "put": http.MethodPut, "patch": http.MethodPatch, "delete": http.MethodDelete}

type driverInput struct {
	ServerOrigin      string                     `json:"serverOrigin"`
	FixtureHostSuffix string                     `json:"fixtureHostSuffix"`
	ClientOptions     map[string]json.RawMessage `json:"clientOptions"`
	Calls             []json.RawMessage          `json:"calls"`
}

type driverCall struct {
	Target         string                     `json:"target"`
	Args           map[string]json.RawMessage `json:"args"`
	RequestOptions map[string]json.RawMessage `json:"requestOptions"`
	Mode           string                     `json:"mode"`
	AbortAfterMs   int64                      `json:"abortAfterMs"`
	Concurrency    int                        `json:"concurrency"`
	WaitMs         int64                      `json:"waitMs"`
	ReadBytes      *int64                     `json:"readBytes"`
	BreakAfter     int                        `json:"breakAfter"`
}

type driverError struct {
	Kind       string  `json:"kind"`
	ClassName  string  `json:"className"`
	Message    string  `json:"message"`
	Status     *int    `json:"status"`
	RequestID  *string `json:"requestID"`
	ErrorClass *string `json:"errorClass"`
}

type driverResponse struct {
	Status  int               `json:"status"`
	Headers map[string]string `json:"headers"`
}

type callOutcome struct {
	Result   json.RawMessage `json:"result,omitempty"`
	Error    *driverError    `json:"error,omitempty"`
	Response *driverResponse `json:"response,omitempty"`
	Runs     []callOutcome   `json:"runs,omitempty"`
	Missing  bool            `json:"missing,omitempty"`
	fault    string
}

type driverReport struct {
	Outcomes         []callOutcome `json:"outcomes"`
	RequestedOrigins []string      `json:"requestedOrigins"`
	RefusedOrigins   []string      `json:"refusedOrigins"`
	Faults           []string      `json:"faults"`
	Logs             []string      `json:"logs"`
}

// invocation runs one prepared call through the SDK with a context and the call's request options.
type invocation func(ctx context.Context, opts []option.RequestOption) callOutcome

// streamInvocation runs one prepared call to a streaming method, reading its items until the
// stream ends, or until breakAfter of them when it is not zero.
type streamInvocation func(ctx context.Context, opts []option.RequestOption, breakAfter int) callOutcome

// preparedCall is a call whose arguments are read: how it runs awaited; for a paginated method,
// how it walks its pages and iterates every item; for a raw response, how it is written to disk;
// for a streaming method, how its items are read, with no await when it streams only. Each is nil
// for a method it does not apply to.
type preparedCall struct {
	await         invocation
	pages         invocation
	iterateAll    invocation
	download      func(ctx context.Context, opts []option.RequestOption, readBytes *int64) callOutcome
	consumeStream streamInvocation
}

// guardTransport records every origin the SDK asks for, sends a conformance host to the scripted
// server, and refuses any other origin without reaching the network.
type guardTransport struct {
	server *url.URL
	suffix string
	report *driverReport
	mutex  sync.Mutex
}

func (t *guardTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	origin := req.URL.Scheme + "://" + req.URL.Host
	isFixtureHost := strings.HasSuffix(req.URL.Hostname(), t.suffix)
	t.mutex.Lock()
	if !slices.Contains(t.report.RequestedOrigins, origin) {
		t.report.RequestedOrigins = append(t.report.RequestedOrigins, origin)
	}
	if !isFixtureHost && !slices.Contains(t.report.RefusedOrigins, origin) {
		t.report.RefusedOrigins = append(t.report.RefusedOrigins, origin)
	}
	t.mutex.Unlock()
	if !isFixtureHost {
		return nil, errors.New("conformance: refused origin " + origin)
	}
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	rewritten.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

func main() {
	if len(os.Args) != 3 {
		fmt.Fprintln(os.Stderr, "usage: driver <input.json> <report.json>")
		os.Exit(2)
	}
	report, err := run(os.Args[1])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	text, err := json.Marshal(report)
	if err == nil {
		err = os.WriteFile(os.Args[2], text, 0o644)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(inputPath string) (*driverReport, error) {
	text, err := os.ReadFile(inputPath)
	if err != nil {
		return nil, err
	}
	runDirectory = filepath.Dir(inputPath)
	var input driverInput
	if err := json.Unmarshal(text, &input); err != nil {
		return nil, err
	}
	server, err := url.Parse(input.ServerOrigin)
	if err != nil {
		return nil, err
	}
	report := &driverReport{Outcomes: []callOutcome{}, RequestedOrigins: []string{}, RefusedOrigins: []string{}, Faults: []string{}, Logs: []string{}}
	report.Faults = append(report.Faults, unknownKeys("input", text, inputKeys)...)
	opts := []option.RequestOption{option.WithHTTPClient(&http.Client{Transport: &guardTransport{server: server, suffix: input.FixtureHostSuffix, report: report}})}
	for _, name := range sortedKeys(input.ClientOptions) {
		named, err := clientOption(name, input.ClientOptions[name])
		if err != nil {
			report.Faults = append(report.Faults, err.Error())
			continue
		}
		opts = append(opts, named...)
	}
	client := newClient(opts...)
	for index, rawCall := range input.Calls {
		outcome := runCall(context.Background(), client, rawCall)
		if outcome.fault != "" {
			report.Faults = append(report.Faults, fmt.Sprintf("call %d: %s", index, outcome.fault))
		}
		report.Outcomes = append(report.Outcomes, outcome)
	}
	return report, nil
}

func runCall(ctx context.Context, client *sdkClient, rawCall json.RawMessage) callOutcome {
	var call driverCall
	if err := json.Unmarshal(rawCall, &call); err != nil {
		return callOutcome{fault: err.Error()}
	}
	if keys := unknownKeys("call", rawCall, callKeys); len(keys) > 0 {
		return callOutcome{fault: strings.Join(keys, "; ")}
	}
	time.Sleep(time.Duration(call.WaitMs) * time.Millisecond)
	opts, err := requestOptions(call.RequestOptions)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	prepared, err := resolveCall(client, call)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	if prepared == nil {
		return callOutcome{Missing: true}
	}
	return runMode(ctx, call, prepared, opts)
}

// resolveCall prepares the SDK method a call's target names, or else an undocumented call through
// the client helper its verb names; nil when it names neither.
func resolveCall(client *sdkClient, call driverCall) (*preparedCall, error) {
	prepared, err := prepareCall(client, call)
	method, isVerb := verbMethods[call.Target]
	if err != nil || prepared != nil || !isVerb {
		return prepared, err
	}
	return verbCall(client, method, call)
}

// verbCall reads an undocumented call's args, path, body and query, for client.Execute, which the
// client's verb helpers call: the body is sent as its JSON, and the response read as its JSON.
func verbCall(client *sdkClient, method string, call driverCall) (*preparedCall, error) {
	if err := checkArgs(call.Args, "path", "body", "query"); err != nil {
		return nil, err
	}
	path, err := requireArg[string](call.Args, "path")
	if err != nil {
		return nil, err
	}
	var query map[string]string
	if _, err := decodeArg(call.Args, "query", false, &query); err != nil {
		return nil, err
	}
	var params any
	if body, ok := call.Args["body"]; ok {
		params = body
	}
	return &preparedCall{await: func(ctx context.Context, opts []option.RequestOption) callOutcome {
		queryOpts := []option.RequestOption{}
		for _, key := range sortedKeys(query) {
			queryOpts = append(queryOpts, option.WithQuery(key, query[key]))
		}
		var res json.RawMessage
		if err := client.Execute(ctx, method, path, params, &res, slices.Concat(queryOpts, opts)...); err != nil {
			return errorOutcome(err)
		}
		if len(res) == 0 {
			return emptyResult(nil)
		}
		return rawResult(string(res))
	}}, nil
}

// runMode makes the call as its mode says. The pages and iterateAll modes need a paginated method,
// downloadToFile a raw response, consumeStream a streaming one.
func runMode(ctx context.Context, call driverCall, prepared *preparedCall, opts []option.RequestOption) callOutcome {
	if call.Mode == "consumeStream" {
		return runStreamMode(ctx, call, prepared, opts)
	}
	invoke := prepared.await
	if invoke == nil {
		return callOutcome{fault: "the Go driver runs " + call.Target + " only in the consumeStream mode, as its call streams"}
	}
	switch call.Mode {
	case "await":
		return invoke(ctx, opts)
	case "withResponse":
		return withResponse(ctx, invoke, opts)
	case "concurrent":
		return concurrent(ctx, invoke, opts, call.Concurrency)
	case "abortAfterMs":
		abortable, cancel := context.WithCancel(ctx)
		defer cancel()
		timer := time.AfterFunc(time.Duration(call.AbortAfterMs)*time.Millisecond, cancel)
		defer timer.Stop()
		return invoke(abortable, opts)
	case "pages", "iterateAll":
		return runPagedMode(ctx, call, prepared, opts)
	case "downloadToFile":
		return runDownload(ctx, call, prepared, opts)
	default:
		return callOutcome{fault: "the Go driver does not run the " + call.Mode + " mode"}
	}
}

// runPagedMode walks a paginated method's pages, or iterates every item, as the call's mode says.
func runPagedMode(ctx context.Context, call driverCall, prepared *preparedCall, opts []option.RequestOption) callOutcome {
	invoke := prepared.pages
	if call.Mode == "iterateAll" {
		invoke = prepared.iterateAll
	}
	if invoke == nil {
		return callOutcome{fault: "the Go driver does not run the " + call.Mode + " mode on " + call.Target + ", which is not paginated"}
	}
	return invoke(ctx, opts)
}

// runStreamMode reads a streaming method's items, through Next and Current, and closes the stream;
// with breakAfter, it stops after that many items and closes the connection unread.
func runStreamMode(ctx context.Context, call driverCall, prepared *preparedCall, opts []option.RequestOption) callOutcome {
	if prepared.consumeStream == nil {
		return callOutcome{fault: "the Go driver does not run the consumeStream mode on " + call.Target + ", whose call does not stream"}
	}
	return prepared.consumeStream(ctx, opts, call.BreakAfter)
}

// withResponse reads the raw response through option.WithResponseInto, with each header's values
// joined by ", " under its lower-cased name, as a fetch Headers object reads them.
func withResponse(ctx context.Context, invoke invocation, opts []option.RequestOption) callOutcome {
	var response *http.Response
	outcome := invoke(ctx, append(slices.Clone(opts), option.WithResponseInto(&response)))
	if outcome.Error != nil || outcome.fault != "" {
		return outcome
	}
	if response == nil {
		return callOutcome{fault: "the call returned no response"}
	}
	headers := map[string]string{}
	for name, values := range response.Header {
		headers[strings.ToLower(name)] = strings.Join(values, ", ")
	}
	outcome.Response = &driverResponse{Status: response.StatusCode, Headers: headers}
	return outcome
}

// concurrent starts every run in a goroutine of its own before waiting for any, and reports each
// run's outcome in start order.
func concurrent(ctx context.Context, invoke invocation, opts []option.RequestOption, count int) callOutcome {
	runs := make([]callOutcome, count)
	var group sync.WaitGroup
	for index := range runs {
		group.Add(1)
		go func(index int) {
			defer group.Done()
			runs[index] = invoke(ctx, slices.Clone(opts))
		}(index)
	}
	group.Wait()
	for _, outcome := range runs {
		if outcome.fault != "" {
			return callOutcome{fault: outcome.fault}
		}
	}
	return callOutcome{Runs: runs}
}

func unknownKeys(subject string, text []byte, known []string) []string {
	var keys map[string]json.RawMessage
	if err := json.Unmarshal(text, &keys); err != nil {
		return []string{subject + ": " + err.Error()}
	}
	faults := []string{}
	for _, name := range sortedKeys(keys) {
		if !slices.Contains(known, name) {
			faults = append(faults, subject+": the Go driver does not support "+name)
		}
	}
	return faults
}

func sortedKeys[V any](values map[string]V) []string {
	keys := make([]string, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	slices.Sort(keys)
	return keys
}
