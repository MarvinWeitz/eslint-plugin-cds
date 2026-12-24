import type { AST, Rule, SourceCode } from "eslint";
import { parseCdl, type ParseError } from "../compiler";
import { isDisabled } from "../directives";
import { Model } from "../model";
import { findComments, type CdsParserServices, type Comment } from "../parsers/cds";
import type { Location, Ref } from "../types/cds";

/** What a rule gets to check one file. */
export interface CdsRuleContext {
  model: Model;
  sourceCode: SourceCode;
  report(problem: { loc: AST.SourceLocation; messageId: string; data: Record<string, string> }): void;
}

/** A linted file, shared by the rules that check it. */
interface CdsFile {
  /** Missing when the file has a CDS error. */
  model?: Model;
  /** The error to report, until a rule has reported it. */
  error?: ParseError;
  /** The comments when ESLint doesn't know them because another plugin's parser is active. */
  comments?: Comment[];
}

const files = new WeakMap<SourceCode, CdsFile>();

/** Defines a rule that checks the parsed model of a CDS file. */
export function defineRule(
  name: string,
  meta: Omit<Rule.RuleMetaData, "docs" | "schema"> & { docs: { description: string; recommended: boolean } },
  check: (context: CdsRuleContext) => void,
): Rule.RuleModule {
  return {
    meta: {
      ...meta,
      docs: {
        ...meta.docs,
        url: `https://github.com/cbs-consulting/eslint-plugin-cds/blob/main/docs/rules/${name}.md`,
      },
      schema: [],
    },
    create(context) {
      const { sourceCode, filename } = context;
      return {
        Program() {
          const file = getFile(sourceCode, filename);
          if (file?.error) {
            const { message, lineNumber = 1, column = 1 } = file.error;
            context.report({ loc: { line: lineNumber, column: column - 1 }, message: `Parsing error: ${message}` });
            file.error = undefined;
          }
          if (!file?.model) return;
          const report: CdsRuleContext["report"] = (problem) => {
            if (!file.comments || !isDisabled(file.comments, context.id, problem.loc)) context.report(problem);
          };
          check({ model: file.model, sourceCode, report });
        },
      };
    },
  };
}

/**
 * The parsed file, or undefined when it isn't a CDS file. ESLint uses one parser per file. When
 * that is the parser of another plugin, such as `@sap/eslint-plugin-cds`, the text is parsed here.
 */
function getFile(sourceCode: SourceCode, filename: string): CdsFile | undefined {
  let file = files.get(sourceCode);
  if (file) return file;
  const { csn } = sourceCode.parserServices as Partial<CdsParserServices>;
  if (csn) {
    file = { model: new Model(csn) };
  } else if (/\.cds$/i.test(filename)) {
    try {
      file = { model: new Model(parseCdl(sourceCode.text, filename)), comments: findComments(sourceCode.text) };
    } catch (error) {
      file = { error: error as ParseError };
    }
  } else {
    return undefined;
  }
  files.set(sourceCode, file);
  return file;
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
export function refToString(ref: Ref | undefined): string {
  return (ref ?? []).map((segment) => (typeof segment === "string" ? segment : segment.id)).join(".");
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
