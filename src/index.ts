import groupByMatchesKeys from "./rules/group-by-matches-keys";
import cdsProcessor from "./processors/cds";
import cdsParser from "./parsers/cds";

/**
 * ESLint Plugin for CDS files
 * @cbs-consulting/cds-eslint
 */
const plugin = {
  // Plugin metadata
  meta: {
    name: "@cbs-consulting/cds-eslint",
    version: "1.0.0",
  },

  // Rules
  rules: {
    "group-by-matches-keys": groupByMatchesKeys,
  },

  // Processors for different file types
  processors: {
    ".cds": cdsProcessor,
  },

  // Parsers
  parsers: {
    cds: cdsParser,
  },

  // Recommended configuration
  configs: {},
};

// Add configs after plugin is defined to avoid circular reference
plugin.configs = {
  recommended: {
    plugins: {
      "@cbs-consulting/cds-eslint": plugin,
    },
    files: ["**/*.cds"],
    languageOptions: {
      parser: cdsParser,
    },
    rules: {
      "@cbs-consulting/cds-eslint/group-by-matches-keys": "error",
    },
  },
  all: {
    plugins: {
      "@cbs-consulting/cds-eslint": plugin,
    },
    files: ["**/*.cds"],
    languageOptions: {
      parser: cdsParser,
    },
    rules: {
      "@cbs-consulting/cds-eslint/group-by-matches-keys": "error",
    },
  },
};

export = plugin;
