import type { Model } from "../model";
import type { Element, Expression } from "../types/cds";
import { defineRule, refToString, toLoc } from "./utils";

/**
 * Every element in an `@assert.unique` constraint must be `not null` or a key. Databases treat
 * NULL values as distinct, so a nullable element lets duplicates through the constraint.
 */
export default defineRule(
  "assert-unique-not-null",
  {
    type: "problem",
    docs: {
      description: "Require elements used in @assert.unique constraints to be not null",
      recommended: true,
    },
    messages: {
      nullableUniqueElement:
        "Element '{{element}}' is used in {{annotation}} of '{{entity}}' but can be null. Declare it 'not null' or remove it from the constraint.",
    },
  },
  ({ model, report }) => {
    /** The elements reported for each annotation, as several entities can include the same aspect. */
    const reported = new Map<Element, Set<string>>();

    for (const [entity, definition] of Object.entries(model.definitions)) {
      // A view has no table, so CAP creates no constraint for it
      if (definition.kind !== "entity" || definition.query || definition.projection) continue;
      const elements = model.elementsOf(entity)?.elements;

      for (const [annotation, value] of constraintsOf(entity, model)) {
        for (const reference of collectReferences(value)) {
          const [name, ...rest] = refToString(reference.ref).split(".");
          for (const { element, path } of nullableParts(elements?.get(name), name, rest, model)) {
            // Without a location, the element comes from another file
            if (!element.$location || reported.get(element)?.has(annotation)) continue;
            reported.set(element, (reported.get(element) ?? new Set()).add(annotation));
            report({
              loc: toLoc(element.$location, path.split(".").pop()?.length),
              messageId: "nullableUniqueElement",
              data: { element: path, annotation, entity },
            });
          }
        }
      }
    }
  },
);

/** The `@assert.unique` annotations of an entity: its own, and those of its aspects it doesn't replace. */
function constraintsOf(entity: string, model: Model): [string, unknown][] {
  const inherited = [...model.includesOf(entity)].flatMap((aspect) => model.statementsOf(aspect));
  const statements = [...inherited, ...model.statementsOf(entity)];
  const annotations = new Map(statements.flatMap((statement) => Object.entries(statement)));
  return [...annotations].filter(([key]) => key === "@assert.unique" || key.startsWith("@assert.unique."));
}

/**
 * The parts of an element that can be null and end up in the constraint. A structure is as many
 * columns as it has elements, and `not null` on the structure doesn't apply to them.
 */
function nullableParts(
  element: Element | undefined,
  path: string,
  rest: string[],
  model: Model,
  parents: Element[] = [],
): { element: Element; path: string }[] {
  if (!element || element.key || parents.includes(element)) return [];
  const type = model.typeOf(element);
  if (type?.elements) {
    const names = rest.length ? [rest[0]] : Object.keys(type.elements);
    return names.flatMap((name) =>
      nullableParts(type.elements?.[name], `${path}.${name}`, rest.slice(1), model, [...parents, element]),
    );
  }
  // A type from another file can be `not null`
  const canBeNull = type ? !type.notNull : element.notNull === false;
  return canBeNull ? [{ element, path }] : [];
}

/** Collects the element references of an annotation value like `[code, locale]` or `[{"=": "code"}]`. */
function collectReferences(value: unknown): Expression[] {
  const out: Expression[] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (node && typeof node === "object") {
      const object = node as Record<string, unknown> & Expression;
      if (typeof object["="] === "string") {
        out.push({ ref: object["="].split(".") });
      } else if (Array.isArray(object.ref)) {
        out.push(object);
      } else {
        Object.values(object).forEach(visit);
      }
    }
  };
  visit(value);
  return out;
}
