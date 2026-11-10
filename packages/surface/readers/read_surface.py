"""Reads the public surface of a Python SDK from its source, with the standard library's ast only.

Usage: python -I read_surface.py <sdk-directory>

It prints one canonical JSON document (sorted keys, no spaces, ASCII only, LF) of the neutral surface
model, `{"symbols": [...], "target": "python"}`, symbols sorted by path. A file that does not parse
makes it exit 1 with one JSON line on stderr naming the file, relative to the SDK directory with `/`.
Nothing the SDK holds is imported or run: it is read as data. Its helpers sit beside it in this directory.

Public means reachable from the package's `__init__.py`: its `__all__`, or without one every name it
defines or imports from inside the package. A submodule it exports is a namespace, followed in turn.
"""
import ast
import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # our own directory: `-I` leaves it off the path

from surface_ast import describe_type, last_name, inner_text, render_type
from surface_members import is_enum, member_symbols
from surface_modules import Package, Unreadable
from surface_signatures import callable_symbol, make_symbol


def assignment_symbol(path, decl):
    value, annotation = decl.node, decl.annotation
    value_kind = "constant" if decl.name.isupper() else "variable"
    if annotation is not None and not isinstance(annotation, str) and last_name(annotation) != "TypeAlias":
        text, nullable, _ = describe_type(annotation)
        return make_symbol(path, value_kind, render_type(text, nullable), False, nullable)
    is_type_expression = isinstance(value, (ast.Name, ast.Attribute, ast.Subscript)) or (
        isinstance(value, ast.BinOp) and isinstance(value.op, ast.BitOr))
    if annotation is not None or is_type_expression:
        text, nullable, _ = describe_type(value)
        return make_symbol(path, "typeAlias", render_type(text, nullable), False, nullable)
    return make_symbol(path, value_kind, type(value.value).__name__ if isinstance(value, ast.Constant) else "")


def export_symbol(package, path, decl):
    if decl.kind == "class":
        keywords = [f"{k.arg}={ast.unparse(k.value)}" for k in decl.node.keywords if k.arg]
        text = ", ".join([inner_text(b) for b in decl.node.bases] + keywords)
        return make_symbol(path, "enum" if is_enum(package, decl) else "class", text)
    if decl.kind == "func":
        return callable_symbol(path, "function", decl.node, False)
    if decl.kind == "module":
        return make_symbol(path, "namespace")
    if decl.kind == "external":
        return make_symbol(path, "typeAlias", decl.name)
    return assignment_symbol(path, decl)


def walk_exports(package, module, prefix, stack, found):
    for name in package.public_names(module):
        decl = package.resolve(module, name)
        if decl is None:
            raise Unreadable(module.file, 0, f"{module.file}: the public name {name} resolves to nothing the package holds")
        found.append((prefix + name, decl))
        if decl.kind == "module" and decl.module.parts not in stack:
            walk_exports(package, decl.module, f"{prefix}{name}.", stack + (decl.module.parts,), found)


def rank_owner(item):
    """A path ends in the declaration's own name first, then has fewer segments, then sorts first."""
    path, decl = item
    segments = path.split(".")
    return (segments[-1] != decl.declared_name(), len(segments), path)


def read_surface(base):
    package = Package(base)
    root = package.load((package.name,))
    found = []
    walk_exports(package, root, "", (root.parts,), found)
    owners = {}
    for path, decl in sorted(found, key=rank_owner):
        owners.setdefault(decl.identity(), path)
    symbols = []
    for path, decl in found:
        symbols.append(export_symbol(package, path, decl))
        if decl.kind == "class" and owners[decl.identity()] == path:
            symbols += member_symbols(package, path, decl)
    symbols.sort(key=lambda symbol: symbol["path"])
    for before, after in zip(symbols, symbols[1:]):
        if before["path"] == after["path"]:
            raise Unreadable("", 0, f"Two public symbols share the path {after['path']}.")
    return {"symbols": symbols, "target": "python"}


def main(argv):
    try:
        surface = read_surface(os.path.abspath(argv[1]))
    except Unreadable as error:
        sys.stderr.write(json.dumps({"path": error.path, "line": error.line, "message": str(error)}) + "\n")
        return 1
    sys.stdout.buffer.write((json.dumps(surface, sort_keys=True, separators=(",", ":")) + "\n").encode("ascii"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
