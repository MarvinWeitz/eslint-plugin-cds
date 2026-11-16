import type { Rule } from "eslint";
import type { Definition, Element, Expression, Extension, Location } from "../types/cds";
import { docsUrl, getCsn, refToString, toLoc } from "./utils";

/**
 * Every element in an `@assert.unique` constraint must be `not null` or a key. Databases treat
 * NULL values as distinct, so a nullable element lets duplicates through the constraint.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description: "Require elements used in @assert.unique constraints to be not null",
      recommended: true,
      url: docsUrl("assert-unique-not-null"),
    },
    messages: {
      nullableUniqueElement:
        "Element '{{element}}' is used in {{annotation}} of '{{entity}}' but can be null. Declare it 'not null' or remove it from the constraint.",
    },
    schema: [],
  },

  create(context) {
    const csn = getCsn(context);
    if (!csn) return {};

    return {
      Program() {
        const entities = csn.definitions ?? {};
        const check = (
          entityName: string,
          carrier: Definition | Extension,
          entity: Definition,
          fallback: Location | undefined,
        ) => {
          for (const [annotation, value] of Object.entries(carrier)) {
            if (annotation !== "@assert.unique" && !annotation.startsWith("@assert.unique.")) continue;
            for (const reference of collectReferences(value)) {
              // The first path segment is the element of this entity. For `author.ID` the
              // foreign key column `author_ID` is as nullable as the association `author`.
              const elementName = refToString(reference.ref).split(".")[0];
              const element: Element | undefined = entity.elements?.[elementName];
              // Elements from includes (cuid, managed, …) or other files can't be checked here.
              if (!element || element.key || element.notNull) continue;
              context.report({
                loc: toLoc(reference.$location ?? element.$location ?? fallback, elementName.length),
                messageId: "nullableUniqueElement",
                data: { element: elementName, annotation, entity: entityName },
              });
            }
          }
        };

        for (const [name, definition] of Object.entries(entities)) {
          if (definition.kind === "entity") check(name, definition, definition, definition.$location);
        }
        // `annotate Books with @assert.unique…` in the same file as the entity.
        for (const extension of csn.extensions ?? []) {
          const target = extension.annotate && resolveTarget(extension.annotate, entities);
          if (target) check(target.name, extension, target.definition, extension.$location);
        }
      },
    };
  },
};

function resolveTarget(name: string, definitions: Record<string, Definition>) {
  const matches = Object.keys(definitions).filter(
    (candidate) => candidate === name || candidate.endsWith(`.${name}`),
  );
  if (matches.length !== 1 || definitions[matches[0]].kind !== "entity") return undefined;
  return { name: matches[0], definition: definitions[matches[0]] };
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
        out.push({ ref: (object["="] as string).split("."), $location: object.$location });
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

export default rule;
