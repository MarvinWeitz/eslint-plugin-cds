import * as path from "path";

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

let cached: CdsCompiler | undefined;

/**
 * Loads `@sap/cds-compiler` through the `@sap/cds` of the linted project, so the model is parsed
 * with the same compiler the app builds with. Falls back to the copy next to this plugin.
 */
export function loadCompiler(): CdsCompiler {
  if (cached) return cached;
  const attempts: string[][] = [[process.cwd()], [__dirname]];
  for (const paths of attempts) {
    try {
      const cdsPackage = require.resolve("@sap/cds/package.json", { paths });
      const compilerPath = require.resolve("@sap/cds-compiler", {
        paths: [path.dirname(cdsPackage)],
      });
      cached = require(compilerPath) as CdsCompiler;
      return cached;
    } catch {
      // try the next location
    }
  }
  throw new Error(
    "Cannot find @sap/cds. Install it in your project: npm install --save-dev @sap/cds",
  );
}
