import type { Element, Location } from "../types/cds";
import { defineRule, toLoc } from "./utils";

/** Kinds whose elements become database columns or are used as column types. */
const KINDS = new Set(["entity", "aspect", "type"]);

/** With one of these annotations set to true, CAP creates no table for the entity. */
const WITHOUT_TABLE = ["@cds.persistence.skip", "@cds.persistence.exists"];

/**
 * A `String` without a length gets a different column length on each database: NVARCHAR(5000) on
 * SAP HANA and 255 on SQLite and PostgreSQL. SQLite doesn't enforce it, so long values pass local
 * tests and fail in production.
 */
export default defineRule(
  "require-string-length",
  {
    type: "suggestion",
    docs: {
      description: "Require a length for String elements and types",
      recommended: false,
    },
    messages: {
      missingLength:
        "'{{element}}' in '{{definition}}' is a String without a length, so its column length depends on the database. Give it a length, such as String(100), or use LargeString.",
    },
  },
  ({ model, report }) => {
    /** Checks an element, a structured element and an inline composition aspect. */
    const check = (definition: string, path: string, element: Element, fallback: Location | undefined) => {
      // Virtual elements and those calculated on read have no column. Arrays share one large
      // column, so a length makes no difference there.
      if (element.virtual || (element.value && !element.value.stored) || element.items) return;
      const location = element.$location ?? fallback;
      if (element.type === "cds.String" && element.length === undefined) {
        report({
          loc: toLoc(location, path.split(".").pop()?.length),
          messageId: "missingLength",
          data: { element: path, definition },
        });
      }
      checkAll(definition, element.elements, location, `${path}.`);
      for (const aspect of [element.target, element.targetAspect]) {
        if (typeof aspect === "object") checkAll(definition, aspect.elements, location, `${path}.`);
      }
    };

    const checkAll = (
      definition: string,
      elements: Record<string, Element> | undefined,
      fallback: Location | undefined,
      prefix = "",
    ) => {
      for (const [name, element] of Object.entries(elements ?? {})) {
        check(definition, prefix + name, element, fallback);
      }
    };

    const hasTable = (name: string) =>
      !model.statementsOf(name).some((statement) =>
        WITHOUT_TABLE.some((annotation) => (statement as Record<string, unknown>)[annotation] === true),
      );

    for (const [name, definition] of Object.entries(model.definitions)) {
      if (!definition.kind || !KINDS.has(definition.kind) || !hasTable(name)) continue;
      // `type Name : String;` is reported once, on the type, not on each element that uses it.
      if (definition.kind === "type") check(name, name, { ...definition, elements: undefined }, definition.$location);
      checkAll(name, definition.elements, definition.$location);
    }
    // `extend Books with { note : String; }`
    for (const { extend, elements, $location } of model.extensions) {
      if (extend && hasTable(extend)) checkAll(extend, elements, $location);
    }
  },
);
