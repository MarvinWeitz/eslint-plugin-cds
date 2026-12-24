import { scan, type Token } from "../scanner";
import type { CSN } from "../types/cds";
import { defineRule } from "./utils";

/** One imported name of a `using` statement. */
interface Import {
  /** The full name, such as `sap.common.Languages`. */
  name: string;
  /** The local name, from `as` or the last segment. */
  alias: string;
  start: number;
  end: number;
}

interface Using {
  imports: Import[];
  /** The file or package after `from`, as written with its quotes. */
  from?: string;
}

/**
 * Reports names imported with `using` that the file never uses. They make a model look as if it
 * depends on files it doesn't need.
 */
export default defineRule(
  "no-unused-using",
  {
    type: "suggestion",
    docs: {
      description: "Disallow names imported with using that the file doesn't use",
      recommended: false,
    },
    messages: {
      unusedUsing: "'{{alias}}' is imported but never used. Remove it from the using statement.",
      unusedFile:
        "'{{alias}}' is imported but never used, and nothing else is used from {{from}}. If the model needs that file, write \"using from {{from}};\". Otherwise remove the statement.",
    },
  },
  ({ model, sourceCode, report }) => {
    const { usings, words } = scanUsings(sourceCode.text);
    if (!usings.some(({ imports }) => imports.length)) return;

    const { names, raw } = collectReferences(model.csn);
    const isReferenced = (references: Set<string>, name: string) =>
      [...references].some((reference) => reference === name || reference.startsWith(`${name}.`));
    const all = usings.flatMap(({ imports }) => imports);
    const isUsed = ({ name, alias }: Import) => {
      if (!isReferenced(names, name) && !isReferenced(raw, alias)) return false;
      // The model only has full names, so the text tells which of several aliases is the used one
      return all.filter((other) => other.name === name).length === 1 || words.has(alias);
    };

    for (const { imports, from } of usings) {
      // Removing the last import from a file also removes what the file defines from the model
      const keepsFile = usings.some(
        (other) => other.from === from && (!other.imports.length || other.imports.some(isUsed)),
      );
      for (const item of imports.filter((candidate) => !isUsed(candidate))) {
        report({
          loc: { start: sourceCode.getLocFromIndex(item.start), end: sourceCode.getLocFromIndex(item.end) },
          messageId: from === undefined || keepsFile ? "unusedUsing" : "unusedFile",
          data: { alias: item.alias, from: from ?? "" },
        });
      }
    }
  },
);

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

/**
 * Finds the `using` statements, like `using { a.B as C, D } from './x';`, and the words in the rest
 * of the file.
 */
export function scanUsings(code: string): { usings: Using[]; words: Set<string> } {
  const tokens = scan(code).filter(({ type }) => type !== "LineComment" && type !== "BlockComment");
  const usings: Using[] = [];
  const words = new Set<string>();
  let depth = 0;
  let i = 0;

  /** Compares the source text, so a delimited name like `![from]` is not taken for the keyword. */
  const is = (token: Token | undefined, text: string) =>
    token !== undefined && code.slice(token.start, token.end).toLowerCase() === text;
  const readImport = (): Import | undefined => {
    const start = tokens[i];
    if (start?.type !== "Word") return undefined;
    const segments = [start.value];
    i++;
    while (is(tokens[i], ".") && tokens[i + 1]?.type === "Word") {
      segments.push(tokens[i + 1].value);
      i += 2;
    }
    let alias = segments[segments.length - 1];
    if (is(tokens[i], "as") && tokens[i + 1]?.type === "Word") {
      alias = tokens[i + 1].value;
      i += 2;
    }
    return { name: segments.join("."), alias, start: start.start, end: tokens[i - 1].end };
  };

  while (i < tokens.length) {
    const token = tokens[i];
    const previous = tokens[i - 1];
    i++;
    if (is(token, "{") || is(token, "(")) depth++;
    else if (is(token, "}") || is(token, ")")) depth--;
    const startsStatement = !previous || is(previous, ";") || is(previous, "}");
    if (depth !== 0 || !startsStatement || !is(token, "using")) {
      if (token.type === "Word") words.add(token.value);
      continue;
    }

    const using: Using = { imports: [] };
    if (is(tokens[i], "{")) {
      i++;
      while (i < tokens.length && !is(tokens[i], "}")) {
        const item = readImport();
        if (item) using.imports.push(item);
        else i++;
      }
      i++;
    } else if (!is(tokens[i], "from")) {
      const item = readImport();
      if (item) using.imports.push(item);
    }
    if (is(tokens[i], "from") && tokens[i + 1]?.type === "String") {
      using.from = tokens[i + 1].value;
      i += 2;
    }
    usings.push(using);
  }
  return { usings, words };
}
