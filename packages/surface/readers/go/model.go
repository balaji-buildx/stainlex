package main

import (
	"encoding/json"
	"fmt"
	"os"
	"sort"
	"strings"
)

// The structs below are the neutral surface model of the TypeScript side (IPublicSurface and its
// parts). Their fields are declared in alphabetical order of their JSON keys, because
// encoding/json writes a struct's fields in declaration order: that is what makes the output
// canonical (sorted keys).

type parameter struct {
	IsOptional bool   `json:"isOptional"`
	Name       string `json:"name"`
	Passing    string `json:"passing"`
	TypeText   string `json:"typeText"`
}

// owner is the declaration a member symbol belongs to (ISurfaceOwner).
type owner struct {
	Declaration string `json:"declaration"`
	Path        string `json:"path"`
}

type symbol struct {
	IsNullable     bool        `json:"isNullable"`
	IsOptional     bool        `json:"isOptional"`
	IsProtected    bool        `json:"isProtected"`
	IsTypeOnly     bool        `json:"isTypeOnly"`
	Kind           string      `json:"kind"`
	Owner          *owner      `json:"owner"`
	Parameters     []parameter `json:"parameters"`
	Path           string      `json:"path"`
	ReturnTypeText *string     `json:"returnTypeText"`
	TypeText       string      `json:"typeText"`
}

type surface struct {
	Symbols []symbol `json:"symbols"`
	Target  string   `json:"target"`
}

// failure is the one JSON line printed on stderr when the SDK cannot be read: the unreadable file
// relative to the SDK directory with `/` (empty when no file is at fault), its line, and a message.
type failure struct {
	Line    int    `json:"line"`
	Message string `json:"message"`
	Path    string `json:"path"`
}

// unreadableExitCode is the exit code of a failure that carries a report on stderr.
const unreadableExitCode = 1

// fail reports that the SDK cannot be read, naming the file, and exits. It never returns.
func fail(path string, line int, message string) {
	report, _ := json.Marshal(failure{Line: line, Message: message, Path: path})
	fmt.Fprintln(os.Stderr, string(report))
	os.Exit(unreadableExitCode)
}

// collector gathers symbols and refuses two symbols at one path, so no declaration is dropped.
type collector struct {
	symbols []symbol
	sources map[string]string
}

func newCollector() *collector {
	return &collector{sources: map[string]string{}}
}

// add records one symbol declared in the file `source` (relative to the SDK directory).
func (c *collector) add(sym symbol, source string) {
	if sym.Parameters == nil {
		sym.Parameters = []parameter{}
	}
	if first, taken := c.sources[sym.Path]; taken {
		fail(source, 0, fmt.Sprintf("%s: %s is declared twice, first in %s", source, sym.Path, first))
	}
	c.sources[sym.Path] = source
	c.symbols = append(c.symbols, sym)
}

// canonicalJSON writes the surface with sorted keys, no spaces, symbols in ordinal order of their
// paths, UTF-8 and one trailing LF.
func (c *collector) canonicalJSON() []byte {
	sort.Slice(c.symbols, func(i, j int) bool { return c.symbols[i].Path < c.symbols[j].Path })
	var out strings.Builder
	encoder := json.NewEncoder(&out)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(surface{Symbols: c.symbols, Target: "go"}); err != nil {
		fail("", 0, "cannot write the surface: "+err.Error())
	}
	return []byte(out.String())
}
