import { parseCdl } from "../compiler";
import { sapParserServices } from "../sap-plugin";
import { scan } from "../scanner";
import type { CSN } from "../types/cds";

interface Position {
  line: number;
  column: number;
}

export interface Comment {
  type: "Line" | "Block";
  value: string;
  range: [number, number];
  loc: { start: Position; end: Position };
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
  const csn = parseCdl(code, options.filePath);
  const lineStarts = computeLineStarts(code);
  return {
    ast: {
      type: "Program",
      body: [],
      sourceType: "module",
      range: [0, code.length],
      loc: { start: { line: 1, column: 0 }, end: toLoc(code.length, lineStarts) },
      tokens: [],
      comments: findComments(code, lineStarts),
    },
    services: { ...sapParserServices(code, options), csn } satisfies CdsParserServices,
    scopeManager: null,
    visitorKeys: { Program: [] },
  };
}

function computeLineStarts(code: string): number[] {
  const starts = [0];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function toLoc(offset: number, lineStarts: number[]): Position {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (lineStarts[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return { line: low + 1, column: offset - lineStarts[low] };
}

/** The comments of a CDS file in the form ESLint reads `eslint-disable` from. */
export function findComments(code: string, lineStarts = computeLineStarts(code)): Comment[] {
  return scan(code)
    .filter((token) => token.type === "LineComment" || token.type === "BlockComment")
    .map(({ type, value, start, end }) => ({
      type: type === "LineComment" ? "Line" : "Block",
      value,
      range: [start, end],
      loc: { start: toLoc(start, lineStarts), end: toLoc(end, lineStarts) },
    }));
}

export default { meta: { name: "cds" }, parseForESLint };
