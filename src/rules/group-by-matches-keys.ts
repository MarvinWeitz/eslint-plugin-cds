import { Rule } from "eslint";
import { CSN, Column } from "../types/cds";
import { findGroupByPosition, findColumnPosition } from "../utils/position";

/**
 * ESLint Rule: group-by-matches-keys
 *
 * Ensures that in CDS views with GROUP BY:
 * 1. All key columns are present in GROUP BY
 * 2. Only key columns are present in GROUP BY (no non-key fields)
 * 3. GROUP BY doesn't contain columns not defined as keys
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Ensure GROUP BY clause matches key columns exactly in CDS views",
      category: "Possible Errors",
      recommended: true,
    },
    messages: {
      missingKeyInGroupBy:
        "Key column '{{keyCol}}' in entity '{{entityName}}' must be present in GROUP BY clause",
      nonKeyInGroupBy:
        "Non-key column '{{groupByRef}}' in entity '{{entityName}}' should not be in GROUP BY clause. Only key columns are allowed.",
      undefinedKeyInGroupBy:
        "Column '{{groupByRef}}' in GROUP BY of entity '{{entityName}}' is not defined as a key in the SELECT",
    },
    schema: [], // No options
  },

  create(context: Rule.RuleContext): Rule.RuleListener {
    const filename = context.filename;

    // Only process .cds files
    if (!filename.endsWith(".cds")) {
      return {};
    }

    //@sap/cds-compiler now let me use the correct API
    const sourceCode = context.sourceCode;
    const text = sourceCode.getText();

    let csn: CSN | null = null;
    let parseError: Error | null = null;

    // Use synchronous compilation (compiler supports this)
    try {
      const cdsCompiler = require("@sap/cds-compiler");
      // compileSources expects an object: { '<filename>': '<source code>' }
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
      // Use Program node to run once per file
      Program(node: any) {
        if (parseError) {
          context.report({
            loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } },
            message: `CDS parsing error: ${parseError.message}`,
          });
          return;
        }

        if (!csn || !csn.definitions) {
          return;
        }

        try {
          // Check each entity
          for (const [entityName, definition] of Object.entries(
            csn.definitions,
          )) {
            // Check if this is a view/projection with a query
            if (definition.kind === "entity" && definition.query) {
              const query = definition.query;

              // Check if there's a GROUP BY clause
              if (query.SELECT?.groupBy) {
                const groupBy = query.SELECT.groupBy;
                const columns = query.SELECT.columns || [];

                // Extract key columns from the SELECT
                const keyColumns = new Set<string>();
                const nonKeyColumns = new Set<string>();

                for (const col of columns) {
                  if (col.ref) {
                    const columnName = Array.isArray(col.ref)
                      ? col.ref.join(".")
                      : col.ref;
                    const columnAlias = col.as || columnName;

                    if (col.key === true) {
                      keyColumns.add(columnName);
                    } else if (!col.key && !isAggregateFunction(col)) {
                      nonKeyColumns.add(columnName);
                    }
                  }
                }

                // Extract GROUP BY references
                const groupByRefs = new Set<string>();
                for (const groupByItem of groupBy) {
                  if (groupByItem.ref) {
                    const refName = Array.isArray(groupByItem.ref)
                      ? groupByItem.ref.join(".")
                      : groupByItem.ref;
                    groupByRefs.add(refName);
                  }
                }

                // Check 1: All keys must be in GROUP BY
                for (const keyCol of keyColumns) {
                  if (!groupByRefs.has(keyCol)) {
                    const pos = findGroupByPosition(text, entityName);
                    context.report({
                      loc: {
                        start: { line: pos.line, column: pos.column - 1 },
                        end: { line: pos.line, column: pos.column + 10 },
                      },
                      messageId: "missingKeyInGroupBy",
                      data: {
                        keyCol,
                        entityName,
                      },
                    });
                  }
                }

                // Check 2: GROUP BY should only contain key columns (no non-key columns)
                for (const groupByRef of groupByRefs) {
                  if (
                    !keyColumns.has(groupByRef) &&
                    nonKeyColumns.has(groupByRef)
                  ) {
                    const pos = findColumnPosition(
                      text,
                      entityName,
                      groupByRef,
                      true,
                    );
                    context.report({
                      loc: {
                        start: { line: pos.line, column: pos.column - 1 },
                        end: {
                          line: pos.line,
                          column: pos.column + groupByRef.length,
                        },
                      },
                      messageId: "nonKeyInGroupBy",
                      data: {
                        groupByRef,
                        entityName,
                      },
                    });
                  }
                }

                // Check 3: GROUP BY should not have columns that aren't selected as keys
                for (const groupByRef of groupByRefs) {
                  if (
                    !keyColumns.has(groupByRef) &&
                    !nonKeyColumns.has(groupByRef)
                  ) {
                    const pos = findColumnPosition(
                      text,
                      entityName,
                      groupByRef,
                      true,
                    );
                    context.report({
                      loc: {
                        start: { line: pos.line, column: pos.column - 1 },
                        end: {
                          line: pos.line,
                          column: pos.column + groupByRef.length,
                        },
                      },
                      messageId: "undefinedKeyInGroupBy",
                      data: {
                        groupByRef,
                        entityName,
                      },
                    });
                  }
                }
              }
            }
          }
        } catch (error: any) {
          // Report processing errors
          context.report({
            loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } },
            message: `Error processing CDS file: ${error.message}`,
          });
        }
      },
    };
  },
};

/**
 * Helper to check if a column uses an aggregate function
 */
function isAggregateFunction(col: Column): boolean {
  if (col.func) {
    const funcName = col.func.toLowerCase();
    return ["min", "max", "sum", "avg", "count"].includes(funcName);
  }
  return false;
}

export default rule;
