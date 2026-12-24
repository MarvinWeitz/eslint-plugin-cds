import type { AST } from "eslint";
import type { Comment } from "./parsers/cds";

const DIRECTIVE = /^\s*eslint-(disable-next-line|disable-line|disable|enable)(?:\s+(.*))?$/s;

/**
 * Whether an `eslint-disable` comment turns the rule off at the location. ESLint does this itself
 * with the comments its parser finds, but SAP's CDS parser finds none.
 */
export function isDisabled(comments: Comment[], ruleId: string, { start }: AST.SourceLocation): boolean {
  let disabled = false;
  for (const { type, value, loc } of comments) {
    // ` -- ` starts a description
    const [, kind, list = ""] = DIRECTIVE.exec(value.split(/\s-{2,}\s/)[0]) ?? [];
    if (!kind) continue;
    const ruleIds = list.split(",").map((id) => id.trim()).filter(Boolean);
    if (ruleIds.length && !ruleIds.includes(ruleId)) continue;

    if (kind === "disable-line") {
      if (loc.start.line === start.line) return true;
    } else if (kind === "disable-next-line") {
      if (loc.end.line + 1 === start.line) return true;
    } else if (type === "Block") {
      const isBefore =
        loc.start.line < start.line || (loc.start.line === start.line && loc.start.column <= start.column);
      if (isBefore) disabled = kind === "disable";
    }
  }
  return disabled;
}
