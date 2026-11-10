package main

import (
	"go/ast"
	"go/token"
	"reflect"
	"sort"
	"strconv"
	"strings"
)

// reader turns the declarations of one Go package into symbols.
type reader struct {
	fset       *token.FileSet
	out        *collector
	prefix     string
	source     string
	named      map[string]ast.Expr
	interfaces map[string]*ast.InterfaceType
}

// qualify gives the path of a package-level name: the package's dotted directory, then the name.
func (r *reader) qualify(name string) string {
	if r.prefix == "" {
		return name
	}
	return r.prefix + "." + name
}

func (r *reader) emit(sym symbol) { r.out.add(sym, r.source) }

// readDecl reads one top-level declaration of a file.
func (r *reader) readDecl(decl ast.Decl) {
	switch typed := decl.(type) {
	case *ast.FuncDecl:
		r.readFunc(typed)
	case *ast.GenDecl:
		switch typed.Tok {
		case token.TYPE:
			for _, spec := range typed.Specs {
				r.readType(spec.(*ast.TypeSpec))
			}
		case token.CONST, token.VAR:
			r.readValues(typed)
		}
	}
}

// receiverBase finds the type name a method is declared on, and whether the receiver is a pointer.
func receiverBase(expr ast.Expr) (string, bool) {
	isPointer := false
	for {
		switch typed := expr.(type) {
		case *ast.StarExpr:
			isPointer = true
			expr = typed.X
		case *ast.ParenExpr:
			expr = typed.X
		case *ast.IndexExpr:
			expr = typed.X
		case *ast.IndexListExpr:
			expr = typed.X
		case *ast.Ident:
			return typed.Name, isPointer
		default:
			return "", isPointer
		}
	}
}

// readFunc reads an exported function, or an exported method of an exported type. A method of an
// unexported type is not named by any caller, so it is not surface.
func (r *reader) readFunc(decl *ast.FuncDecl) {
	if !decl.Name.IsExported() {
		return
	}
	text := typeParametersText(r.fset, decl.Type.TypeParams) + signatureText(r.fset, decl.Type)
	sym := symbol{Kind: "function", Parameters: parametersOf(decl.Type), Path: r.qualify(decl.Name.Name), TypeText: text}
	if decl.Recv != nil && len(decl.Recv.List) > 0 {
		base, isPointer := receiverBase(decl.Recv.List[0].Type)
		if !ast.IsExported(base) {
			return
		}
		sym.Kind = "method"
		sym.Path = r.qualify(base) + "#" + decl.Name.Name
		if isPointer {
			sym.TypeText = "(*) " + text
		}
	}
	r.emit(sym)
}

// readType reads an exported type declaration and the members it holds.
func (r *reader) readType(spec *ast.TypeSpec) {
	if !spec.Name.IsExported() {
		return
	}
	path := r.qualify(spec.Name.Name)
	sym := symbol{Kind: "typeAlias", Path: path}
	text := typeParametersText(r.fset, spec.TypeParams)
	switch body := spec.Type.(type) {
	case *ast.StructType:
		sym.Kind = "class"
		sym.TypeText = text + "struct"
		r.readFields(path, body)
	case *ast.InterfaceType:
		sym.Kind = "interface"
		sym.TypeText = text + r.interfaceText(body)
		r.readMethods(path, body)
	default:
		sym.TypeText = text + exprText(r.fset, spec.Type)
		if spec.Assign.IsValid() {
			sym.TypeText = text + "= " + exprText(r.fset, spec.Type)
		}
		if signature, isFunc := spec.Type.(*ast.FuncType); isFunc && !spec.Assign.IsValid() {
			sym.TypeText = text + signatureText(r.fset, signature)
		}
	}
	r.emit(sym)
}

// embeddedName is the field name Go gives an embedded type: its own name, without pointer or
// package qualifier.
func embeddedName(expr ast.Expr) string {
	switch typed := expr.(type) {
	case *ast.StarExpr:
		return embeddedName(typed.X)
	case *ast.IndexExpr:
		return embeddedName(typed.X)
	case *ast.IndexListExpr:
		return embeddedName(typed.X)
	case *ast.SelectorExpr:
		return typed.Sel.Name
	case *ast.Ident:
		return typed.Name
	}
	return ""
}

// isOmittable says whether a field's JSON tag lets a caller leave the field out (`omitempty` or
// `omitzero`).
func isOmittable(field *ast.Field) bool {
	if field.Tag == nil {
		return false
	}
	tag, err := strconv.Unquote(field.Tag.Value)
	if err != nil {
		return false
	}
	options := strings.Split(reflect.StructTag(tag).Get("json"), ",")
	for _, option := range options[1:] {
		if option == "omitempty" || option == "omitzero" {
			return true
		}
	}
	return false
}

// readFields reads the exported fields of a struct, an embedded type as one field named after it.
// Fields an embedded type promotes are not repeated: they belong to the embedded type's own symbols.
func (r *reader) readFields(owner string, body *ast.StructType) {
	for _, field := range body.Fields.List {
		names := []string{embeddedName(field.Type)}
		if len(field.Names) > 0 {
			names = names[:0]
			for _, name := range field.Names {
				names = append(names, name.Name)
			}
		}
		for _, name := range names {
			if !ast.IsExported(name) {
				continue
			}
			r.emit(symbol{
				IsNullable: isNilable(field.Type, r.named, 0),
				IsOptional: isOmittable(field),
				Kind:       "property",
				Path:       owner + "#" + name,
				TypeText:   exprText(r.fset, field.Type),
			})
		}
	}
}

// readMethods reads the exported methods of an interface.
func (r *reader) readMethods(owner string, body *ast.InterfaceType) {
	for _, method := range body.Methods.List {
		signature, isMethod := method.Type.(*ast.FuncType)
		if !isMethod || len(method.Names) == 0 || !method.Names[0].IsExported() {
			continue
		}
		r.emit(symbol{
			Kind:       "method",
			Parameters: parametersOf(signature),
			Path:       owner + "#" + method.Names[0].Name,
			TypeText:   signatureText(r.fset, signature),
		})
	}
}

// isSealed says whether an interface has an unexported method, directly or through an embedded
// interface of this package: no other package can implement a sealed interface.
func (r *reader) isSealed(body *ast.InterfaceType, depth int) bool {
	for _, element := range body.Methods.List {
		if len(element.Names) > 0 {
			if !element.Names[0].IsExported() {
				return true
			}
			continue
		}
		embedded, isNamed := element.Type.(*ast.Ident)
		if !isNamed || depth >= maxAliasDepth {
			continue
		}
		if inner, found := r.interfaces[embedded.Name]; found && r.isSealed(inner, depth+1) {
			return true
		}
	}
	return false
}

// interfaceText writes `interface`, prefixed `sealed ` when an unexported method seals it, and
// followed by `{...}` listing its embedded types and type-set elements in order.
func (r *reader) interfaceText(body *ast.InterfaceType) string {
	var elements []string
	for _, element := range body.Methods.List {
		if len(element.Names) == 0 {
			elements = append(elements, exprText(r.fset, element.Type))
		}
	}
	sort.Strings(elements)
	text := "interface"
	if len(elements) > 0 {
		text += "{" + strings.Join(elements, "; ") + "}"
	}
	if r.isSealed(body, 0) {
		return "sealed " + text
	}
	return text
}

// valueSource is what a constant or variable specification declares, after a constant group's
// implicit repetition: its type, its value expressions and the position in the group.
type valueSource struct {
	typeExpr ast.Expr
	values   []ast.Expr
	index    int
}

// readValues reads the exported constants and variables of a declaration group. A constant with
// no value repeats the previous specification's type and values with its own `iota`.
func (r *reader) readValues(decl *ast.GenDecl) {
	kind := "variable"
	if decl.Tok == token.CONST {
		kind = "constant"
	}
	var previous valueSource
	for index, spec := range decl.Specs {
		valueSpec := spec.(*ast.ValueSpec)
		source := valueSource{typeExpr: valueSpec.Type, values: valueSpec.Values, index: index}
		if decl.Tok == token.CONST && len(valueSpec.Values) == 0 {
			source.typeExpr, source.values = previous.typeExpr, previous.values
		} else if decl.Tok == token.CONST {
			previous = source
		}
		for position, name := range valueSpec.Names {
			if name.IsExported() {
				r.emit(r.valueSymbol(kind, name.Name, source, position))
			}
		}
	}
}

// valueSymbol builds the symbol of one constant or variable. Its text is the type, then
// `= value` when there is a value; an `iota` value is followed by its position, `[iota=N]`.
func (r *reader) valueSymbol(kind string, name string, source valueSource, position int) symbol {
	sym := symbol{Kind: kind, Path: r.qualify(name)}
	var parts []string
	if source.typeExpr != nil {
		parts = append(parts, exprText(r.fset, source.typeExpr))
		sym.IsNullable = kind == "variable" && isNilable(source.typeExpr, r.named, 0)
	}
	if position < len(source.values) {
		value := source.values[position]
		text := "= " + exprText(r.fset, value)
		if mentionsIota(value) {
			text += " [iota=" + strconv.Itoa(source.index) + "]"
		}
		parts = append(parts, text)
	}
	sym.TypeText = strings.Join(parts, " ")
	return sym
}

// mentionsIota says whether a constant expression uses `iota`.
func mentionsIota(expr ast.Expr) bool {
	found := false
	ast.Inspect(expr, func(node ast.Node) bool {
		if ident, isIdent := node.(*ast.Ident); isIdent && ident.Name == "iota" {
			found = true
		}
		return !found
	})
	return found
}
