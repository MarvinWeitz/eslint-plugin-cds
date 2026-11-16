import type { CSN } from "../types/cds";
import { loadCompiler, type CompilerMessage } from "../compiler";

interface Comment {
  type: "Line" | "Block";
  value: string;
  range: [number, number];
  loc: { start: { line: number; column: number }; end: { line: number; column: number } };
}

/** What the parser hands to the rules through `context.sourceCode.parserServices`. */
export interface CdsParserServices {
  csn: CSN;
}

/**
 * ESLint parser for CDS files. Parses the file with `@sap/cds-compiler` (without resolving
 * `using` imports) and returns an empty JavaScript program, the parsed model as parser services
 * and the file's comments, so `eslint-disable` comments work in CDS files.
 */
export function parseForESLint(code: string, options: { filePath?: string } = {}) {
  const filename = options.filePath ?? "<input>.cds";
  const messages: CompilerMessage[] = [];
  let csn: CSN;
  try {
    csn = loadCompiler().parse.cdl(code, filename, { messages }) as CSN;
  } catch (error) {
    throw toParseError(error, messages);
  }

  const lineStarts = computeLineStarts(code);
  const lastLine = lineStarts.length;
  return {
    ast: {
      type: "Program",
      body: [],
      sourceType: "module",
      range: [0, code.length],
      loc: {
        start: { line: 1, column: 0 },
        end: { line: lastLine, column: code.length - lineStarts[lastLine - 1] },
      },
      tokens: [],
      comments: scanComments(code, lineStarts),
    },
    services: { csn } satisfies CdsParserServices,
    scopeManager: null,
    visitorKeys: { Program: [] },
  };
}

function toParseError(error: unknown, messages: CompilerMessage[]): Error {
  const first = messages.find((m) => m.severity === "Error");
  if (!first) return error instanceof Error ? error : new Error(String(error));
  const parseError = new Error(first.message) as Error & { lineNumber?: number; column?: number };
  parseError.lineNumber = first.$location?.line ?? 1;
  parseError.column = first.$location?.col ?? 1;
  return parseError;
}

function computeLineStarts(code: string): number[] {
  const starts = [0];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function toLoc(offset: number, lineStarts: number[]) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (lineStarts[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return { line: low + 1, column: offset - lineStarts[low] };
}

/** Finds `//` and `/* *\/` comments, skipping strings and delimited identifiers. */
export function scanComments(code: string, lineStarts = computeLineStarts(code)): Comment[] {
  const comments: Comment[] = [];
  const push = (type: Comment["type"], start: number, end: number, value: string) =>
    comments.push({
      type,
      value,
      range: [start, end],
      loc: { start: toLoc(start, lineStarts), end: toLoc(end, lineStarts) },
    });

  let i = 0;
  while (i < code.length) {
    const c = code[i];
    const next = code[i + 1];
    if (c === "/" && next === "/") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = code.length;
      const lineEnd = code[end - 1] === "\r" ? end - 1 : end;
      push("Line", i, lineEnd, code.slice(i + 2, lineEnd));
      i = end;
    } else if (c === "/" && next === "*") {
      const close = code.indexOf("*/", i + 2);
      const end = close === -1 ? code.length : close + 2;
      push("Block", i, end, code.slice(i + 2, close === -1 ? code.length : close));
      i = end;
    } else if (c === "'") {
      i = skipQuoted(code, i + 1, "'", true);
    } else if (c === '"') {
      i = skipQuoted(code, i + 1, '"', true);
    } else if (c === "`") {
      const fence = code.startsWith("```", i) ? "```" : "`";
      const close = code.indexOf(fence, i + fence.length);
      i = close === -1 ? code.length : close + fence.length;
    } else if (c === "!" && next === "[") {
      i = skipQuoted(code, i + 2, "]", true);
    } else {
      i++;
    }
  }
  return comments;
}

/** Returns the offset after the closing quote. A doubled quote is an escaped quote. */
function skipQuoted(code: string, from: number, quote: string, doubledEscapes: boolean): number {
  let i = from;
  while (i < code.length) {
    if (code[i] === "\n") return i;
    if (code[i] === quote) {
      if (doubledEscapes && code[i + 1] === quote) {
        i += 2;
        continue;
      }
      return i + 1;
    }
    i++;
  }
  return i;
}

export default { meta: { name: "cds" }, parseForESLint };
