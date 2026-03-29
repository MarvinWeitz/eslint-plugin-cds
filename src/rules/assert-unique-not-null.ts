import { Rule } from "eslint";
import { CSN } from "../types/cds";
import { findColumnPosition, findEntityPosition } from "../utils/position";

/**
 * ESLint Rule: assert-unique-not-null
 *
 * Ensures all fields referenced in @assert.unique constraints are NOT NULL.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Ensure fields used in @assert.unique constraints are declared NOT NULL",
      category: "Possible Errors",
      recommended: true,
    },
    messages: {
      nullableUniqueField:
        "Field '{{fieldName}}' used in @assert.unique for entity '{{entityName}}' must be NOT NULL",
    },
    schema: [],
  },

  create(context: Rule.RuleContext): Rule.RuleListener {
    const filename = context.filename;

    if (!filename.endsWith(".cds")) {
      return {};
    }

    const sourceCode = context.sourceCode;
    const text = sourceCode.getText();

    let csn: CSN | null = null;
    let parseError: Error | null = null;

    try {
      const cdsCompiler = require("@sap/cds-compiler");
      const sources = { [filename]: text };
      const result = cdsCompiler.compileSources(sources, {
        flavor: "parsed",
        docs: true,
      });
      csn = result as CSN;
    } catch (error: any) {
      parseError = error;
    }

    return {
      Program() {
        if (parseError) {
          context.report({
            loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } },
            message: `CDS parsing error: ${parseError.message}`,
          });
          return;
        }

        if (!csn?.definitions) {
          return;
        }

        try {
          for (const [entityName, definition] of Object.entries(
            csn.definitions,
          )) {
            if (definition.kind !== "entity") {
              continue;
            }

            const uniqueFields = collectUniqueFields(definition);
            if (uniqueFields.length === 0) {
              continue;
            }

            for (const rawFieldRef of uniqueFields) {
              const candidateFieldNames = toCandidateFieldNames(rawFieldRef);
              const fieldName = candidateFieldNames.find(
                (name) => definition.elements?.[name],
              );

              if (!fieldName) {
                continue;
              }

              const fieldDef = definition.elements?.[fieldName];
              const isNotNull =
                fieldDef?.notNull === true || fieldDef?.key === true;

              if (!isNotNull) {
                const pos = findBestPosition(
                  text,
                  entityName,
                  rawFieldRef,
                  fieldName,
                );
                context.report({
                  loc: {
                    start: { line: pos.line, column: pos.column - 1 },
                    end: {
                      line: pos.line,
                      column: pos.column + fieldName.length,
                    },
                  },
                  messageId: "nullableUniqueField",
                  data: {
                    fieldName,
                    entityName,
                  },
                });
              }
            }
          }
        } catch (error: any) {
          context.report({
            loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } },
            message: `Error processing CDS file: ${error.message}`,
          });
        }
      },
    };
  },
};

function findBestPosition(
  text: string,
  entityName: string,
  rawFieldRef: string,
  fieldName: string,
): { line: number; column: number } {
  const refPos = findColumnPosition(text, entityName, rawFieldRef, false);
  if (!(refPos.line === 1 && refPos.column === 1)) {
    return refPos;
  }

  const fieldPos = findColumnPosition(text, entityName, fieldName, false);
  if (!(fieldPos.line === 1 && fieldPos.column === 1)) {
    return fieldPos;
  }

  return findEntityPosition(text, entityName);
}

function toCandidateFieldNames(rawRef: string): string[] {
  const cleaned = rawRef.trim();
  if (!cleaned) {
    return [];
  }

  const parts = cleaned.split(".").filter(Boolean);
  if (parts.length === 0) {
    return [];
  }

  const first = parts[0];
  const last = parts[parts.length - 1];

  if (first === last) {
    return [first];
  }

  return [cleaned, last, first];
}

function extractUniqueFields(assertUniqueAnnotation: any): string[] {
  const out = new Set<string>();

  const visit = (value: any): void => {
    if (value == null) {
      return;
    }

    if (typeof value === "string") {
      out.add(value);
      return;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        visit(item);
      }
      return;
    }

    if (typeof value !== "object") {
      return;
    }

    if (typeof value["="] === "string") {
      out.add(value["="]);
      return;
    }

    if (typeof value.ref === "string") {
      out.add(value.ref);
      return;
    }

    if (Array.isArray(value.ref)) {
      const refText = value.ref
        .map((segment: any) => {
          if (typeof segment === "string") {
            return segment;
          }
          if (segment && typeof segment.id === "string") {
            return segment.id;
          }
          return "";
        })
        .filter(Boolean)
        .join(".");

      if (refText) {
        out.add(refText);
      }
      return;
    }

    for (const nested of Object.values(value)) {
      visit(nested);
    }
  };

  visit(assertUniqueAnnotation);
  return Array.from(out);
}

function collectUniqueFields(definition: Record<string, any>): string[] {
  const out = new Set<string>();

  for (const [annotationName, annotationValue] of Object.entries(definition)) {
    if (
      annotationName === "@assert.unique" ||
      annotationName.startsWith("@assert.unique.")
    ) {
      for (const field of extractUniqueFields(annotationValue)) {
        out.add(field);
      }
    }
  }

  return Array.from(out);
}

export default rule;
