import { describe, it, expect } from "vitest";
import { Linter } from "eslint";
import * as fs from "fs";
import * as path from "path";
import assertUniqueNotNull from "../rules/assert-unique-not-null";
import { cdsParser } from "./cds-parser";

describe("assert-unique-not-null with real files", () => {
  it("should pass when all @assert.unique fields are NOT NULL", () => {
    const linter = new Linter({ configType: "flat" });

    const filePath = path.join(__dirname, "fixtures", "assert-unique-good.cds");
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
                "assert-unique-not-null": assertUniqueNotNull,
              },
            },
          },
          rules: {
            "test/assert-unique-not-null": "error",
          },
        },
      ],
      { filename: filePath },
    );

    expect(messages).toHaveLength(0);
  });

  it("should fail when @assert.unique includes nullable fields", () => {
    const linter = new Linter({ configType: "flat" });

    const filePath = path.join(__dirname, "fixtures", "assert-unique-bad.cds");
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
                "assert-unique-not-null": assertUniqueNotNull,
              },
            },
          },
          rules: {
            "test/assert-unique-not-null": "error",
          },
        },
      ],
      { filename: filePath },
    );

    expect(messages.length).toBeGreaterThan(0);
    expect(messages[0].messageId).toBe("nullableUniqueField");
    expect(messages[0].message).toContain("code");
  });
});
