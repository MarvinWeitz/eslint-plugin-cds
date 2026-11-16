import type { Rule, AST } from "eslint";
import type { CSN, Location } from "../types/cds";
import type { CdsParserServices } from "../parsers/cds";

/** The parsed model of the linted file, or undefined when the file wasn't parsed by this plugin's parser. */
export function getCsn(context: Rule.RuleContext): CSN | undefined {
  const services = context.sourceCode.parserServices as Partial<CdsParserServices> | undefined;
  return services?.csn;
}

/**
 * Turns a compiler location (1-based columns) into an ESLint location (0-based columns).
 * Without an end, the location covers `length` characters.
 */
export function toLoc(location: Location | undefined, length = 1): AST.SourceLocation {
  const line = location?.line ?? 1;
  const column = (location?.col ?? 1) - 1;
  const end =
    location?.endLine !== undefined && location?.endCol !== undefined
      ? { line: location.endLine, column: location.endCol - 1 }
      : { line, column: column + Math.max(length, 1) };
  return { start: { line, column }, end };
}

/** Joins a CSN reference like `["o", {id: "author"}, "ID"]` into `o.author.ID`. */
export function refToString(ref: readonly (string | { id: string })[] | undefined): string {
  return (ref ?? []).map((segment) => (typeof segment === "string" ? segment : segment.id)).join(".");
}

export function docsUrl(rule: string): string {
  return `https://github.com/cbs-consulting/eslint-plugin-cds/blob/main/docs/rules/${rule}.md`;
}
