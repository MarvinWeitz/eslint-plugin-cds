import * as path from "path";
import type { CSN } from "./types/cds";

/** The part of `@sap/cds-compiler` this plugin uses. */
export interface CdsCompiler {
  version(): string;
  parse: {
    cdl(source: string, filename: string, options: { messages: CompilerMessage[] }): unknown;
  };
}

export interface CompilerMessage {
  severity: "Error" | "Warning" | "Info" | "Debug";
  message: string;
  $location?: { line?: number; col?: number; endLine?: number; endCol?: number };
}

/** A CDS error with the properties ESLint reads the position from. Both start at 1. */
export type ParseError = Error & { lineNumber?: number; column?: number };

/** The compiler for each directory that was linted. */
const compilers = new Map<string, CdsCompiler>();

/**
 * Loads `@sap/cds-compiler` through the `@sap/cds` that the linted file's package uses, so the
 * model is parsed with the same compiler the app builds with. Falls back to the working directory
 * and then to the copy next to this plugin.
 */
export function loadCompiler(directory = process.cwd()): CdsCompiler {
  let compiler = compilers.get(directory);
  if (!compiler) {
    compiler = require(findCompiler([directory, process.cwd(), __dirname])) as CdsCompiler;
    compilers.set(directory, compiler);
  }
  return compiler;
}

function findCompiler(directories: string[]): string {
  for (const directory of directories) {
    try {
      const cdsPackage = require.resolve("@sap/cds/package.json", { paths: [directory] });
      return require.resolve("@sap/cds-compiler", { paths: [path.dirname(cdsPackage)] });
    } catch {
      // try the next directory
    }
  }
  throw new Error(
    "Cannot find @sap/cds. Install it in your project: npm install --save-dev @sap/cds",
  );
}

/** Parses a CDS file without resolving its `using` imports. Throws a `ParseError` at the first error. */
export function parseCdl(code: string, filePath = "<input>.cds"): CSN {
  const messages: CompilerMessage[] = [];
  const compiler = loadCompiler(path.dirname(path.resolve(filePath)));
  try {
    return compiler.parse.cdl(code, filePath, { messages }) as CSN;
  } catch (error) {
    const first = messages.find((message) => message.severity === "Error");
    if (!first) throw error;
    const parseError: ParseError = new Error(first.message);
    parseError.lineNumber = first.$location?.line ?? 1;
    parseError.column = first.$location?.col ?? 1;
    throw parseError;
  }
}
