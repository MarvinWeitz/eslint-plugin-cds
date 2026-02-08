/**
 * CDS Parser for ESLint
 * Returns a minimal valid AST so ESLint doesn't try to parse CDS as JavaScript
 */
export default {
  parseForESLint(code: string) {
    const lines = code.split("\n");
    return {
      ast: {
        type: "Program",
        body: [],
        sourceType: "module",
        range: [0, code.length],
        loc: {
          start: { line: 1, column: 0 },
          end: { line: lines.length, column: lines[lines.length - 1].length },
        },
        tokens: [],
        comments: [],
      },
      scopeManager: null,
      visitorKeys: {
        Program: [],
      },
    };
  },
};
