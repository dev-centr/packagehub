// A small reader for the KDL subset used by seed/libraries.kdl:
// nodes with string/number/boolean arguments, key=value properties and { } children,
// "//" line comments, one node per line or separated by ";".
export function parseKdl(text) {
  let i = 0;
  const s = text;
  const ws = () => {
    for (;;) {
      while (i < s.length && /[ \t\r]/.test(s[i])) i++;
      if (s.startsWith("//", i)) {
        while (i < s.length && s[i] !== "\n") i++;
        continue;
      }
      if (s.startsWith("/*", i)) {
        const end = s.indexOf("*/", i + 2);
        i = end < 0 ? s.length : end + 2;
        continue;
      }
      break;
    }
  };
  const str = () => {
    i++;
    let out = "";
    while (i < s.length && s[i] !== '"') {
      if (s[i] === "\\") {
        i++;
        const c = s[i++];
        out += c === "n" ? "\n" : c === "t" ? "\t" : c;
      } else out += s[i++];
    }
    if (s[i] !== '"') throw new Error("unterminated string");
    i++;
    return out;
  };
  const bare = () => {
    const start = i;
    while (i < s.length && !/[\s{};=]/.test(s[i])) i++;
    return s.slice(start, i);
  };
  const value = () => {
    if (s[i] === '"') return str();
    const word = bare();
    if (word === "#true" || word === "true") return true;
    if (word === "#false" || word === "false") return false;
    if (word === "#null" || word === "null") return null;
    if (/^-?\d+(\.\d+)?$/.test(word)) return Number(word);
    return word;
  };
  const nodes = (closing) => {
    const list = [];
    for (;;) {
      ws();
      if (i >= s.length) {
        if (closing) throw new Error("missing }");
        return list;
      }
      if (s[i] === "\n" || s[i] === ";") { i++; continue; }
      if (s[i] === "}") {
        if (!closing) throw new Error("unexpected } at " + i);
        i++;
        return list;
      }
      const name = s[i] === '"' ? str() : bare();
      const node = { name, args: [], props: {}, children: [] };
      for (;;) {
        ws();
        if (i >= s.length || s[i] === "\n" || s[i] === ";" || s[i] === "}") break;
        if (s[i] === "{") { i++; node.children = nodes(true); continue; }
        const v = value();
        if (s[i] === "=" && typeof v === "string") { i++; node.props[v] = value(); }
        else node.args.push(v);
      }
      list.push(node);
    }
  };
  return nodes(false);
}
