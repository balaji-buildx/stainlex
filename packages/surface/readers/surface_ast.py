"""Reads types the way they are written in annotations, and normalises them to one text each."""
import ast
import json


GENERICS = {"list": "List", "dict": "Dict", "tuple": "Tuple", "set": "Set", "frozenset": "FrozenSet", "type": "Type"}


MARKERS = {"Required", "NotRequired", "ClassVar"}


def flatten(body):
    """Yields the statements of a body, looking inside `if` and `try` (TYPE_CHECKING blocks)."""
    for statement in body:
        if isinstance(statement, ast.If):
            yield from flatten(statement.body + statement.orelse)
        elif isinstance(statement, ast.Try):
            yield from flatten(statement.body + [s for h in statement.handlers for s in h.body] + statement.orelse)
        else:
            yield statement


def last_name(node):
    if isinstance(node, ast.Name):
        return node.id
    return node.attr if isinstance(node, ast.Attribute) else None


def strip(node):
    """Unwraps a forward reference, `Annotated`, `Required`, `NotRequired` and `ClassVar`; returns (node, marker)."""
    marker = None
    while True:
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            try:
                node = ast.parse(node.value.strip(), mode="eval").body
                continue
            except SyntaxError:
                return node, marker
        head = last_name(node.value) if isinstance(node, ast.Subscript) else None
        if head in MARKERS or head == "Annotated":
            marker = head if head in MARKERS else marker
            node = node.slice.elts[0] if isinstance(node.slice, ast.Tuple) else node.slice
            continue
        return node, marker


def literal_text(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return json.dumps(node.value)
    return ast.unparse(node)


def elements(node):
    return node.elts if isinstance(node, ast.Tuple) else [node]


def union_members(node):
    node, _ = strip(node)
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.BitOr):
        return union_members(node.left) + union_members(node.right)
    head = last_name(node.value) if isinstance(node, ast.Subscript) else None
    if head == "Optional":
        return union_members(node.slice) + ["None"]
    if head == "Union":
        return [m for element in elements(node.slice) for m in union_members(element)]
    return [atom_text(node)]


def inner_text(node):
    return " | ".join(sorted(set(union_members(node))))


def atom_text(node):
    if isinstance(node, ast.Name):
        return GENERICS.get(node.id, node.id)
    if isinstance(node, ast.Attribute):
        return GENERICS.get(node.attr, node.attr)
    if isinstance(node, ast.Constant):
        return "None" if node.value is None else "..." if node.value is Ellipsis else literal_text(node)
    if isinstance(node, ast.List):
        return "[" + ", ".join(inner_text(e) for e in node.elts) + "]"
    if isinstance(node, ast.Subscript):
        if last_name(node.value) == "Literal":
            return "Literal[" + ", ".join(sorted({literal_text(e) for e in elements(node.slice)})) + "]"
        return atom_text(node.value) + "[" + ", ".join(inner_text(e) for e in elements(node.slice)) + "]"
    return ast.unparse(node)


def describe_type(node):
    """Returns (text, is_nullable, marker): a top-level None leaves the text and becomes the flag."""
    node, marker = strip(node)
    members = sorted(set(union_members(node)))
    is_nullable = "None" in members
    rest = [m for m in members if m != "None"]
    return (" | ".join(rest) if rest else "None"), is_nullable, marker


def render_type(text, is_nullable):
    return text + (" | None" if is_nullable and text != "None" else "")
