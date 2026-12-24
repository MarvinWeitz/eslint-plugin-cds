import type { AST, SourceCode } from "eslint";
import type { Elements, Model } from "../model";
import type { Definition, Element, Extension, Location, Ref } from "../types/cds";
import { defineRule, escapeRegExp, refToString, toLoc } from "./utils";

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

/**
 * Annotation properties whose paths point into another entity or name something else, such as
 * `@Search.ranking: HIGH`.
 */
const FOREIGN_PROPERTIES = new Set([
  "entity",
  "CollectionPath",
  "ValueListProperty",
  "Action",
  "SemanticObject",
  "SemanticObjectProperty",
  "ranking",
]);

/**
 * Paths in annotations such as `@UI.LineItem: [{ Value: title }]` must name an element of the
 * entity. The compiler accepts any path there, and a typo only shows up as an empty column or
 * field in the Fiori app.
 */
export default defineRule(
  "no-unknown-annotation-paths",
  {
    type: "problem",
    docs: {
      description: "Disallow annotation paths to elements that the entity doesn't have",
      recommended: true,
    },
    messages: {
      unknownPath:
        "{{annotation}} refers to '{{path}}', but '{{entity}}' has no element '{{element}}'. Fix the path or add the element.",
    },
  },
  ({ model, sourceCode, report }) => {
    /** What is reported already, as several entities can include the same aspect. */
    const reported = new Map<object, Set<string>>();

    /** Checks the annotations of a statement, or of one element in it. */
    const check = (
      entity: string,
      elements: Elements,
      carrier: Definition | Extension | Element,
      overriding: (object | undefined)[],
      location: Location | undefined,
      elementName?: string,
    ) => {
      for (const [annotation, value] of Object.entries(carrier)) {
        if (!annotation.startsWith("@") || isForeign(annotation)) continue;
        if (overriding.some((other) => other && annotation in other)) continue;
        for (const path of collectPaths(value)) {
          // `items/@UI.LineItem` and `$self.title` start with the element too.
          const segments = path.split(/[./]/);
          const first = segments[0] === "$self" ? segments[1] : segments[0];
          // `_` stands for an open end in `@assert.range: [0, _]`
          if (!first || /^([$@]|_$)/.test(first) || isKnown(first, elements, model)) continue;
          const seen = reported.get(carrier) ?? new Set();
          if (seen.has(annotation + path)) continue;
          reported.set(carrier, seen.add(annotation + path));
          report({
            loc: locatePath(sourceCode, path, location),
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

    for (const [entity, definition] of Object.entries(model.definitions)) {
      if (definition.kind !== "entity") continue;
      const known = model.elementsOf(entity);
      if (!known?.complete) continue;

      const checkStatement = (statement: Definition | Extension, overriding: (Definition | Extension)[]) => {
        check(entity, known.elements, statement, overriding, statement.$location);
        for (const [name, element] of Object.entries(statement.elements ?? {})) {
          const others = overriding.map((other) => other.elements?.[name]);
          check(entity, known.elements, element, others, element.$location ?? statement.$location, name);
        }
      };
      const own = model.statementsOf(entity);
      for (const statement of own) checkStatement(statement, []);
      // The entity inherits the annotations of its aspects. Their paths can name any of its
      // elements, so an aspect is checked with each entity that includes it.
      for (const aspect of model.includesOf(entity)) {
        for (const statement of model.statementsOf(aspect)) checkStatement(statement, own);
      }
    }
  },
);

/** Whether an annotation such as `@Common.ValueList.CollectionPath` names something other than an element. */
function isForeign(annotation: string): boolean {
  return annotation.split(/[.#]/).some((segment) => FOREIGN_PROPERTIES.has(segment));
}

function isKnown(name: string, elements: Elements, model: Model): boolean {
  if (elements.has(name) || GENERATED.has(name)) return true;
  // OData and the database flatten names: `author_ID`, `address_street`, `address_country_code`.
  for (const [prefix, element] of elements) {
    if (!name.startsWith(`${prefix}_`)) continue;
    const type = element && model.typeOf(element);
    // A type from another file can be an association or a structure
    if (!type) return true;
    if (type.target !== undefined && !type.on) return true;
    const rest = name.slice(prefix.length + 1);
    if (type.elements && isKnown(rest, new Map(Object.entries(type.elements)), model)) return true;
  }
  return false;
}

/**
 * Annotation values carry no location, so the report goes to the occurrence of the path nearest
 * to the annotated element or statement.
 */
function locatePath(sourceCode: SourceCode, path: string, near: Location | undefined): AST.SourceLocation {
  const fallback = toLoc(near, path.length);
  const { text } = sourceCode;
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_$.])${escapeRegExp(path)}(?![\\p{L}\\p{N}_$])`, "gu");
  const target = sourceCode.getIndexFromLoc(fallback.start);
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
    start: sourceCode.getLocFromIndex(best),
    end: sourceCode.getLocFromIndex(best + path.length),
  };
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
      out.push(refToString(object.ref as Ref));
    } else if (typeof object["="] === "string" && !object.xpr && !object.func) {
      out.push(object["="]);
    } else {
      Object.entries(object).forEach(([key, child]) => key !== "=" && !FOREIGN_PROPERTIES.has(key) && visit(child));
    }
  };
  visit(value);
  return out;
}
