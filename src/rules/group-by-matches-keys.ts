import type { AST, SourceCode } from "eslint";
import { isToMany, segmentName, selectsOf, type Model, type SourcePath } from "../model";
import type { Column, Element, Expression, Ref, Select, Xpr } from "../types/cds";
import { defineRule, escapeRegExp, refToString, toLoc, type CdsRuleContext } from "./utils";

/**
 * Functions that work on one row. Every other function can be an aggregate, because databases have
 * more of them than a list here can keep up with.
 */
const ROW_FUNCTIONS = new Set(
  (
    "abs ceil ceiling coalesce concat contains date day days_between endswith floor fractionalseconds " +
    "hour ifnull indexof left length lower lpad ltrim matchespattern minute month months_between nullif " +
    "replace right round rpad rtrim second startswith substr substring time tolower toupper trim upper " +
    "year years_between"
  ).split(" "),
);

/**
 * In a view with GROUP BY, the key must identify a group: every key column is grouped, and so is
 * every other column that is not aggregated. Grouping by more than the key is fine as long as the
 * key decides the value of the other grouped columns.
 */
export default defineRule(
  "group-by-matches-keys",
  {
    type: "problem",
    docs: {
      description: "Require the GROUP BY of a CDS view to match its key columns",
      recommended: true,
    },
    messages: {
      missingKeyInGroupBy:
        "Key '{{column}}' of '{{entity}}' is not in GROUP BY, so the key is not unique. Add it to GROUP BY.",
      nonKeyInGroupBy:
        "'{{column}}' is in GROUP BY of '{{entity}}' but not a key. Mark the column as key, or aggregate it and remove it from GROUP BY.",
      unselectedInGroupBy:
        "'{{column}}' is in GROUP BY of '{{entity}}' but not selected as a key. Select it as key, or remove it from GROUP BY.",
      ungroupedColumn:
        "'{{column}}' of '{{entity}}' is neither aggregated nor in GROUP BY. Add it to GROUP BY, or aggregate it.",
    },
  },
  (context) => {
    for (const [entity, definition] of Object.entries(context.model.definitions)) {
      if (definition.kind !== "entity") continue;
      // The first branch of a UNION decides the key, so `key` in the other ones has no effect
      selectsOf(definition).forEach((select, index) => checkSelect(context, entity, select, index === 0));
    }
  },
);

function checkSelect(
  { model, sourceCode, report }: CdsRuleContext,
  entity: string,
  select: Select,
  decidesKey: boolean,
) {
  if (!select.groupBy?.length || !select.columns) return;
  const columns = select.columns.flatMap((column) => expandInline(column));
  // With `*` the columns come from the source entity, which this file may not define.
  if (columns.includes("*")) return;

  const query = new QueryColumns(model, select, columns as Column[]);
  const keys = query.columns.filter((column) => column.key);
  const groupBy = select.groupBy.map((item) => query.resolveSelf(item));

  for (const column of query.columns) {
    if (!needsGrouping(column) || query.isCovered(column, groupBy)) continue;
    const name = column.ref ? refToString(column.ref) : (column.as ?? "");
    report({
      loc: toLoc(column.$location, name.length),
      messageId: column.key && decidesKey ? "missingKeyInGroupBy" : "ungroupedColumn",
      data: { column: name, entity },
    });
  }

  // A view without an explicit key takes it from the source, which can be in another file
  if (!decidesKey || !keys.length) return;
  groupBy.forEach((item, index) => {
    if (!item.ref || isConstant(item) || query.isDecidedBy(item.ref, keys)) return;
    const written = select.groupBy![index];
    report({
      loc: locateGroupByItem(sourceCode, select, written) ?? toLoc(select.$location, 6),
      messageId: query.isCovered(item, query.columns) ? "nonKeyInGroupBy" : "unselectedInGroupBy",
      data: { column: refToString(written.ref), entity },
    });
  });
}

/** Turns `author.{ ID, name }` into the columns `author.ID` and `author.name`. */
function expandInline(column: Column | "*"): (Column | "*")[] {
  if (column === "*" || !column.inline) return [column];
  return column.inline.flatMap(expandInline).map((inner) => {
    if (inner === "*" || !inner.ref) return inner;
    return { ...inner, key: column.key ?? inner.key, ref: [...(column.ref ?? []), ...inner.ref] };
  });
}

/** Whether a column must be in GROUP BY. Constants, aggregates and subqueries don't need to be. */
function needsGrouping(column: Column): boolean {
  if (isConstant(column) || column.virtual || column.expand || column.SELECT || column.SET) return false;
  if (column.ref) return !["$self", "$projection"].includes(segmentName(column.ref[0]));
  return !canAggregate(column) && refsIn(column).length > 0;
}

/** Parameters such as `:year` and variables such as `$now` and `$user.id` are the same for all rows. */
function isConstant({ ref, param }: Expression): boolean {
  if (param) return true;
  const first = ref && segmentName(ref[0]);
  return first !== undefined && first.startsWith("$") && first !== "$self" && first !== "$projection";
}

/** Whether an expression contains a function that can be an aggregate or a window function. */
function canAggregate(expression: Expression): boolean {
  if (expression.func && (expression.xpr || !ROW_FUNCTIONS.has(expression.func.toLowerCase()))) return true;
  return operandsOf(expression).some(canAggregate);
}

/** The parts of an expression that are expressions themselves, without subqueries. */
function operandsOf({ args, xpr, list }: Expression): Expression[] {
  const operands = [...(Array.isArray(args) ? args : Object.values(args ?? {})), ...(xpr ?? []), ...(list ?? [])];
  return operands.filter((operand) => typeof operand === "object");
}

function refsIn(expression: Expression): Expression[] {
  if (expression.ref) return isConstant(expression) ? [] : [expression];
  return operandsOf(expression).flatMap(refsIn);
}

/** Compares the columns of a query as the columns of its sources. */
class QueryColumns {
  private readonly sources: Map<string, string | undefined>;

  constructor(
    private readonly model: Model,
    private readonly select: Select,
    readonly columns: Column[],
  ) {
    this.sources = model.sourcesOf(select);
  }

  /** The column that `$self.total` or `$projection.total` refers to. */
  resolveSelf(item: Expression): Expression {
    if (item.ref?.length !== 2 || !["$self", "$projection"].includes(segmentName(item.ref[0]))) return item;
    const name = segmentName(item.ref[1]);
    return (
      this.columns.find(({ as, ref }) => (as ?? (ref && segmentName(ref[ref.length - 1]))) === name) ?? item
    );
  }

  /** Whether the expressions include the column, all columns behind it or all operands it is made of. */
  isCovered(column: Expression, by: Expression[]): boolean {
    if (!column.ref) {
      const text = textOf(column);
      if (by.some((other) => textOf(other) === text)) return true;
      return operandsOf(column).every((operand) => isConstant(operand) || this.isCovered(operand, by));
    }
    const refs = by.flatMap(({ ref }) => (ref ? [this.locate(ref)] : []));
    const path = this.locate(column.ref);
    if (refs.some((other) => isSame(path, other))) return true;

    const paths = this.columnsBehind(path);
    const others = refs.flatMap((ref) => this.columnsBehind(ref) ?? []);
    if (paths) {
      if (paths.every((part) => others.some((other) => isSame(part, other)))) return true;
    }
    // `author` and `author.ID` can be the same column when the file doesn't show the association
    return refs.some(
      (other) => (!paths && startsWith(other, path)) || (startsWith(path, other) && !this.columnsBehind(other)),
    );
  }

  /**
   * Whether the key decides the value of a grouped column, so that grouping by the column too
   * doesn't split a key value over several rows. True as well when the file doesn't show it.
   */
  isDecidedBy(ref: Ref, keys: Column[]): boolean {
    // Whatever a calculated key such as `year(date)` is made of counts as part of the key
    const known = [...keys.flatMap(refsIn), ...this.filteredByConstant()];
    if (this.isCovered({ ref }, known)) return true;
    // The condition of a join can make columns of one source depend on those of another
    if (this.sources.size !== 1) return true;

    const { alias, path } = this.locate(ref);
    const source = this.sources.get(alias!);
    const has = (...column: Ref) => this.isCovered({ ref: [alias!, ...column] }, known);

    let decided = this.keysAreIn(source, (key) => has(key));
    for (let length = 1; length < path.length; length++) {
      const step = path.slice(0, length);
      const element = this.model.elementAt(source, step);
      if (!element) return true;
      if (element.target === undefined) continue;
      if (isToMany(element)) {
        // A filter can pick one row. The `on` condition can link a part of the target's key to
        // this row, so one key element is enough.
        const isFiltered = typeof step[step.length - 1] === "object";
        const targetKeys = this.targetKeys(element);
        decided = isFiltered || !targetKeys || (decided && targetKeys.some((key) => has(...step, key)));
      } else {
        decided ||= has(...step);
      }
    }
    return decided;
  }

  private keysAreIn(source: string | undefined, has: (key: string) => boolean): boolean {
    const keys = this.model.keysOf(source);
    return !keys || keys.every(has);
  }

  private targetKeys({ target }: Element): string[] | undefined {
    if (typeof target !== "object") return this.model.keysOf(target);
    return Object.entries(target.elements ?? {}).flatMap(([name, element]) => (element.key ? [name] : []));
  }

  /** The columns that `where` or a filter on the source compares with a constant, like `locale = 'en'`. */
  private filteredByConstant(): Expression[] {
    const filters = (this.select.from?.ref ?? []).map((segment) => typeof segment === "object" && segment.where);
    return [this.select.where, ...filters].flatMap((condition) => (condition ? constantsIn(condition) : []));
  }

  private locate(ref: Ref): SourcePath {
    return this.model.locate(ref, this.sources);
  }

  /** The database columns of an association or structure, or undefined when the file doesn't show them. */
  private columnsBehind({ alias, path }: SourcePath): SourcePath[] | undefined {
    const element =
      this.select.mixin?.[segmentName(path[0])] ?? this.model.elementAt(this.sources.get(alias ?? ""), path);
    return this.model.columnPaths(element)?.map((below) => ({ alias, path: [...path, ...below] }));
  }
}

/** The references that must be equal to a constant for the condition to hold. */
function constantsIn(condition: Xpr): Expression[] {
  if (condition.includes("or") || condition.includes("not")) return [];
  return condition.flatMap((operand, index) => {
    if (typeof operand === "string") return [];
    if (operand.xpr) return constantsIn(operand.xpr);
    const isCompared = condition[index + 1] === "=" || condition[index - 1] === "=";
    const other = condition[index + 1] === "=" ? condition[index + 2] : condition[index - 2];
    const isFixed = typeof other === "object" && (other.val !== undefined || isConstant(other));
    return operand.ref && isCompared && isFixed ? [operand] : [];
  });
}

/** Two paths are the same column, also when the source of one of them is not known. */
function isSame(a: SourcePath, b: SourcePath): boolean {
  return a.path.length === b.path.length && startsWith(a, b);
}

function startsWith(a: SourcePath, b: SourcePath): boolean {
  if (a.alias !== undefined && b.alias !== undefined && a.alias !== b.alias) return false;
  return b.path.every((segment, index) => index < a.path.length && textOf(segment) === textOf(a.path[index]));
}

/** An expression or path segment as text without its locations and name, to compare it with others. */
function textOf(node: unknown): string {
  return JSON.stringify(node, (key, value: unknown) =>
    ["$location", "as", "key", "cast"].includes(key) ? undefined : value,
  );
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
