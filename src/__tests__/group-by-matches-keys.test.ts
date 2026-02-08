import { describe, it, expect } from "vitest";
import { Linter } from "eslint";
import * as fs from "fs";
import * as path from "path";
import groupByMatchesKeys from "../rules/group-by-matches-keys";
import { cdsParser } from "./cds-parser";

describe("group-by-matches-keys with real files", () => {
  it("should pass for good example", () => {
    const linter = new Linter({ configType: "flat" });

    const filePath = path.join(__dirname, "fixtures", "good-example.cds");
    const code = fs.readFileSync(filePath, "utf-8");

    const messages = linter.verify(
      code,
      [
        {
          files: ["**/*.cds"],
          languageOptions: {
            parser: cdsParser,
          },
          plugins: {
            test: {
              rules: {
                "group-by-matches-keys": groupByMatchesKeys,
              },
            },
          },
          rules: {
            "test/group-by-matches-keys": "error",
          },
        },
      ],
      { filename: filePath },
    );

    expect(messages).toHaveLength(0);
  });

  it("should fail for bad example - missing key in GROUP BY", () => {
    const linter = new Linter({ configType: "flat" });

    const filePath = path.join(__dirname, "fixtures", "bad-example.cds");
    const code = fs.readFileSync(filePath, "utf-8");

    const messages = linter.verify(
      code,
      [
        {
          files: ["**/*.cds"],
          languageOptions: {
            parser: cdsParser,
          },
          plugins: {
            test: {
              rules: {
                "group-by-matches-keys": groupByMatchesKeys,
              },
            },
          },
          rules: {
            "test/group-by-matches-keys": "error",
          },
        },
      ],
      { filename: filePath },
    );

    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0].messageId).toBe("missingKeyInGroupBy");
    expect(messages[0].message).toContain("o.OrderNo");
  });

  it("should fail for non-key in GROUP BY", () => {
    const linter = new Linter({ configType: "flat" });

    const filePath = path.join(__dirname, "fixtures", "non-key-in-groupby.cds");
    const code = fs.readFileSync(filePath, "utf-8");

    const messages = linter.verify(
      code,
      [
        {
          files: ["**/*.cds"],
          languageOptions: {
            parser: cdsParser,
          },
          plugins: {
            test: {
              rules: {
                "group-by-matches-keys": groupByMatchesKeys,
              },
            },
          },
          rules: {
            "test/group-by-matches-keys": "error",
          },
        },
      ],
      { filename: filePath },
    );

    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0].messageId).toBe("nonKeyInGroupBy");
    expect(messages[0].message).toContain("o.OrderNo");
  });
});
