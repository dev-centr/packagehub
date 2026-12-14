/**
 * A small KDL parser (KDL 2.0, with KDL 1.0 leniency for bare true/false/null and r"raw" strings).
 * Covers what subscriptions.kdl needs: nodes, arguments, properties, children, type annotations
 * (parsed and kept on nodes, ignored on values), comments (//, nested /* *\/, slashdash /-),
 * quoted, raw and multi-line strings, numbers and #keywords.
 */
export type KdlValue = string | number | boolean | null;

export interface KdlNode {
  name: string;
  type?: string;
  args: KdlValue[];
  props: Record<string, KdlValue>;
  children: KdlNode[];
  line: number;
}

export class KdlParseError extends Error {
  constructor(
    message: string,
    readonly line: number,
    readonly column: number,
  ) {
    super(`line ${line}, column ${column}: ${message}`);
    this.name = "KdlParseError";
  }
}

export function parseKdl(text: string): KdlNode[] {
  return new Parser(text.replace(/^\uFEFF/, "")).document();
}

const NEWLINE = /[\n\r\u0085\u000B\u000C\u2028\u2029]/;
const SPACE = /[ \t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF]/;
const NON_IDENT = new Set([..."\\/(){}[];=\"#"]);
const isNewline = (c: string | undefined) => c !== undefined && NEWLINE.test(c);
const isSpace = (c: string | undefined) => c !== undefined && SPACE.test(c);
const isIdentChar = (c: string | undefined) =>
  c !== undefined && !isSpace(c) && !isNewline(c) && !NON_IDENT.has(c) && c.charCodeAt(0) > 0x20 && c !== "\u007F";

type Token = { kind: "string" | "ident"; value: string } | { kind: "value"; value: KdlValue };

class Parser {
  private i = 0;
  constructor(private readonly s: string) {}

  document(): KdlNode[] {
    return this.nodes(false);
  }

  private err(message: string, at = this.i): KdlParseError {
    const before = this.s.slice(0, at);
    const line = before.split("\n").length;
    const column = at - before.lastIndexOf("\n");
    return new KdlParseError(message, line, column);
  }

  private lineAt(at: number): number {
    return this.s.slice(0, at).split("\n").length;
  }

  private peek(o = 0): string | undefined {
    return this.s[this.i + o];
  }

  private startsWith(t: string): boolean {
    return this.s.startsWith(t, this.i);
  }

  /** Spaces, block comments and line continuations; stops at newlines. */
  private skipInline(): void {
    for (;;) {
      const c = this.peek();
      if (isSpace(c)) {
        this.i++;
      } else if (this.startsWith("/*")) {
        this.skipBlockComment();
      } else if (c === "\\") {
        const save = this.i;
        this.i++;
        while (isSpace(this.peek())) this.i++;
        if (this.startsWith("//")) this.skipLineComment();
        if (this.startsWith("\r\n")) this.i += 2;
        else if (isNewline(this.peek())) this.i++;
        else if (this.peek() !== undefined) {
          this.i = save;
          throw this.err("a line continuation (\\) must be followed by a newline");
        }
      } else {
        return;
      }
    }
  }

  private skipBlockComment(): void {
    const start = this.i;
    let depth = 0;
    do {
      if (this.startsWith("/*")) {
        depth++;
        this.i += 2;
      } else if (this.startsWith("*/")) {
        depth--;
        this.i += 2;
      } else if (this.i >= this.s.length) {
        throw this.err("unterminated block comment", start);
      } else {
        this.i++;
      }
    } while (depth > 0);
  }

  private skipLineComment(): void {
    while (this.i < this.s.length && !isNewline(this.s[this.i])) this.i++;
  }

  /** Whitespace, newlines, comments and semicolons between nodes. */
  private skipLineSpace(): void {
    for (;;) {
      this.skipInline();
      const c = this.peek();
      if (isNewline(c) || c === ";") this.i++;
      else if (this.startsWith("//")) this.skipLineComment();
      else return;
    }
  }

  private nodes(inBlock: boolean): KdlNode[] {
    const out: KdlNode[] = [];
    for (;;) {
      this.skipLineSpace();
      const c = this.peek();
      if (c === undefined) {
        if (inBlock) throw this.err("missing closing }");
        return out;
      }
      if (c === "}") {
        if (!inBlock) throw this.err("unexpected }");
        return out;
      }
      let dropped = false;
      if (this.startsWith("/-")) {
        this.i += 2;
        dropped = true;
        this.skipLineSpace();
      }
      const node = this.node();
      if (!dropped) out.push(node);
    }
  }

  private node(): KdlNode {
    const line = this.lineAt(this.i);
    const type = this.maybeType();
    const start = this.i;
    const tok = this.token();
    if (tok.kind === "value") throw this.err("a node name must be a string or identifier", start);
    const node: KdlNode = { name: tok.value, args: [], props: {}, children: [], line };
    if (type !== undefined) node.type = type;
    let hasChildren = false;
    for (;;) {
      const before = this.i;
      this.skipInline();
      const spaced = this.i > before;
      const c = this.peek();
      if (c === undefined) return node;
      if (isNewline(c) || c === ";") {
        this.i++;
        return node;
      }
      if (this.startsWith("//")) {
        this.skipLineComment();
        return node;
      }
      if (c === "}") return node;
      let dropped = false;
      if (this.startsWith("/-")) {
        if (!spaced) throw this.err("expected whitespace before /-");
        this.i += 2;
        dropped = true;
        this.skipLineSpace();
      }
      if (this.peek() === "{") {
        this.i++;
        const kids = this.nodes(true);
        this.i++;
        if (!dropped) {
          if (hasChildren) throw this.err("a node can have only one children block");
          node.children = kids;
          hasChildren = true;
        }
        continue;
      }
      if (!spaced && !dropped) throw this.err("expected whitespace between entries");
      if (hasChildren && !dropped) throw this.err("arguments and properties must come before the children block");
      this.entry(node, dropped);
    }
  }

  private entry(node: KdlNode, dropped: boolean): void {
    this.maybeType();
    const start = this.i;
    const first = this.token();
    const save = this.i;
    this.skipInline();
    if (this.peek() === "=") {
      if (first.kind === "value") throw this.err("a property key must be a string or identifier", start);
      this.i++;
      this.skipInline();
      this.maybeType();
      const vstart = this.i;
      const v = this.token();
      const value = this.asValue(v, vstart);
      if (!dropped) node.props[first.value] = value;
      return;
    }
    this.i = save;
    const value = this.asValue(first, start);
    if (!dropped) node.args.push(value);
  }

  private asValue(t: Token, at: number): KdlValue {
    if (t.kind === "string" || t.kind === "value") return t.value;
    // KDL 1.0 leniency: bare keywords.
    if (t.value === "true") return true;
    if (t.value === "false") return false;
    if (t.value === "null") return null;
    if (["inf", "-inf", "nan"].includes(t.value)) throw this.err(`use #${t.value} for that keyword`, at);
    return t.value;
  }

  private maybeType(): string | undefined {
    if (this.peek() !== "(") return undefined;
    this.i++;
    this.skipInline();
    const start = this.i;
    const t = this.token();
    if (t.kind === "value") throw this.err("a type annotation must be a string or identifier", start);
    this.skipInline();
    if (this.peek() !== ")") throw this.err("expected ) after type annotation");
    this.i++;
    this.skipInline();
    return t.value;
  }

  private token(): Token {
    const c = this.peek();
    if (c === undefined) throw this.err("unexpected end of input");
    if (c === '"') return { kind: "string", value: this.quoted() };
    if (c === "#") {
      if (this.peek(1) === '"' || this.peek(1) === "#") return { kind: "string", value: this.raw(0) };
      return { kind: "value", value: this.keyword() };
    }
    if (c === "r" && (this.peek(1) === '"' || (this.peek(1) === "#" && /^#+"/.test(this.s.slice(this.i + 1))))) {
      return { kind: "string", value: this.raw(1) };
    }
    const num = this.number();
    if (num !== undefined) return { kind: "value", value: num };
    const start = this.i;
    while (isIdentChar(this.peek())) this.i++;
    if (this.i === start) throw this.err(`unexpected character "${c}"`);
    return { kind: "ident", value: this.s.slice(start, this.i) };
  }

  private keyword(): KdlValue {
    const start = this.i;
    this.i++;
    while (isIdentChar(this.peek())) this.i++;
    const word = this.s.slice(start + 1, this.i);
    switch (word) {
      case "true":
        return true;
      case "false":
        return false;
      case "null":
        return null;
      case "inf":
        return Infinity;
      case "-inf":
        return -Infinity;
      case "nan":
        return NaN;
      default:
        throw this.err(`unknown keyword #${word}`, start);
    }
  }

  private number(): number | undefined {
    const rest = this.s.slice(this.i, this.i + 400);
    const m =
      /^[+-]?(0x[0-9a-fA-F][0-9a-fA-F_]*|0o[0-7][0-7_]*|0b[01][01_]*|[0-9][0-9_]*(\.[0-9][0-9_]*)?([eE][+-]?[0-9][0-9_]*)?)/.exec(
        rest,
      );
    if (!m) return undefined;
    const after = rest[m[0].length];
    if (isIdentChar(after)) {
      if (/^[+-]?[0-9]/.test(rest)) throw this.err("invalid number");
      return undefined;
    }
    this.i += m[0].length;
    const raw = m[0].replace(/_/g, "");
    const neg = raw.startsWith("-");
    const unsigned = raw.replace(/^[+-]/, "");
    let n: number;
    if (unsigned.startsWith("0x")) n = parseInt(unsigned.slice(2), 16);
    else if (unsigned.startsWith("0o")) n = parseInt(unsigned.slice(2), 8);
    else if (unsigned.startsWith("0b")) n = parseInt(unsigned.slice(2), 2);
    else n = Number(unsigned);
    return neg ? -n : n;
  }

  private quoted(): string {
    const start = this.i;
    if (this.startsWith('"""')) {
      this.i += 3;
      const end = this.s.indexOf('"""', this.i);
      if (end < 0) throw this.err("unterminated multi-line string", start);
      const body = this.s.slice(this.i, end);
      this.i += body.length + 3;
      return this.unescape(dedent(body, () => this.err("invalid multi-line string indentation", start)), start);
    }
    this.i++;
    let out = "";
    for (;;) {
      const c = this.peek();
      if (c === undefined) throw this.err("unterminated string", start);
      if (c === '"') {
        this.i++;
        return this.unescape(out, start);
      }
      if (c === "\\") {
        out += c + (this.peek(1) ?? "");
        this.i += 2;
        continue;
      }
      out += c;
      this.i++;
    }
  }

  private unescape(s: string, at: number): string {
    let out = "";
    for (let k = 0; k < s.length; k++) {
      const c = s[k];
      if (c !== "\\") {
        out += c;
        continue;
      }
      const e = s[++k];
      switch (e) {
        case "n": out += "\n"; break;
        case "r": out += "\r"; break;
        case "t": out += "\t"; break;
        case "\\": out += "\\"; break;
        case '"': out += '"'; break;
        case "/": out += "/"; break;
        case "b": out += "\b"; break;
        case "f": out += "\f"; break;
        case "s": out += " "; break;
        case "u": {
          const m = /^\{([0-9a-fA-F]{1,6})\}/.exec(s.slice(k + 1));
          if (!m) throw this.err("invalid \\u escape", at);
          out += String.fromCodePoint(parseInt(m[1], 16));
          k += m[0].length;
          break;
        }
        default:
          if (isSpace(e) || isNewline(e)) {
            while (k + 1 < s.length && (isSpace(s[k + 1]) || isNewline(s[k + 1]))) k++;
            break;
          }
          throw this.err(`invalid escape \\${e ?? ""}`, at);
      }
    }
    return out;
  }

  private raw(prefix: number): string {
    const start = this.i;
    this.i += prefix;
    let hashes = 0;
    while (this.peek() === "#") {
      hashes++;
      this.i++;
    }
    if (this.peek() !== '"') throw this.err("expected \" in raw string", start);
    const multi = this.startsWith('"""');
    this.i += multi ? 3 : 1;
    const close = (multi ? '"""' : '"') + "#".repeat(hashes);
    const end = this.s.indexOf(close, this.i);
    if (end < 0) throw this.err("unterminated raw string", start);
    const body = this.s.slice(this.i, end);
    this.i = end + close.length;
    return multi ? dedent(body, () => this.err("invalid multi-line string indentation", start)) : body;
  }
}

/** KDL 2 multi-line strings: drop the first newline and the last line, and strip the last line's indent from every line. */
function dedent(body: string, fail: () => Error): string {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  if (lines.length < 2 || lines[0].trim() !== "") throw fail();
  const last = lines[lines.length - 1];
  if (last.trim() !== "") throw fail();
  const content = lines.slice(1, -1);
  return content
    .map((l) => {
      if (l.trim() === "") return "";
      if (!l.startsWith(last)) throw fail();
      return l.slice(last.length);
    })
    .join("\n");
}
