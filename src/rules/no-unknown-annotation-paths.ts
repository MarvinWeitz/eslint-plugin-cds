import type { Rule } from "eslint";
import type { CSN, Column, Definition, Element, Location, Select } from "../types/cds";
import { docsUrl, getCsn, refToString, toLoc } from "./utils";

/** Elements that CAP adds to entities, which annotations may refer to. */
const GENERATED = new Set([
  "IsActiveEntity",
  "HasActiveEntity",
  "HasDraftEntity",
  "DraftAdministrativeData",
  "DraftMessages",
  "SiblingEntity",
  "texts",
  "localized",
  "up_",
]);

/** Annotation properties whose paths point into another entity or name something else. */
const FOREIGN_PROPERTIES = new Set(["entity", "CollectionPath", "ValueListProperty", "Action", "SemanticObject"]);

/** Elements of the aspects in `@sap/cds/common`. */
const COMMON_ASPECTS: Record<string, string[]> = {
  cuid: ["ID"],
  managed: ["createdAt", "createdBy", "modifiedAt", "modifiedBy"],
  temporal: ["validFrom", "validTo"],
  "sap.common.CodeList": ["name", "descr"],
  "sap.common.TextsAspect": ["locale"],
};

/** The elements an entity is known to have, or undefined when the file doesn't show all of them. */
interface Known {
  names: Set<string>;
  /** Managed associations, which also expose their foreign keys such as `author_ID`. */
  associations: string[];
}

/**
 * Paths in annotations such as `@UI.LineItem: [{ Value: title }]` must name an element of the
 * entity. The compiler accepts any path there, and a typo only shows up as an empty column or
 * field in the Fiori app.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Disallow annotation paths to elements that the entity doesn't have",
      recommended: true,
      url: docsUrl("no-unknown-annotation-paths"),
    },
    messages: {
      unknownPath:
        "{{annotation}} refers to '{{path}}', but '{{entity}}' has no element '{{element}}'. Fix the path or add the element.",
    },
    schema: [],
  },

  create(context) {
    const csn = getCsn(context);
    if (!csn) return {};
    const definitions = csn.definitions ?? {};
    const cache = new Map<string, Known | undefined>();
    const known = (name: string) => knownElements(name, csn, cache, new Set());

    /** Checks the annotations on one carrier (an entity, an element or an `annotate`). */
    const check = (
      entity: string,
      elements: Known,
      carrier: object,
      location: Location | undefined,
      elementName?: string,
    ) => {
      for (const [annotation, value] of Object.entries(carrier)) {
        if (!annotation.startsWith("@")) continue;
        for (const path of collectPaths(value)) {
          // `items/@UI.LineItem` and `$self.title` start with the element too.
          const segments = path.split(/[./]/);
          const first = segments[0] === "$self" ? segments[1] : segments[0];
          if (!first || /^[$@]/.test(first) || isKnown(first, elements)) continue;
          context.report({
            loc: locatePath(context, path, location),
            messageId: "unknownPath",
            data: {
              path,
              element: first,
              entity,
              annotation: elementName ? `${annotation} of '${elementName}'` : annotation,
            },
          });
        }
      }
    };

    const checkWithElements = (
      entity: string,
      elements: Known,
      carrier: { elements?: Record<string, Element>; $location?: Location },
    ) => {
      check(entity, elements, carrier, carrier.$location);
      for (const [name, element] of Object.entries(carrier.elements ?? {})) {
        check(entity, elements, element, element.$location ?? carrier.$location, name);
      }
    };

    return {
      Program() {
        for (const [name, definition] of Object.entries(definitions)) {
          if (definition.kind !== "entity" && definition.kind !== "aspect") continue;
          const elements = known(name);
          if (elements) checkWithElements(name, elements, definition);
        }
        // `annotate Books with @UI.LineItem: […]` when Books is defined in the same file.
        for (const extension of csn.extensions ?? []) {
          const target = extension.annotate;
          if (!target || !definitions[target]) continue;
          const elements = known(target);
          if (elements) checkWithElements(target, elements, extension);
        }
      },
    };
  },
};

/**
 * Annotation values carry no location, so the report goes to the occurrence of the path nearest
 * to the annotated element or statement.
 */
function locatePath(context: Rule.RuleContext, path: string, near: Location | undefined) {
  const fallback = toLoc(near, path.length);
  const { text } = context.sourceCode;
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_$.])${escaped}(?![\\p{L}\\p{N}_$])`, "gu");
  const target = context.sourceCode.getIndexFromLoc(fallback.start);
  // Prefer the statement around the location: from the `;` before it to the `;` after it.
  const from = text.lastIndexOf(";", target - 1) + 1;
  const next = text.indexOf(";", target);
  const to = next === -1 ? text.length : next;
  let best: number | undefined;
  let bestInStatement = false;
  for (const match of text.matchAll(pattern)) {
    const inStatement = match.index >= from && match.index < to;
    const closer = best === undefined || Math.abs(match.index - target) < Math.abs(best - target);
    if ((inStatement && !bestInStatement) || (inStatement === bestInStatement && closer)) {
      best = match.index;
      bestInStatement = inStatement;
    }
  }
  if (best === undefined) return fallback;
  return {
    start: context.sourceCode.getLocFromIndex(best),
    end: context.sourceCode.getLocFromIndex(best + path.length),
  };
}

function isKnown(name: string, elements: Known): boolean {
  return (
    elements.names.has(name) ||
    GENERATED.has(name) ||
    elements.associations.some((association) => name.startsWith(`${association}_`))
  );
}

function knownElements(
  name: string,
  csn: CSN,
  cache: Map<string, Known | undefined>,
  visiting: Set<string>,
): Known | undefined {
  if (cache.has(name)) return cache.get(name);
  if (visiting.has(name)) return undefined;
  visiting.add(name);
  const result = computeKnown(name, csn, cache, visiting);
  visiting.delete(name);
  cache.set(name, result);
  return result;
}

function computeKnown(
  name: string,
  csn: CSN,
  cache: Map<string, Known | undefined>,
  visiting: Set<string>,
): Known | undefined {
  const definition: Definition | undefined = csn.definitions?.[name];
  if (!definition) return undefined;
  const known: Known = { names: new Set(), associations: [] };
  const merge = (other: Known) => {
    other.names.forEach((element) => known.names.add(element));
    known.associations.push(...other.associations);
  };

  for (const include of definition.includes ?? []) {
    const local = csn.definitions?.[include] && knownElements(include, csn, cache, visiting);
    if (local) merge(local);
    else if (COMMON_ASPECTS[include] && csn.requires?.includes("@sap/cds/common")) {
      COMMON_ASPECTS[include].forEach((element) => known.names.add(element));
    } else return undefined;
  }

  const select: Select | undefined = definition.query ? definition.query.SELECT : definition.projection;
  if (definition.query && !select) return undefined; // UNION and other set operations
  if (select) {
    const fromQuery = selectElements(select, csn, cache, visiting);
    if (!fromQuery) return undefined;
    merge(fromQuery);
  }

  for (const [elementName, element] of Object.entries(definition.elements ?? {})) {
    known.names.add(elementName);
    if (isManagedAssociation(element)) known.associations.push(elementName);
  }
  return known;
}

/** The elements of a `select from` or `projection on`, when the file shows all of them. */
function selectElements(
  select: Select,
  csn: CSN,
  cache: Map<string, Known | undefined>,
  visiting: Set<string>,
): Known | undefined {
  const known: Known = { names: new Set(), associations: [] };
  const columns = select.columns;
  if (!columns || columns.includes("*")) {
    // `projection on Books` or `select from Books { *, … }` has all elements of a local source.
    const source = select.from?.ref?.length === 1 ? select.from.ref[0] : undefined;
    const sourceName = typeof source === "string" ? source : source?.id;
    if (!sourceName || select.from?.join || select.mixin) return undefined;
    const fromSource = knownElements(sourceName, csn, cache, visiting);
    if (!fromSource) return undefined;
    const excluded = new Set(select.excluding ?? []);
    fromSource.names.forEach((element) => excluded.has(element) || known.names.add(element));
    known.associations.push(...fromSource.associations.filter((element) => !excluded.has(element)));
  }
  for (const column of columns ?? []) {
    if (column === "*") continue;
    const { as, ref, inline } = column as Column;
    if (inline) return undefined; // `author.{ name }` adds elements named after the target's
    const last = ref?.[ref.length - 1];
    const columnName = as ?? (typeof last === "string" ? last : last?.id);
    if (!columnName) return undefined;
    known.names.add(columnName);
    // A column that selects an association keeps its foreign keys.
    if (ref) known.associations.push(columnName);
  }
  return known;
}

function isManagedAssociation(element: Element): boolean {
  return (
    (element.type === "cds.Association" || element.type === "cds.Composition") &&
    typeof element.target === "string" &&
    !element.on
  );
}

/**
 * Collects the paths in an annotation value: `title`, `author.name` and the references of
 * expressions such as `(price > 0)`. Strings and enum values like `#High` are not paths.
 */
function collectPaths(value: unknown): string[] {
  const out: string[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!node || typeof node !== "object") return;
    const object = node as Record<string, unknown>;
    if (Array.isArray(object.ref) && !object.param) {
      out.push(refToString(object.ref as (string | { id: string })[]));
    } else if (typeof object["="] === "string" && !object.xpr && !object.func) {
      out.push(object["="]);
    } else {
      Object.entries(object).forEach(([key, child]) => key !== "=" && !FOREIGN_PROPERTIES.has(key) && visit(child));
    }
  };
  visit(value);
  return out;
}

export default rule;
