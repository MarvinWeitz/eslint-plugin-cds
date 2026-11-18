import type { Linter, Rule } from "eslint";
import assertUniqueNotNull from "./rules/assert-unique-not-null";
import groupByMatchesKeys from "./rules/group-by-matches-keys";
import noUnknownAnnotationPaths from "./rules/no-unknown-annotation-paths";
import noUnusedUsing from "./rules/no-unused-using";
import requireStringLength from "./rules/require-string-length";
import cdsParser from "./parsers/cds";

const { name, version } = require("../package.json") as { name: string; version: string };

const PREFIX = "@cbs-consulting/cds";

const rules: Record<string, Rule.RuleModule> = {
  "assert-unique-not-null": assertUniqueNotNull,
  "group-by-matches-keys": groupByMatchesKeys,
  "no-unknown-annotation-paths": noUnknownAnnotationPaths,
  "no-unused-using": noUnusedUsing,
  "require-string-length": requireStringLength,
};

const plugin = {
  meta: { name, version },
  rules,
  parsers: { cds: cdsParser },
  configs: {} as Record<"recommended" | "all", Linter.Config>,
};

/** Flat config for `.cds` files with the given rules set to "error". */
function config(configName: string, ruleNames: string[]): Linter.Config {
  return {
    name: `${PREFIX}/${configName}`,
    files: ["**/*.cds"],
    plugins: { [PREFIX]: plugin },
    languageOptions: { parser: cdsParser },
    rules: Object.fromEntries(ruleNames.map((rule) => [`${PREFIX}/${rule}`, "error"])),
  };
}

plugin.configs.recommended = config(
  "recommended",
  Object.keys(rules).filter((rule) => rules[rule].meta?.docs?.recommended),
);
plugin.configs.all = config("all", Object.keys(rules));

export = plugin;
