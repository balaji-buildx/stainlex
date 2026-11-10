// The stainlex conformance driver for a generated Go SDK (F20, M4 task 326). It reads one
// scenario's input from the file named by its first argument, runs the calls through the SDK, and
// writes the report to the file named by its second. The calls and options it knows are written
// into the two slots below for each SDK.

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

	sdk "stainlex.invalid/runtime"
	"stainlex.invalid/runtime/option"
	"stainlex.invalid/runtime/packages/param"
)

// The keys of the input the driver reads; any other is a fault, never silently ignored.
var inputKeys = []string{"serverOrigin", "fixtureHostSuffix", "clientOptions", "calls"}

// The keys of a call the driver reads; any other is a fault.
var callKeys = []string{"target", "args", "mode"}

type driverInput struct {
	ServerOrigin      string                     `json:"serverOrigin"`
	FixtureHostSuffix string                     `json:"fixtureHostSuffix"`
	ClientOptions     map[string]json.RawMessage `json:"clientOptions"`
	Calls             []json.RawMessage          `json:"calls"`
}

type driverCall struct {
	Target string                     `json:"target"`
	Args   map[string]json.RawMessage `json:"args"`
	Mode   string                     `json:"mode"`
}

type driverError struct {
	Kind       string  `json:"kind"`
	ClassName  string  `json:"className"`
	Message    string  `json:"message"`
	Status     *int    `json:"status"`
	RequestID  *string `json:"requestID"`
	ErrorClass *string `json:"errorClass"`
}

type callOutcome struct {
	Result  json.RawMessage `json:"result,omitempty"`
	Error   *driverError    `json:"error,omitempty"`
	Missing bool            `json:"missing,omitempty"`
	fault   string
}

type driverReport struct {
	Outcomes         []callOutcome `json:"outcomes"`
	RequestedOrigins []string      `json:"requestedOrigins"`
	RefusedOrigins   []string      `json:"refusedOrigins"`
	Faults           []string      `json:"faults"`
	Logs             []string      `json:"logs"`
}

// guardTransport records every origin the SDK asks for, sends a conformance host to the scripted
// server, and refuses any other origin without reaching the network.
type guardTransport struct {
	server *url.URL
	suffix string
	report *driverReport
}

func (t *guardTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	origin := req.URL.Scheme + "://" + req.URL.Host
	if !slices.Contains(t.report.RequestedOrigins, origin) {
		t.report.RequestedOrigins = append(t.report.RequestedOrigins, origin)
	}
	if !strings.HasSuffix(req.URL.Hostname(), t.suffix) {
		if !slices.Contains(t.report.RefusedOrigins, origin) {
			t.report.RefusedOrigins = append(t.report.RefusedOrigins, origin)
		}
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
		opt, err := clientOption(name, input.ClientOptions[name])
		if err != nil {
			report.Faults = append(report.Faults, err.Error())
			continue
		}
		opts = append(opts, opt)
	}
	client := sdk.NewClient(opts...)
	for index, rawCall := range input.Calls {
		outcome := runCall(context.Background(), &client, rawCall)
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
	if call.Mode != "await" {
		return callOutcome{fault: "the Go driver runs only the await mode, not " + call.Mode}
	}
	return callMethod(ctx, client, call)
}

// clientOption maps one neutral client option to the SDK's option function.
func clientOption(name string, value json.RawMessage) (option.RequestOption, error) {
	switch name {
	// stainlex:slot client-options
	default:
		return nil, errors.New("unknown client option " + name)
	}
}

// callMethod runs one call through the SDK method its neutral target names.
func callMethod(ctx context.Context, client *sdk.Client, call driverCall) callOutcome {
	switch call.Target {
	// stainlex:slot calls
	default:
		return callOutcome{Missing: true}
	}
}

type rawJSONer interface {
	RawJSON() string
}

func modelResult[T rawJSONer](res *T, err error) callOutcome {
	if err != nil {
		return errorOutcome(err)
	}
	return callOutcome{Result: json.RawMessage((*res).RawJSON())}
}

func listResult[T rawJSONer](res *[]T, err error) callOutcome {
	if err != nil {
		return errorOutcome(err)
	}
	items := make([]json.RawMessage, 0, len(*res))
	for _, item := range *res {
		items = append(items, json.RawMessage(item.RawJSON()))
	}
	text, err := json.Marshal(items)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	return callOutcome{Result: text}
}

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

func emptyResult(err error) callOutcome {
	if err != nil {
		return errorOutcome(err)
	}
	return callOutcome{Result: json.RawMessage("null")}
}

// errorOutcome classifies an error: the SDK's one error type is a status error of class "api",
// since the Go SDK has no per-status error types.
func errorOutcome(err error) callOutcome {
	var apiError *sdk.Error
	if errors.As(err, &apiError) {
		status := apiError.StatusCode
		errorClass := "api"
		return callOutcome{Error: &driverError{Kind: "status", ClassName: "Error", Message: err.Error(), Status: &status, ErrorClass: &errorClass}}
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return callOutcome{Error: &driverError{Kind: "timeout", ClassName: fmt.Sprintf("%T", err), Message: err.Error()}}
	}
	var urlError *url.Error
	if errors.As(err, &urlError) {
		return callOutcome{Error: &driverError{Kind: "connection", ClassName: fmt.Sprintf("%T", err), Message: err.Error()}}
	}
	return callOutcome{Error: &driverError{Kind: "client", ClassName: fmt.Sprintf("%T", err), Message: err.Error()}}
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

// decodeArg reads one argument, reporting whether it was given.
func decodeArg[T any](args map[string]json.RawMessage, name string) (T, bool, error) {
	var value T
	raw, ok := args[name]
	if !ok {
		return value, false, nil
	}
	if err := json.Unmarshal(raw, &value); err != nil {
		return value, true, fmt.Errorf("argument %s: %w", name, err)
	}
	return value, true, nil
}

// requireArg reads one argument the method requires.
func requireArg[T any](args map[string]json.RawMessage, name string) (T, error) {
	value, ok, err := decodeArg[T](args, name)
	if err == nil && !ok {
		err = errors.New("missing argument " + name)
	}
	return value, err
}

// optionalArg reads one argument the method may leave out, as a param.Opt.
func optionalArg[T comparable](args map[string]json.RawMessage, name string) (param.Opt[T], error) {
	value, ok, err := decodeArg[T](args, name)
	if err != nil || !ok {
		return param.Opt[T]{}, err
	}
	return param.NewOpt(value), nil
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
