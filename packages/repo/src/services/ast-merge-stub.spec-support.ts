import type { IMergeDeclaration } from '../interfaces/i-merge-declaration.js';
import type { ITree, ITreeRoot } from '../interfaces/i-tree.js';
import type { IMergeGrammar } from '../ports/merge-grammar.port.js';
import { AstMergeService } from './ast-merge.service.js';
import { DeclarationMergeService } from './declaration-merge.service.js';
import { MergeOutlineService } from './merge-outline.service.js';
import { MergePlacementService } from './merge-placement.service.js';
import { MergeSegmentService } from './merge-segment.service.js';

/** One non-empty line of a stub file. */
class StubLine {
  /** The line's first word. */
  readonly word: string;
  /** The line's second word. */
  readonly name: string;
  /** Where the text ends. */
  readonly end: number;

  /**
   * @param indent - the whitespace before the line's text.
   * @param text - the line's text, trimmed.
   * @param start - where the text starts.
   */
  constructor(
    readonly indent: string,
    text: string,
    readonly start: number,
  ) {
    [this.word = '', this.name = ''] = text.split(' ');
    this.end = start + text.length;
  }
}

/** A parse of the stub language: the error flag and the declarations, members after their class. */
export class StubTree implements ITree {
  /**
   * @param rootNode - reports whether the parse failed.
   * @param declarations - the declarations found.
   */
  constructor(
    readonly rootNode: ITreeRoot,
    readonly declarations: IMergeDeclaration[],
  ) {}
}

/**
 * Builds a stub declaration keyed by kind and name.
 *
 * @param kind - the declaration's kind.
 * @param name - its name.
 * @param line - the line it spans from (to `end`).
 * @param end - where it ends.
 * @returns the declaration.
 */
function declare(kind: string, name: string, line: StubLine, end: number): IMergeDeclaration {
  return { key: `${kind} ${name}`, kind, name, start: line.start, end };
}

/** Reads a stub file line by line, holding the class it is inside. */
class StubParser {
  private readonly declarations: IMergeDeclaration[] = [];
  private members: IMergeDeclaration[] = [];
  private openClass: StubLine | null = null;
  private memberIndent: string | null = null;
  private hasError = false;

  /**
   * Reads one non-empty line.
   *
   * @param line - the line.
   */
  read(line: StubLine): void {
    if (this.openClass === null) {
      this.readTopLevel(line);
    } else if (line.word === '}') {
      this.declarations.push(
        declare('class', this.openClass.name, this.openClass, line.end),
        ...this.members,
      );
      this.openClass = null;
    } else {
      this.hasError ||=
        !['fn', 'run'].includes(line.word) || (this.memberIndent ?? line.indent) !== line.indent;
      this.memberIndent ??= line.indent;
      this.members.push(...(line.word === 'fn' ? [declare('fn', line.name, line, line.end)] : []));
    }
  }

  /**
   * Ends the file.
   *
   * @returns the parse; an unclosed class is an error.
   */
  finish(): StubTree {
    return new StubTree({ hasError: this.hasError || this.openClass !== null }, this.declarations);
  }

  /**
   * Reads a line outside any class.
   *
   * @param line - the line.
   */
  private readTopLevel(line: StubLine): void {
    this.hasError ||= line.word.startsWith('!');
    if (line.word === 'class') {
      [this.openClass, this.members, this.memberIndent] = [line, [], null];
    } else if (line.word === 'fn' || line.word === 'import') {
      this.declarations.push(declare(line.word, line.name, line, line.end));
    }
  }
}

/**
 * A line-based stub language, so the merge core is tested without a WASM grammar:
 * `import x` and `fn x ...` are top-level declarations; `class X {` opens a class whose lines up to
 * `}` are `fn` members or `run` statements, all at one indentation (as in Python); a line starting `!` is a syntax
 * error, as is an unclosed class; any other line is a statement, not a declaration.
 */
export class StubGrammar implements IMergeGrammar<StubTree> {
  readonly language = 'Stub';

  /**
   * Parses a stub file.
   *
   * @param source - the file's text.
   * @returns the parse.
   */
  parse(source: string): StubTree {
    const parser = new StubParser();
    let lineStart = 0;
    for (const line of source.split('\n')) {
      const text = line.trim();
      const indent = line.slice(0, line.length - line.trimStart().length);
      const start = lineStart + indent.length;
      lineStart += line.length + 1;
      if (text !== '') {
        parser.read(new StubLine(indent, text, start));
      }
    }
    return parser.finish();
  }

  /**
   * Lists the parse's declarations.
   *
   * @param tree - the parse.
   * @returns the declarations.
   */
  listDeclarations(tree: StubTree): IMergeDeclaration[] {
    return tree.declarations;
  }

  /**
   * Tells an import.
   *
   * @param declaration - a declaration.
   * @returns whether it is an `import` line.
   */
  isImport(declaration: IMergeDeclaration): boolean {
    return declaration.kind === 'import';
  }
}

/**
 * Joins lines into a file with a final newline.
 *
 * @param lines - the file's lines.
 * @returns the file's text.
 */
export function file(...lines: string[]): string {
  return `${lines.join('\n')}\n`;
}

/**
 * Builds the AST merge with its real collaborators.
 *
 * @returns the service.
 */
export function createAstMergeService(): AstMergeService {
  const outlines = new MergeOutlineService();
  return new AstMergeService(
    outlines,
    new DeclarationMergeService(outlines, new MergePlacementService(outlines)),
    new MergeSegmentService(outlines),
  );
}
