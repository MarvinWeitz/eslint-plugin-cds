import groupByMatchesKeys from "./rules/group-by-matches-keys";
import cdsProcessor from "./processors/cds";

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

  // Recommended configuration
  configs: {
    recommended: {
      plugins: ["@cbs-consulting/cds-eslint"],
      overrides: [
        {
          files: ["*.cds"],
          processor: "@cbs-consulting/cds-eslint/.cds",
          rules: {
            "@cbs-consulting/cds-eslint/group-by-matches-keys": "error",
          },
        },
      ],
    },
    all: {
      plugins: ["@cbs-consulting/cds-eslint"],
      overrides: [
        {
          files: ["*.cds"],
          processor: "@cbs-consulting/cds-eslint/.cds",
          rules: {
            "@cbs-consulting/cds-eslint/group-by-matches-keys": "error",
          },
        },
      ],
    },
  },
};

export = plugin;
