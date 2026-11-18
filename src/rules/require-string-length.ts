import type { Rule } from "eslint";
import type { Element, Location } from "../types/cds";
import { docsUrl, getCsn, toLoc } from "./utils";

/** Kinds whose elements become database columns or are used as column types. */
const KINDS = new Set(["entity", "aspect", "type"]);

/**
 * A `String` without a length gets a different column length on each database: NVARCHAR(5000) on
 * SAP HANA and 255 on SQLite and PostgreSQL. SQLite doesn't enforce it, so long values pass local
 * tests and fail in production.
 */
const rule: Rule.RuleModule = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Require a length for String elements and types",
      recommended: false,
      url: docsUrl("require-string-length"),
    },
    messages: {
      missingLength:
        "'{{element}}' in '{{definition}}' is a String without a length, so its column length depends on the database. Give it a length, such as String(100), or use LargeString.",
    },
    schema: [],
  },

  create(context) {
    const csn = getCsn(context);
    if (!csn) return {};

    const report = (path: string, definition: string, location: Location | undefined) =>
      context.report({
        loc: toLoc(location, path.split(".").pop()?.length),
        messageId: "missingLength",
        data: { element: path, definition },
      });

    /** Checks an element, the items of `many`, structured elements and inline composition aspects. */
    const check = (definition: string, path: string, element: Element, fallback: Location | undefined) => {
      const location = element.$location ?? fallback;
      if (element.type === "cds.String" && element.length === undefined) report(path, definition, location);
      if (element.items) check(definition, path, element.items, location);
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

    return {
      Program() {
        for (const [name, definition] of Object.entries(csn.definitions ?? {})) {
          if (!definition.kind || !KINDS.has(definition.kind)) continue;
          // `type Name : String;` is reported once, on the type, not on each element that uses it.
          if (definition.type === "cds.String" && definition.length === undefined) {
            report(name, name, definition.$location);
          }
          if (definition.items) check(name, name, definition.items, definition.$location);
          checkAll(name, definition.elements, definition.$location);
        }
        // `extend Books with { note : String; }`
        for (const extension of csn.extensions ?? []) {
          if (extension.extend) checkAll(extension.extend, extension.elements, extension.$location);
        }
      },
    };
  },
};

export default rule;
