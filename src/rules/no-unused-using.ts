import type { Rule } from "eslint";
import type { CSN } from "../types/cds";
import { docsUrl, getCsn } from "./utils";

/** One imported name of a `using` statement. */
interface Import {
  /** The full name, such as `sap.common.Languages`. */
  name: string;
  /** The local name, from `as` or the last segment. */
  alias: string;
  line: number;
  column: number;
  length: number;
}

interface Token {
  text: string;
  line: number;
  column: number;
  /** The column after the token. Tokens never span lines. */
  endColumn: number;
  /** Identifiers, including `![delimited]` ones. */
  word: boolean;
}

/**
 * Reports names imported with `using` that the file never uses. They make a model look as if it
 * depends on files it doesn't need.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow names imported with using that the file doesn't use",
      recommended: false,
      url: docsUrl("no-unused-using"),
    },
    messages: {
      unusedUsing: "'{{alias}}' is imported but never used. Remove it from the using statement.",
    },
    schema: [],
  },

  create(context) {
    const csn = getCsn(context);
    if (!csn) return {};

    return {
      Program() {
        const imports = scanUsings(context.sourceCode.text);
        if (!imports.length) return;
        const { names, raw } = collectReferences(csn);
        const used = (target: Set<string>, name: string) =>
          [...target].some((reference) => reference === name || reference.startsWith(`${name}.`));
        for (const item of imports) {
          if (used(names, item.name) || used(raw, item.alias)) continue;
          context.report({
            loc: {
              start: { line: item.line, column: item.column },
              end: { line: item.line, column: item.column + item.length },
            },
            messageId: "unusedUsing",
            data: { alias: item.alias },
          });
        }
      },
    };
  },
};

/**
 * Names the model refers to. The parser resolves imported names to their full names in types,
 * targets, includes, sources and `annotate`/`extend`. Paths in annotations keep the local name,
 * so they are collected separately.
 */
function collectReferences(csn: CSN): { names: Set<string>; raw: Set<string> } {
  const names = new Set<string>();
  const raw = new Set<string>();
  const visit = (node: unknown, key?: string): void => {
    if (typeof node === "string") {
      if (key && ["type", "target", "annotate", "extend", "includes", "targetAspect"].includes(key)) names.add(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((child) => visit(child, key));
      return;
    }
    if (!node || typeof node !== "object") return;
    const object = node as Record<string, unknown>;
    if (Array.isArray(object.ref) && object.ref.length) {
      const first = object.ref[0] as string | { id: string };
      names.add(typeof first === "string" ? first : first.id);
    }
    if (typeof object["="] === "string") raw.add(object["="]);
    for (const [childKey, child] of Object.entries(object)) visit(child, childKey);
  };
  visit(csn.definitions);
  visit(csn.extensions);
  return { names, raw };
}

/** Finds the names imported by `using` statements, like `using { a.B as C, D } from './x';`. */
export function scanUsings(code: string): Import[] {
  const tokens = tokenize(code);
  const imports: Import[] = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.text === "{" || token.text === "(") depth++;
    else if (token.text === "}" || token.text === ")") depth--;
    if (depth !== 0 || !token.word || token.text.toLowerCase() !== "using") continue;
    const previous = tokens[i - 1]?.text;
    if (previous !== undefined && previous !== ";" && previous !== "}") continue;

    let j = i + 1;
    const readImport = (): boolean => {
      const start = tokens[j];
      if (!start?.word) return false;
      const segments = [start.text];
      let end = start;
      j++;
      while (tokens[j]?.text === "." && tokens[j + 1]) {
        if (!tokens[j + 1].word) return false; // `using { a.* }` and other forms we don't know
        segments.push(tokens[j + 1].text);
        end = tokens[j + 1];
        j += 2;
      }
      let alias = segments[segments.length - 1];
      if (tokens[j]?.word && tokens[j].text.toLowerCase() === "as" && tokens[j + 1]?.word) {
        alias = tokens[j + 1].text;
        end = tokens[j + 1];
        j += 2;
      }
      imports.push({
        name: segments.join("."),
        alias,
        line: start.line,
        column: start.column,
        length: (end.line === start.line ? end.endColumn : start.endColumn) - start.column,
      });
      return true;
    };

    if (tokens[j]?.text === "{") {
      j++;
      while (j < tokens.length && tokens[j].text !== "}") {
        if (!readImport()) break;
        if (tokens[j]?.text === ",") j++;
      }
    } else if (!(tokens[j]?.word && tokens[j].text.toLowerCase() === "from")) {
      readImport();
    }
  }
  return imports;
}

const WORD = /[\p{L}\p{N}_$]+/uy;

/** Splits CDS source into words and punctuation, skipping comments and strings. */
function tokenize(code: string): Token[] {
  const tokens: Token[] = [];
  let line = 1;
  let lineStart = 0;
  let i = 0;
  const advanceTo = (end: number) => {
    for (; i < end; i++) {
      if (code[i] === "\n") {
        line++;
        lineStart = i + 1;
      }
    }
  };
  while (i < code.length) {
    const c = code[i];
    const rest = code.slice(i, i + 3);
    if (/\s/.test(c)) {
      advanceTo(i + 1);
    } else if (rest.startsWith("//")) {
      const end = code.indexOf("\n", i);
      advanceTo(end === -1 ? code.length : end);
    } else if (rest.startsWith("/*")) {
      const end = code.indexOf("*/", i + 2);
      advanceTo(end === -1 ? code.length : end + 2);
    } else if (c === "'" || c === '"' || c === "`") {
      const fence = rest === "```" ? "```" : c;
      let end = i + fence.length;
      while (end < code.length && !code.startsWith(fence, end)) {
        if (fence === c && c !== "`" && code[end] === c && code[end + 1] === c) end++;
        end++;
      }
      const column = i - lineStart;
      tokens.push({ text: "''", line, column, endColumn: column + 1, word: false });
      advanceTo(Math.min(end + fence.length, code.length));
    } else if (rest.startsWith("![")) {
      let end = i + 2;
      while (end < code.length && !(code[end] === "]" && code[end + 1] !== "]")) end += code[end] === "]" ? 2 : 1;
      const column = i - lineStart;
      tokens.push({ text: code.slice(i + 2, end).replace(/]]/g, "]"), line, column, endColumn: column + end + 1 - i, word: true });
      advanceTo(end + 1);
    } else if (/[\p{L}_$]/u.test(c)) {
      WORD.lastIndex = i;
      const word = (WORD.exec(code) as RegExpExecArray)[0];
      const column = i - lineStart;
      tokens.push({ text: word, line, column, endColumn: column + word.length, word: true });
      advanceTo(i + word.length);
    } else {
      const column = i - lineStart;
      tokens.push({ text: c, line, column, endColumn: column + 1, word: false });
      advanceTo(i + 1);
    }
  }
  return tokens;
}

export default rule;
