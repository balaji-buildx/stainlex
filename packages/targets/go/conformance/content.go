// The raw-content helpers of the stainlex conformance driver for a generated Go SDK (M5 task 457):
// a raw body argument read from a string or a harness file, and a raw response read as text or
// written to disk. Like main.go, it is the same for every SDK and both surfaces.

package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"stainlex.invalid/runtime/option"
)

// The file downloadToFile writes in the run's folder, as every driver names it.
const downloadFileName = "download.bin"

// runDirectory is the run's folder, the input file's; run sets it before any call.
var runDirectory string

// rawResponse is what a method with a raw response returns, so calls.go names no net/http.
type rawResponse = *http.Response

// rawInvocation runs a method whose response is raw.
type rawInvocation func(ctx context.Context, opts []option.RequestOption) (rawResponse, error)

// fileArgument is a file the harness wrote for an argument, {"$file": {...}}.
type fileArgument struct {
	Path string `json:"path"`
}

// fileArgumentValue is an argument that holds a harness file.
type fileArgumentValue struct {
	File *fileArgument `json:"$file"`
}

// readerArg reads a required raw body argument: a string as its text, or a harness file as its
// bytes.
func readerArg(args map[string]json.RawMessage, name string) (io.Reader, error) {
	raw, err := requireArg[json.RawMessage](args, name)
	if err != nil {
		return nil, err
	}
	var text string
	if err := json.Unmarshal(raw, &text); err == nil {
		return strings.NewReader(text), nil
	}
	var value fileArgumentValue
	if err := json.Unmarshal(raw, &value); err != nil || value.File == nil {
		return nil, fmt.Errorf("argument %s is neither a string nor a file", name)
	}
	content, err := os.ReadFile(value.File.Path)
	if err != nil {
		return nil, err
	}
	return bytes.NewReader(content), nil
}

// rawResponseCall prepares a method whose response is raw: awaited, its body is the result as
// text; in downloadToFile mode the body is written to disk.
func rawResponseCall(invoke rawInvocation) *preparedCall {
	return &preparedCall{
		await: func(ctx context.Context, opts []option.RequestOption) callOutcome {
			res, err := invoke(ctx, opts)
			if err != nil {
				return errorOutcome(err)
			}
			defer res.Body.Close()
			content, err := io.ReadAll(res.Body)
			text := string(content)
			return valueResult(&text, err)
		},
		download: func(ctx context.Context, opts []option.RequestOption, readBytes *int64) callOutcome {
			return download(ctx, invoke, opts, readBytes)
		},
	}
}

// runDownload runs a call in downloadToFile mode, which needs a method whose response is raw.
func runDownload(ctx context.Context, call driverCall, prepared *preparedCall, opts []option.RequestOption) callOutcome {
	if prepared.download == nil {
		return callOutcome{fault: "the Go driver does not run the downloadToFile mode on " + call.Target + ", whose response is not raw"}
	}
	return prepared.download(ctx, opts, call.ReadBytes)
}

// download writes a raw response's body to download.bin as it arrives, stopping after readBytes
// when it is set, and reports the bytes written and their SHA-256, measured from the file on disk.
func download(ctx context.Context, invoke rawInvocation, opts []option.RequestOption, readBytes *int64) callOutcome {
	res, err := invoke(ctx, opts)
	if err != nil {
		return errorOutcome(err)
	}
	defer res.Body.Close()
	var body io.Reader = res.Body
	if readBytes != nil {
		body = io.LimitReader(res.Body, *readBytes)
	}
	path := filepath.Join(runDirectory, downloadFileName)
	file, err := os.Create(path)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	_, copyErr := io.Copy(file, body)
	if err := errors.Join(copyErr, file.Close()); err != nil {
		return errorOutcome(err)
	}
	written, err := os.ReadFile(path)
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	sum := sha256.Sum256(written)
	result, err := json.Marshal(map[string]any{"bytesWritten": len(written), "sha256": hex.EncodeToString(sum[:])})
	if err != nil {
		return callOutcome{fault: err.Error()}
	}
	return callOutcome{Result: result}
}
