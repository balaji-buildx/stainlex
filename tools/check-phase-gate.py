# -*- coding: utf-8 -*-
"""Phase gate for the stainlex wiki (M3 task 201).

Reads the front matter of every `wiki/02-spec/f<n>-*.md` feature page and the index table in
`wiki/02-spec/index.md`, and prints one line per problem:

  1. STATUS MISMATCH  a page's `status` differs from its index row (or a page / row has no partner);
     PHASE MISMATCH   likewise for the Phase column; PHASE: a missing or non-numeric `phase`;
  2. SPECIFIED        a page of phase N or earlier is still `specified`;
  3. OPEN CRITERIA    a page of phase N or earlier that is not `built` has no `open_in_later_phase` list, or an
                      entry lacks `criterion`, `owner` or `reason`, or names no owner of phase N+1 or later.

N is the phase being closed: `--closing N`, default 1. At the phase 2 close (`--closing 2`) a phase 1 page
owned by "F46, phase 2" fails, because nothing of phase 2 or earlier may still own open work.

An owner "names a later phase" when every comma-separated token of it is exactly `phase M` (M > N) or an
`F<n>` whose own page is `phase: M` with M > N. Anything else in the cell (`M3`, `M3 (not phase 2)`,
`before phase 2 lands`) fails; a trailing ` # comment` is stripped first. An empty list on a page that is
not `built` counts as no list, because a page that is not built must name what is open.

`<feature>-status.md` companion pages and any page whose own `status` is `notes` (dated notes split from a
feature page to hold its line budget, such as `f22-python-m5a.md`) carry no status of their own and are skipped.

Usage: python tools/check-phase-gate.py              check the real wiki; exit 1 on any problem
       python tools/check-phase-gate.py --closing 2  the same for the close of phase 2
       python tools/check-phase-gate.py --self-test  run the fixtures and in-memory cases

Standard library only. The new optional front-matter key `open_in_later_phase` is a YAML list:

  open_in_later_phase:
    - criterion: Acceptance 4, output parity against a migrated SDK
      owner: F46, phase 2
      reason: needs `stainlex adopt`

Only that shape is read: a block list (dashes at any indent) of mappings whose `criterion`, `owner` and
`reason` values are single-line scalars on the key's own line. Flow mappings, block scalars (`>`, `|`),
wrapped or continuation lines and a value on the line after its key are reported as
"unparsable `open_in_later_phase`", never read as an empty list.
"""
import io
import os
import re
import sys
import tempfile

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SPEC = os.path.join(ROOT, "wiki", "02-spec")
FIXTURES = os.path.join(ROOT, "tools", "fixtures", "phase-gate")
OPEN_KEY = "open_in_later_phase"
NOTES_STATUS = "notes"
ENTRY_KEYS = ("criterion", "owner", "reason")
FEATURE_FILE = re.compile(r"^f\d+-")
INDEX_ROW = re.compile(r"^\|\s*\*\*F(\d+)\*\*\s*\|\s*\[[^\]]*\]\(([^)]+)\)\s*\|[^|]*\|\s*(\d+)\s*\|\s*([\w-]+)\s*\|")


def unquote(value):
    """Reduces a single-line YAML scalar: a quoted one loses its quotes, a plain one its ` # comment`."""
    value = value.strip()
    if value[:1] in ('"', "'"):
        end = value.find(value[0], 1)
        return value[1:end] if end > 0 else value
    return re.sub(r"\s+#.*$", "", value).strip()


def read_text(path):
    """Reads a UTF-8 file, tolerating a byte-order mark."""
    with io.open(path, encoding="utf-8-sig") as handle:
        return handle.read()


def front_matter(text):
    """Returns the lines between the leading `---` fences, or [] when there is no front matter."""
    lines = text.replace("\r\n", "\n").split("\n")
    if not lines or lines[0].strip() != "---":
        return []
    for end in range(1, len(lines)):
        if lines[end].strip() == "---":
            return lines[1:end]
    return []


def scalar(lines, key):
    """Returns the unquoted value of a top-level `key: value` front-matter line, or None."""
    for line in lines:
        m = re.match(r"^%s:\s*(.*)$" % key, line)
        if m:
            return unquote(m.group(1))
    return None


def parse_open_list(lines):
    """Parses `open_in_later_phase` from front-matter lines.

    Returns (entries, error): entries is None when the key is absent, else a list of dicts (empty for
    `[]`); error is a message for any shape this reader does not support (see the module docstring)."""
    for i, line in enumerate(lines):
        m = re.match(r"^%s:\s*(.*)$" % OPEN_KEY, line)
        if not m:
            continue
        inline = unquote(m.group(1))
        if inline:
            return ([], None) if inline == "[]" else (None, "value on the key line")
        entries = []
        for item in lines[i + 1:]:
            if not item.strip():
                continue
            if not item.startswith((" ", "\t", "- ")):
                break
            kv = re.match(r"^\s*(- )?([A-Za-z_]+):[ \t]*(.*)$", item)
            if not kv or kv.group(2) not in ENTRY_KEYS or (not kv.group(1) and not entries):
                return None, "cannot read line %r" % item.strip()
            value = kv.group(3).strip()
            if not value or value[0] in ">|{[&*!":
                return None, "key %s needs a single-line scalar on its own line" % kv.group(2)
            if kv.group(1):
                entries.append({})
            entries[-1][kv.group(2)] = unquote(value)
        return entries, None
    return None, None


def load_pages(directory, ext):
    """Maps file name to {id, status, phase, open, open_error} for every `f<n>-*` feature page."""
    pages = {}
    for name in sorted(os.listdir(directory)):
        if not (FEATURE_FILE.match(name) and name.endswith(ext)) or name.endswith("-status" + ext):
            continue
        fm = front_matter(read_text(os.path.join(directory, name)))
        if scalar(fm, "status") == NOTES_STATUS:
            continue
        entries, error = parse_open_list(fm)
        pages[name] = {"id": scalar(fm, "id"), "status": scalar(fm, "status"),
                       "phase": scalar(fm, "phase"), "open": entries, "open_error": error}
    return pages


def load_index(path):
    """Maps page file name to (phase, status) from the index table rows."""
    rows = {}
    for line in read_text(path).split("\n"):
        m = INDEX_ROW.match(line)
        if m:
            rows[m.group(2)] = (m.group(3), m.group(4))
    return rows


def names_later_phase(owner, pages, closing=1):
    """True when every comma-separated owner token is `phase M` (M > closing) or an F-page of such a phase."""
    later = {p["id"] for p in pages.values() if (p["phase"] or "").isdigit() and int(p["phase"]) > closing}
    for token in (t.strip() for t in owner.split(",")):
        phase = re.match(r"^phase\s*(\d+)$", token, re.I)
        if not (phase and int(phase.group(1)) > closing) and not (re.match(r"^F\d+$", token) and token in later):
            return False
    return True


def check_open_entries(name, page, pages, closing=1):
    """Problems of one non-built page's `open_in_later_phase` list."""
    if page["open_error"]:
        return ["%s: OPEN CRITERIA  unparsable `%s`: %s" % (name, OPEN_KEY, page["open_error"])]
    if not page["open"]:
        return ["%s: OPEN CRITERIA  status %s but no `%s` list" % (name, page["status"], OPEN_KEY)]
    problems = []
    for n, entry in enumerate(page["open"], 1):
        missing = [k for k in ENTRY_KEYS if not entry.get(k)]
        if missing:
            problems.append("%s: OPEN CRITERIA  entry %d lacks %s" % (name, n, ", ".join(missing)))
        elif not names_later_phase(entry["owner"], pages, closing):
            problems.append("%s: OPEN CRITERIA  entry %d owner %r names no owner of phase %d or later"
                            % (name, n, entry["owner"], closing + 1))
    return problems


def check_index_row(name, page, row):
    """Problems comparing one page's status and phase with its index row (phase, status)."""
    if row is None:
        return ["%s: STATUS MISMATCH  no index row" % name]
    problems = []
    if row[1] != page["status"]:
        problems.append("%s: STATUS MISMATCH  page %s, index %s" % (name, page["status"], row[1]))
    if row[0] != page["phase"]:
        problems.append("%s: PHASE MISMATCH  page %s, index %s" % (name, page["phase"], row[0]))
    return problems


def check(directory, index_path, ext=".md", closing=1):
    """Runs the checks for the close of phase `closing` and returns the problem lines."""
    pages = load_pages(directory, ext)
    rows = load_index(index_path)
    problems = []
    for name, page in pages.items():
        problems.extend(check_index_row(name, page, rows.get(name)))
        if not (page["phase"] or "").isdigit():
            problems.append("%s: PHASE  missing or not a number: %r" % (name, page["phase"]))
        elif int(page["phase"]) > closing:
            continue
        elif page["status"] == "specified":
            problems.append("%s: SPECIFIED  phase %s page is still specified" % (name, page["phase"]))
        elif page["status"] != "built":
            problems.extend(check_open_entries(name, page, pages, closing))
    for name in sorted(set(rows) - set(pages)):
        problems.append("%s: STATUS MISMATCH  index row has no page" % name)
    return problems


def open_block(owner, reason="needs the later feature", indent="  "):
    """Builds a front-matter `open_in_later_phase` block with one entry."""
    return "open_in_later_phase:\n%s- criterion: Acceptance 4\n%s  owner: %s\n%s  reason: %s\n" % (
        indent, indent, owner, indent, reason)


def run_case(pages, rows, closing=1):
    """Writes in-memory pages {name: (id, phase, status, extra front matter)} and index rows
    [(name, phase, status)] to a temporary directory and returns the problems found there when
    phase `closing` closes."""
    with tempfile.TemporaryDirectory() as d:
        for name, (fid, phase, status, extra) in pages.items():
            with io.open(os.path.join(d, name), "w", encoding="utf-8", newline="\n") as f:
                f.write("---\nid: %s\ntitle: T\nstatus: %s\nphase: %s\n%s---\n" % (fid, status, phase, extra))
        with io.open(os.path.join(d, "index.txt"), "w", encoding="utf-8", newline="\n") as f:
            f.write("".join("| **F1** | [T](%s) | core | %s | %s |\n" % row for row in rows))
        return check(d, os.path.join(d, "index.txt"), ".txt", closing)


def self_test():
    """Runs the fixture directories and in-memory cases; returns the exit code."""
    one = lambda status, extra, phase="1": {"f90-a.txt": ("F90", phase, status, extra)}
    row = lambda status="in-progress", phase="1": [("f90-a.txt", phase, status)]
    ip = "in-progress"
    cases = [
        ("owner phase 2", None, run_case(one(ip, open_block("phase 2")), row())),
        ("owner F-page", None, run_case(
            {**one(ip, open_block("F91, phase 3")), "f91-later.txt": ("F91", "2", "specified", "")},
            row() + [("f91-later.txt", "2", "specified")])),
        ("colon in reason", None, run_case(one(ip, open_block("phase 2", "see: raw 05")), row())),
        ("dash at indent 0", None, run_case(one(ip, open_block("phase 2", indent="")), row())),
        ("built needs no list", None, run_case(one("built", ""), row("built"))),
        ("unknown F-page", "names no owner", run_case(one(ip, open_block("F77")), row())),
        ("M3 (not phase 2)", "names no owner", run_case(one(ip, open_block("M3 (not phase 2)")), row())),
        ("before phase 2", "names no owner", run_case(one(ip, open_block("before phase 2 lands")), row())),
        ("M3 # phase 2", "names no owner", run_case(one(ip, open_block("M3 # phase 2")), row())),
        ("empty list", "no `open_in_later_phase` list", run_case(one(ip, "open_in_later_phase: []\n"), row())),
        ("no list", "no `open_in_later_phase` list", run_case(one(ip, ""), row())),
        ("missing keys", "lacks owner, reason", run_case(
            one(ip, "open_in_later_phase:\n  - criterion: A\n"), row())),
        ("flow mapping", "unparsable", run_case(
            one(ip, "open_in_later_phase:\n  - {criterion: a, owner: phase 2, reason: r}\n"), row())),
        ("block scalar", "unparsable", run_case(one(ip, open_block("phase 2", ">-")), row())),
        ("continuation line", "unparsable", run_case(
            one(ip, open_block("phase 2") + "    wrapped text\n"), row())),
        ("value on next line", "unparsable", run_case(
            one(ip, "open_in_later_phase:\n  - criterion:\n      A\n"), row())),
        ("phase 1 specified", "SPECIFIED", run_case(one("specified", ""), row("specified"))),
        ("notes page skipped", None, run_case(
            {**one("built", ""), "f90-b.txt": ("F90", "1", "notes", "")}, row("built"))),
        ("page without row", "no index row", run_case(one("built", ""), [])),
        ("row without page", "index row has no page", run_case({}, row())),
        ("status mismatch", "STATUS MISMATCH", run_case(one("built", ""), row())),
        ("phase mismatch", "PHASE MISMATCH", run_case(one("built", ""), row("built", "2"))),
        ("phase not a number", "PHASE  missing", run_case(one("built", "", "one"), row("built", "1"))),
    ]
    two = lambda status, extra, phase="2": {"f92-b.txt": ("F92", phase, status, extra)}
    row2 = lambda status="in-progress": [("f92-b.txt", "2", status)]
    cases += [
        ("closing 2, phase 2 page owned by phase 3", None, run_case(
            two(ip, open_block("phase 3")), row2(), 2)),
        ("closing 2, phase 2 page owned by phase 2", "names no owner of phase 3 or later", run_case(
            two(ip, open_block("phase 2")), row2(), 2)),
        ("closing 2, F21-shaped page owned by F46, phase 2", "names no owner of phase 3 or later", run_case(
            {**one(ip, open_block("F46, phase 2")), "f46-m.txt": ("F46", "2", ip, open_block("phase 3"))},
            row() + [("f46-m.txt", "2", ip)], 2)),
        ("closing 2, owner F-page of phase 3", None, run_case(
            {**two(ip, open_block("F43")), "f43-s.txt": ("F43", "3", "specified", "")},
            row2() + [("f43-s.txt", "3", "specified")], 2)),
        ("closing 2, phase 2 page specified", "SPECIFIED", run_case(two("specified", ""), row2("specified"), 2)),
        ("closing 2, phase 2 page built", None, run_case(two("built", ""), row2("built"), 2)),
        ("closing 2, phase 3 page not checked", None, run_case(
            two("specified", "", "3"), [("f92-b.txt", "3", "specified")], 2)),
        ("closing 1, phase 2 page not checked", None, run_case(two("specified", ""), row2("specified"))),
    ]
    expected = {"pass": None, "status-mismatch": "STATUS MISMATCH", "m3-owner": "names no owner"}
    for case, needle in expected.items():
        d = os.path.join(FIXTURES, case)
        cases.append(("fixture " + case, needle, check(d, os.path.join(d, "index.txt"), ".txt")))
    failed = 0
    for case, needle, problems in cases:
        ok = (not problems) if needle is None else any(needle in p for p in problems)
        print("  %-22s %s" % (case, "ok" if ok else "FAIL  got %s" % problems))
        failed += 0 if ok else 1
    print("SELF-TEST: %s" % ("PASS" if not failed else "%d case(s) failed" % failed))
    return 1 if failed else 0


def main():
    if "--self-test" in sys.argv[1:]:
        return self_test()
    args = sys.argv[1:]
    closing = 1
    if "--closing" in args:
        value = args[args.index("--closing") + 1:][:1]
        if not (value and value[0].isdigit()):
            print("usage: --closing <N>, N a phase number")
            return 2
        closing = int(value[0])
    problems = check(SPEC, os.path.join(SPEC, "index.md"), ".md", closing)
    for line in problems:
        print(line)
    print("RESULT: %s" % ("PASS" if not problems else "%d problem(s)" % len(problems)))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
