/** A piece of CDS source. White space is left out. */
export interface Token {
  type: "LineComment" | "BlockComment" | "String" | "Word" | "Number" | "Punctuation";
  /** The text of a comment or word without its delimiters, or the source text of anything else. */
  value: string;
  start: number;
  end: number;
}

// The same literals as in the lexer of @sap/cds-compiler. In backtick strings a backslash escapes
// the next character; in the other strings and in delimited names a doubled delimiter stands for
// itself. What is not closed ends with its line, or with the file if it may span lines.
const TOKEN = new RegExp(
  [
    /\/\/(?<line>[^\r\n]*)/,
    /\/\*(?<block>[\s\S]*?)(?:\*\/|$)/,
    /(?<string>'(?:[^'\n]|'')*'?|```(?:[^`\\]+|\\[\s\S]|`(?!``))*(?:```|$)|`(?:[^`\\]+|\\[\s\S])*(?:`|$))/,
    /!\[(?<bracketed>(?:[^\]\n]|\]\])*)\]?/,
    /"(?<quoted>(?:[^"\n]|"")*)"?/,
    /(?<word>[$_\p{ID_Start}][$\p{ID_Continue}\u200C\u200D]*)/u,
    /(?<number>\d+(?:\.\d+)?(?:e[-+]?\d+)?)/,
    /\S/,
  ]
    .map((part) => part.source)
    .join("|"),
  "giu",
);

/** Splits CDS source into tokens, comments included. */
export function scan(code: string): Token[] {
  const tokens: Token[] = [];
  for (const match of code.matchAll(TOKEN)) {
    const { line, block, string, bracketed, quoted, word, number } = match.groups!;
    const push = (type: Token["type"], value: string) =>
      tokens.push({ type, value, start: match.index, end: match.index + match[0].length });
    if (line !== undefined) push("LineComment", line);
    else if (block !== undefined) push("BlockComment", block);
    else if (string !== undefined) push("String", string);
    else if (bracketed !== undefined) push("Word", bracketed.replace(/]]/g, "]"));
    else if (quoted !== undefined) push("Word", quoted.replace(/""/g, '"'));
    else if (word !== undefined) push("Word", word);
    else push(number === undefined ? "Punctuation" : "Number", match[0]);
  }
  return tokens;
}
