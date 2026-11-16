import type { AST, Rule, SourceCode } from "eslint";
import type { Column, Expression, Query, Select } from "../types/cds";
import { docsUrl, getCsn, refToString, toLoc } from "./utils";

const AGGREGATES = new Set([
  "avg",
  "count",
  "max",
  "min",
  "sum",
  "string_agg",
  "stddev",
  "var",
  "variance",
  "median",
]);

/**
 * In a view with GROUP BY, the keys must be exactly the grouped columns. Otherwise the key is not
 * unique (a grouped column is missing from the key) or the view doesn't group by its key.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Require the GROUP BY of a CDS view to match its key columns",
      recommended: true,
      url: docsUrl("group-by-matches-keys"),
    },
    messages: {
      missingKeyInGroupBy:
        "Key '{{column}}' of '{{entity}}' is not in GROUP BY, so the key is not unique. Add it to GROUP BY.",
      nonKeyInGroupBy:
        "'{{column}}' is in GROUP BY of '{{entity}}' but not a key. Mark the column as key, or aggregate it and remove it from GROUP BY.",
      unselectedInGroupBy:
        "'{{column}}' is in GROUP BY of '{{entity}}' but not selected as a key. Select it as key, or remove it from GROUP BY.",
      ungroupedColumn:
        "'{{column}}' of '{{entity}}' is neither a key, aggregated, nor in GROUP BY. Mark it as key and group by it, or aggregate it.",
    },
    schema: [],
  },

  create(context) {
    const csn = getCsn(context);
    if (!csn) return {};
    const sourceCode = context.sourceCode;

    return {
      Program() {
        for (const [entity, definition] of Object.entries(csn.definitions ?? {})) {
          if (definition.kind !== "entity" || !definition.query) continue;
          for (const select of selectsOf(definition.query)) {
            checkSelect(context, sourceCode, entity, select);
          }
        }
      },
    };
  },
};

function checkSelect(
  context: Rule.RuleContext,
  sourceCode: SourceCode,
  entity: string,
  select: Select,
) {
  if (!select.groupBy?.length || !select.columns) return;
  // With `*` the keys come from the source entity, which this file may not define.
  if (select.columns.some((column) => column === "*")) return;

  const normalize = aliasNormalizer(select);
  const keys = new Map<string, Column>();
  const others = new Map<string, Column>();
  for (const column of select.columns as Column[]) {
    if (!column.ref) continue; // expressions and functions aren't compared
    (column.key ? keys : others).set(normalize(column.ref), column);
  }
  const groupBy = new Map<string, Expression>();
  for (const item of select.groupBy) {
    if (item.ref) groupBy.set(normalize(item.ref), item);
  }

  for (const [name, column] of keys) {
    if (groupBy.has(name)) continue;
    context.report({
      loc: toLoc(column.$location, refToString(column.ref).length),
      messageId: "missingKeyInGroupBy",
      data: { column: refToString(column.ref), entity },
    });
  }
  for (const [name, item] of groupBy) {
    if (keys.has(name)) continue;
    context.report({
      loc: locateGroupByItem(sourceCode, select, item) ?? toLoc(select.$location, 6),
      messageId: others.has(name) ? "nonKeyInGroupBy" : "unselectedInGroupBy",
      data: { column: refToString(item.ref), entity },
    });
  }
  for (const [name, column] of others) {
    if (groupBy.has(name) || isAggregate(column)) continue;
    context.report({
      loc: toLoc(column.$location, refToString(column.ref).length),
      messageId: "ungroupedColumn",
      data: { column: refToString(column.ref), entity },
    });
  }
}

/** The SELECTs of a query, including each branch of a UNION. */
function selectsOf(query: Query): Select[] {
  if (query.SELECT) return [query.SELECT];
  return (query.SET?.args ?? []).flatMap(selectsOf);
}

/**
 * Compares `ID`, `o.ID` and `Orders.ID` as the same column when the view selects from a single
 * source `Orders as o`. With joins, columns are compared as written.
 */
function aliasNormalizer(select: Select) {
  const from = select.from;
  const aliases = new Set<string>();
  if (from?.ref && !from.join) {
    const simpleName = refToString(from.ref).split(".").pop()!;
    aliases.add(from.as ?? simpleName);
    aliases.add(simpleName);
  }
  return (ref: Expression["ref"]) => {
    const segments = refToString(ref).split(".");
    if (segments.length > 1 && aliases.has(segments[0])) segments.shift();
    return segments.join(".");
  };
}

function isAggregate(column: Column): boolean {
  return typeof column.func === "string" && AGGREGATES.has(column.func.toLowerCase());
}

/**
 * The compiler gives GROUP BY items no location, so search for the reference after the
 * `group by` that follows the SELECT.
 */
function locateGroupByItem(
  sourceCode: SourceCode,
  select: Select,
  item: Expression,
): AST.SourceLocation | undefined {
  const start = select.$location;
  if (!start?.line || !start.col) return undefined;
  const text = sourceCode.text;
  const groupBy = /\bgroup\s+by\b/gi;
  groupBy.lastIndex = sourceCode.getIndexFromLoc({ line: start.line, column: start.col - 1 });
  const clause = groupBy.exec(text);
  if (!clause) return undefined;
  const pattern = refToString(item.ref).split(".").map(escapeRegExp).join("\\s*\\.\\s*");
  const search = new RegExp(`(?<![\\w.])${pattern}(?!\\w)`, "g");
  search.lastIndex = clause.index + clause[0].length;
  const match = search.exec(text);
  if (!match) return undefined;
  return {
    start: sourceCode.getLocFromIndex(match.index),
    end: sourceCode.getLocFromIndex(match.index + match[0].length),
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default rule;
