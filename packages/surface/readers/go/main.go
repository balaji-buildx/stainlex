// Command main reads the public surface of a Go SDK with the standard library only (go/parser,
// go/ast, go/printer) and prints it as canonical JSON: the neutral surface model of the TypeScript
// side. It never builds or imports the SDK, so it needs no module download and runs offline.
//
// Usage: go run main.go model.go typetext.go declarations.go <sdk directory>
package main

import (
	"go/ast"
	"go/build"
	"go/parser"
	"go/scanner"
	"go/token"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// isSkippedDirectory says whether a directory holds no public package of the module: internal
// packages, vendored code, test data, and hidden or underscore directories, as the go tool treats them.
func isSkippedDirectory(name string) bool {
	return name == "internal" || name == "vendor" || name == "testdata" ||
		strings.HasPrefix(name, ".") || strings.HasPrefix(name, "_")
}

// surfaceContext decides which files make up the surface, as `go build` would for one fixed platform
// (linux/amd64, cgo off) on every host, so the same SDK gives the same surface everywhere. A file
// whose name ends `_<goos>` or `_<goarch>` for another platform, or whose `//go:build` line is not
// satisfied on this one (`ignore` never is), is left out; only the release tags depend on the Go
// version, which the golden pins.
var surfaceContext = build.Context{
	GOOS:        "linux",
	GOARCH:      "amd64",
	Compiler:    "gc",
	CgoEnabled:  false,
	ReleaseTags: build.Default.ReleaseTags,
}

// isMainFile says whether a parsed file is a `package main` file, which no caller imports.
func isMainFile(file *ast.File) bool {
	return file.Name.Name == "main"
}

// listPackageDirectories finds every directory of the module that may hold a public package. A
// nested module (a directory with its own go.mod) is another SDK and is skipped.
func listPackageDirectories(root string) []string {
	var directories []string
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !entry.IsDir() {
			return nil
		}
		if path != root && isSkippedDirectory(entry.Name()) {
			return filepath.SkipDir
		}
		if _, statErr := os.Stat(filepath.Join(path, "go.mod")); path != root && statErr == nil {
			return filepath.SkipDir
		}
		directories = append(directories, path)
		return nil
	})
	if err != nil {
		fail("", 0, "cannot list "+root+": "+err.Error())
	}
	return directories
}

// parseFile parses one Go file, reporting a file that does not parse by name and line.
func parseFile(fset *token.FileSet, path string, relative string) *ast.File {
	file, err := parser.ParseFile(fset, path, nil, parser.ParseComments|parser.SkipObjectResolution)
	if err != nil {
		line := 0
		if list, isList := err.(scanner.ErrorList); isList && len(list) > 0 {
			line = list[0].Pos.Line
		}
		fail(relative, line, relative+": "+err.Error())
	}
	return file
}

// parseDirectory parses the non-test Go files of one directory and returns the files that belong
// to its package, with each file's path relative to the SDK directory.
func parseDirectory(fset *token.FileSet, root string, directory string) ([]*ast.File, []string) {
	entries, err := os.ReadDir(directory)
	if err != nil {
		fail("", 0, "cannot read "+directory+": "+err.Error())
	}
	var files []*ast.File
	var sources []string
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		if isBuilt, err := surfaceContext.MatchFile(directory, name); err != nil {
			fail("", 0, "cannot read the build constraints of "+filepath.Join(directory, name)+": "+err.Error())
		} else if !isBuilt {
			continue
		}
		path := filepath.Join(directory, name)
		relative, _ := filepath.Rel(root, path)
		relative = filepath.ToSlash(relative)
		if file := parseFile(fset, path, relative); !isMainFile(file) {
			files = append(files, file)
			sources = append(sources, relative)
		}
	}
	return files, sources
}

// collectTypeNames records a package's type declarations, which nil-ability and sealing follow.
func collectTypeNames(decl ast.Decl, named map[string]ast.Expr, interfaces map[string]*ast.InterfaceType) {
	generic, isGeneric := decl.(*ast.GenDecl)
	if !isGeneric || generic.Tok != token.TYPE {
		return
	}
	for _, spec := range generic.Specs {
		typeSpec := spec.(*ast.TypeSpec)
		named[typeSpec.Name.Name] = typeSpec.Type
		if body, isInterface := typeSpec.Type.(*ast.InterfaceType); isInterface {
			interfaces[typeSpec.Name.Name] = body
		}
	}
}

// readPackage reads one directory's package into symbols. A non-root package is also a
// `namespace` symbol, so its removal shows even when it holds nothing public.
func readPackage(fset *token.FileSet, out *collector, root string, directory string) {
	files, sources := parseDirectory(fset, root, directory)
	if len(files) == 0 {
		return
	}
	for index, file := range files {
		if file.Name.Name != files[0].Name.Name {
			fail(sources[index], 0, sources[index]+": package "+file.Name.Name+" in the directory of package "+files[0].Name.Name+" ("+sources[0]+")")
		}
	}
	relative, _ := filepath.Rel(root, directory)
	prefix, directoryPath := "", ""
	if relative != "." {
		directoryPath = filepath.ToSlash(relative)
		prefix = strings.ReplaceAll(filepath.ToSlash(relative), "/", ".")
		out.add(symbol{Kind: "namespace", Path: prefix, TypeText: "package " + files[0].Name.Name}, sources[0])
	}
	named := map[string]ast.Expr{}
	interfaces := map[string]*ast.InterfaceType{}
	for _, file := range files {
		for _, decl := range file.Decls {
			collectTypeNames(decl, named, interfaces)
		}
	}
	for index, file := range files {
		r := &reader{fset: fset, out: out, prefix: prefix, directory: directoryPath, source: sources[index], named: named, interfaces: interfaces}
		for _, decl := range file.Decls {
			r.readDecl(decl)
		}
	}
}

func main() {
	if len(os.Args) != 2 {
		fail("", 0, "usage: go run main.go model.go typetext.go declarations.go <sdk directory>")
	}
	root, err := filepath.Abs(os.Args[1])
	if err != nil {
		fail("", 0, "cannot resolve "+os.Args[1]+": "+err.Error())
	}
	fset := token.NewFileSet()
	out := newCollector()
	directories := listPackageDirectories(root)
	sort.Strings(directories)
	for _, directory := range directories {
		readPackage(fset, out, root, directory)
	}
	if len(out.symbols) == 0 {
		fail("", 0, "no Go package under "+root)
	}
	os.Stdout.Write(out.canonicalJSON())
}
