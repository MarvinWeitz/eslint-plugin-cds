import * as path from "path";

interface EslintParser {
  parseForESLint(code: string, options: object): { services?: object };
}

const SAP_PARSER = path.join("@sap", "eslint-plugin-cds", "lib", "parser.js");

/**
 * The parser services that the rules of SAP's `@sap/eslint-plugin-cds` need. ESLint uses one parser
 * per file, and without these services SAP's rules crash when this plugin's parser is the one.
 * SAP's plugin is not a dependency, so this takes the copy that the ESLint config has loaded, if any.
 */
export function sapParserServices(code: string, options: object): object {
  const loaded = Object.keys(require.cache).find((file) => file.endsWith(SAP_PARSER));
  const parser = loaded && (require.cache[loaded]?.exports as Partial<EslintParser> | undefined);
  return (parser && parser.parseForESLint?.(code, options).services) || {};
}
