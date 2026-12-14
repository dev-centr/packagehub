import { describe, expect, it } from "vitest";
import { KdlParseError, parseKdl } from "../src/kdl";

describe("parseKdl", () => {
  it("parses nodes, arguments, properties and children", () => {
    const [n] = parseKdl('subscriptions version=1 {\n  subscribe publisher="a/b" {\n    events "x" "y"\n  }\n}\n');
    expect(n.name).toBe("subscriptions");
    expect(n.props.version).toBe(1);
    expect(n.children[0].props.publisher).toBe("a/b");
    expect(n.children[0].children[0].args).toEqual(["x", "y"]);
    expect(n.children[0].children[0].line).toBe(3);
  });

  it("handles keywords, numbers and KDL 1 bare booleans", () => {
    const [n] = parseKdl("n #true #false #null 0x1f -1_000 2.5e3 0b101 0o17 true null");
    expect(n.args).toEqual([true, false, null, 31, -1000, 2500, 5, 15, true, null]);
  });

  it("handles comments, slashdash and semicolons", () => {
    const nodes = parseKdl('// line\na 1 /* inline */ 2; b /- 3 4\n/- c { d }\ne /-{ x } { y }\n/* multi\n /* nested */ line */ f');
    expect(nodes.map((n) => n.name)).toEqual(["a", "b", "e", "f"]);
    expect(nodes[0].args).toEqual([1, 2]);
    expect(nodes[1].args).toEqual([4]);
    expect(nodes[2].children.map((c) => c.name)).toEqual(["y"]);
  });

  it("handles quoted, raw and multi-line strings", () => {
    const nodes = parseKdl([
      'a "tab\\there \\u{1F600} \\"q\\""',
      'b #"C:\\path "x""#',
      'c r"v1 raw"',
      'd """',
      '    one',
      '      two',
      '    """',
      'e "ws \\   ',
      '   continues"',
    ].join("\n"));
    expect(nodes[0].args[0]).toBe('tab\there \u{1F600} "q"');
    expect(nodes[1].args[0]).toBe('C:\\path "x"');
    expect(nodes[2].args[0]).toBe("v1 raw");
    expect(nodes[3].args[0]).toBe("one\n  two");
    expect(nodes[4].args[0]).toBe("ws continues");
  });

  it("supports line continuations and type annotations", () => {
    const [n] = parseKdl('(t)node 1 \\\n  key=(u8)2');
    expect(n.type).toBe("t");
    expect(n.args).toEqual([1]);
    expect(n.props.key).toBe(2);
  });

  it("reports errors with line numbers", () => {
    expect(() => parseKdl('a {\n b "unterminated\n')).toThrow(KdlParseError);
    try {
      parseKdl("a\nb {\nc\n");
    } catch (e) {
      expect((e as KdlParseError).line).toBeGreaterThanOrEqual(3);
      expect((e as Error).message).toMatch(/missing closing/);
    }
    expect(() => parseKdl("a }")).toThrow(/unexpected }/);
    expect(() => parseKdl("a #bogus")).toThrow(/unknown keyword/);
    expect(() => parseKdl('a "x""y"')).toThrow(/whitespace/);
  });
});
