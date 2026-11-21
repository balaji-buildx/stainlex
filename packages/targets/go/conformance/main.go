// The stainlex conformance driver for a generated Go SDK (F20; M4 task 326, M5 task 461). It reads
// one scenario's input from the file named by its first argument, runs the calls through the SDK,
// and writes the report to the file named by its second. This file is the same for every SDK and
// both surfaces; calls.go, written for each SDK, holds the client constructor, the client options
// and one call case per method.

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	sdk "stainlex.invalid/runtime"
	"stainlex.invalid/runtime/option"
)

// The keys of the input the driver reads; any other is a fault, never silently ignored. Go has no
// logger, so captureLogs leaves the report's logs empty (F20 divergence, M5 task 462).
var inputKeys = []string{"serverOrigin", "fixtureHostSuffix", "clientOptions", "calls", "captureLogs"}

// The keys of a call the driver reads; any other is a fault.
var callKeys = []string{"target", "args", "requestOptions", "mode", "abortAfterMs", "concurrency", "waitMs"}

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

func runCall(ctx context.Context, client *sdk.Client, rawCall json.RawMessage) callOutcome {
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
	invoke, err := prepareCall(client, call)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	if invoke == nil {
		return callOutcome{Missing: true}
	}
	return runMode(ctx, call, invoke, opts)
}

// runMode makes the call as its mode says. The pages, iterateAll, consumeStream and downloadToFile
// modes need a paginated, streaming or binary method, which the Go writer does not write yet.
func runMode(ctx context.Context, call driverCall, invoke invocation, opts []option.RequestOption) callOutcome {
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
	default:
		return callOutcome{fault: "the Go driver does not run the " + call.Mode + " mode"}
	}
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
		go func() {
			defer group.Done()
			runs[index] = invoke(ctx, slices.Clone(opts))
		}()
	}
	group.Wait()
	for _, outcome := range runs {
		if outcome.fault != "" {
			return callOutcome{fault: outcome.fault}
		}
	}
	return callOutcome{Runs: runs}
}

// builtInClientOption maps a neutral client option every SDK takes to its option functions. The
// neutral log_level has no Go equivalent, since the Go SDK has no logger (F20 divergence, M5 task
// 462), so it is dropped; any other name is an error naming it.
func builtInClientOption(name string, value json.RawMessage) ([]option.RequestOption, error) {
	switch name {
	case "base_url":
		text, err := decodeOption[string](name, value)
		return []option.RequestOption{option.WithBaseURL(text)}, err
	case "default_headers":
		return headerOptions(name, value)
	case "default_query":
		query, err := decodeOption[map[string]string](name, value)
		opts := []option.RequestOption{}
		for _, key := range sortedKeys(query) {
			opts = append(opts, option.WithQuery(key, query[key]))
		}
		return opts, err
	case "max_retries", "timeout":
		return limitOption(name, value)
	case "log_level":
		return nil, nil
	default:
		return nil, errors.New("unknown client option " + name)
	}
}

// requestOptions maps a call's neutral request options to option functions, by name; an option
// with no Go mapping is an error naming it.
func requestOptions(values map[string]json.RawMessage) ([]option.RequestOption, error) {
	opts := []option.RequestOption{}
	for _, name := range sortedKeys(values) {
		var named []option.RequestOption
		var err error
		switch name {
		case "headers":
			named, err = headerOptions(name, values[name])
		case "max_retries", "timeout":
			named, err = limitOption(name, values[name])
		default:
			err = errors.New("unknown request option " + name)
		}
		if err != nil {
			return nil, err
		}
		opts = append(opts, named...)
	}
	return opts, nil
}

// headerOptions sets each header, and removes one whose value is null.
func headerOptions(name string, value json.RawMessage) ([]option.RequestOption, error) {
	headers, err := decodeOption[map[string]*string](name, value)
	opts := []option.RequestOption{}
	for _, key := range sortedKeys(headers) {
		if headers[key] == nil {
			opts = append(opts, option.WithHeaderDel(key))
		} else {
			opts = append(opts, option.WithHeader(key, *headers[key]))
		}
	}
	return opts, err
}

// limitOption maps max_retries to option.WithMaxRetries and timeout, in milliseconds, to
// option.WithRequestTimeout.
func limitOption(name string, value json.RawMessage) ([]option.RequestOption, error) {
	count, err := decodeOption[int64](name, value)
	if name == "max_retries" {
		return []option.RequestOption{option.WithMaxRetries(int(count))}, err
	}
	return []option.RequestOption{option.WithRequestTimeout(time.Duration(count) * time.Millisecond)}, err
}

func decodeOption[T any](name string, value json.RawMessage) (T, error) {
	var decoded T
	if err := json.Unmarshal(value, &decoded); err != nil {
		return decoded, fmt.Errorf("option %s: %w", name, err)
	}
	return decoded, nil
}

// rawResult reports a model by the JSON the API sent for it.
func rawResult(raw string) callOutcome {
	return callOutcome{Result: json.RawMessage(raw)}
}

// rawListResult reports a list of models by the JSON the API sent for each.
func rawListResult(raws []string) callOutcome {
	items := make([]json.RawMessage, 0, len(raws))
	for _, raw := range raws {
		items = append(items, json.RawMessage(raw))
	}
	text, err := json.Marshal(items)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	return callOutcome{Result: text}
}

// valueResult reports any other result as Go encodes it.
func valueResult[T any](res *T, err error) callOutcome {
	if err != nil {
		return errorOutcome(err)
	}
	text, err := json.Marshal(*res)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	return callOutcome{Result: text}
}

// emptyResult reports a method with no response.
func emptyResult(err error) callOutcome {
	if err != nil {
		return errorOutcome(err)
	}
	return callOutcome{Result: json.RawMessage("null")}
}

// errorOutcome classifies an error. The SDK's one error type is a status error of class "api",
// since the Go SDK has no per-status error types (go-output-observed-v1, "Errors"). A cancelled
// context is an abort, a deadline a timeout, any other transport error a connection error.
func errorOutcome(err error) callOutcome {
	var apiError *sdk.Error
	if errors.As(err, &apiError) {
		status := apiError.StatusCode
		errorClass := "api"
		return callOutcome{Error: &driverError{Kind: "status", ClassName: "Error", Message: err.Error(), Status: &status, ErrorClass: &errorClass}}
	}
	kind := "client"
	var urlError *url.Error
	switch {
	case errors.Is(err, context.Canceled):
		kind = "abort"
	case errors.Is(err, context.DeadlineExceeded):
		kind = "timeout"
	case errors.As(err, &urlError):
		kind = "connection"
	}
	return callOutcome{Error: &driverError{Kind: kind, ClassName: fmt.Sprintf("%T", err), Message: err.Error()}}
}

// checkArgs refuses an argument the method does not take.
func checkArgs(args map[string]json.RawMessage, known ...string) error {
	for _, name := range sortedKeys(args) {
		if !slices.Contains(known, name) {
			return errors.New("unknown argument " + name)
		}
	}
	return nil
}

// decodeArg reads one argument, reporting whether it was given; a required one must be.
func decodeArg[T any](args map[string]json.RawMessage, name string, required bool, dst *T) (bool, error) {
	raw, ok := args[name]
	if !ok {
		if required {
			return false, errors.New("missing argument " + name)
		}
		return false, nil
	}
	if err := json.Unmarshal(raw, dst); err != nil {
		return true, fmt.Errorf("argument %s: %w", name, err)
	}
	return true, nil
}

// requireArg reads a path argument.
func requireArg[T any](args map[string]json.RawMessage, name string) (T, error) {
	var value T
	_, err := decodeArg(args, name, true, &value)
	return value, err
}

// setField reads one v1 params field as its value type and sets it through the SDK's F, or Null
// for a JSON null.
func setField[F any, T any](args map[string]json.RawMessage, name string, required bool, dst *F, wrap func(T) F, null func() F) error {
	var raw json.RawMessage
	given, err := decodeArg(args, name, required, &raw)
	if err != nil || !given {
		return err
	}
	if string(raw) == "null" {
		*dst = null()
		return nil
	}
	var value T
	if err := json.Unmarshal(raw, &value); err != nil {
		return fmt.Errorf("argument %s: %w", name, err)
	}
	*dst = wrap(value)
	return nil
}

// setRawField sets one v1 params field of a model type through the SDK's Raw, which sends the
// argument's JSON as it is: a v1 params struct cannot be decoded from JSON.
func setRawField[F any](args map[string]json.RawMessage, name string, required bool, dst *F, wrap func(any) F) error {
	var raw json.RawMessage
	given, err := decodeArg(args, name, required, &raw)
	if err == nil && given {
		*dst = wrap(raw)
	}
	return err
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
